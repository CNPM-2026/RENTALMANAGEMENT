import prisma from '../config/db';
import { AppError } from '../utils/AppError';
import { notificationService } from './notification.service';
import { roomDemandService } from './roomDemand.service';
import { auditService } from './audit.service';
import { assertKycApproved, loadKycState, TENANT_KYC_REQUIRED } from './kycGate.service';

export const rentalRequestService = {
  create: async (tenantId: string, data: { roomId: string; moveInDate: string; leaseTermMonths: number; occupantsCount?: number; note?: string }) => {
    // KYC là điều kiện BẮT BUỘC với khách thuê trước khi gửi yêu cầu thuê. Server
    // kiểm tra lại (không tin client) và fail closed: chỉ APPROVED mới đi tiếp.
    const kycState = await loadKycState(tenantId);
    assertKycApproved(kycState, 'gửi yêu cầu thuê phòng', TENANT_KYC_REQUIRED);

    const room = await prisma.room.findFirst({
      where: { id: data.roomId },
      include: {
        property: { select: { landlordId: true } },
        // Hợp đồng ACTIVE thắng `rooms.status`: không cho gửi yêu cầu mới cho
        // phòng đã có người thuê kể cả khi trạng thái phòng còn sai (dữ liệu cũ).
        contracts: { where: { status: 'ACTIVE' }, select: { id: true }, take: 1 },
      },
    });
    if (!room) throw new AppError('Không tìm thấy phòng', 404);
    if (room.property.landlordId === tenantId) {
      throw new AppError('Chủ trọ không thể tự thuê phòng của chính mình', 400);
    }
    if (room.status !== 'AVAILABLE' || room.contracts.length > 0) {
      throw new AppError('Phòng không tồn tại hoặc không còn trống', 400);
    }

    // Kiểm tra hóa đơn chưa thanh toán: phải hoàn tất thanh toán trước khi thuê phòng mới
    if (typeof (prisma as any).invoice?.count === 'function') {
      const unpaidInvoicesCount = await prisma.invoice.count({
        where: {
          tenantId,
          status: 'UNPAID',
        },
      });
      if (unpaidInvoicesCount > 0) {
        throw new AppError(
          'Bạn còn khoản hóa đơn chưa thanh toán. Vui lòng thanh toán hết các hóa đơn trước khi thuê phòng mới.',
          400,
          'UNPAID_INVOICES_EXIST'
        );
      }
    }

    const duplicate = await prisma.rentalRequest.findFirst({
      where: { tenantId, roomId: data.roomId, status: 'SUBMITTED' },
      select: { id: true },
    });
    if (duplicate) throw new AppError('Bạn đã gửi yêu cầu cho phòng này', 409);
    const request = await prisma.rentalRequest.create({
      data: { ...data, tenantId, landlordId: room.property.landlordId, moveInDate: new Date(data.moveInDate) },
      include: { room: { include: { property: true } } },
    });
    await notificationService.createNotification(
      request.landlordId,
      'Yêu cầu thuê phòng mới',
      `Bạn nhận được yêu cầu thuê phòng ${request.room.roomNumber}.`,
      'RENTAL_REQUEST',
      request.id
    ).catch((error: unknown) => {
      console.error(`[rental-request] Could not notify landlord for request ${request.id}:`, error);
    });
    return request;
  },
  getMine: (userId: string, role: string) => prisma.rentalRequest.findMany({
    where: role === 'LANDLORD'
      ? { OR: [{ landlordId: userId }, { tenantId: userId }] }
      : { tenantId: userId },
    include: { room: { include: { property: true } }, tenant: { select: { fullName: true, phone: true, email: true } } },
    orderBy: { updatedAt: 'desc' },
  }),
  updateStatus: async (userId: string, role: string, id: string, status: 'APPROVED' | 'REJECTED' | 'CANCELLED' | 'SIGNED') => {
    const request = await prisma.rentalRequest.findUnique({
      where: { id },
      include: { room: { select: { roomNumber: true } } },
    });
    if (!request) throw new AppError('Không tìm thấy yêu cầu thuê phòng', 404);

    const isLandlord = request.landlordId === userId;
    const isTenant = request.tenantId === userId;

    if (isTenant && status === 'SIGNED') {
      if (!['APPROVED', 'CONTRACT_READY'].includes(request.status)) {
        throw new AppError('Yêu cầu chưa đủ điều kiện xác nhận bàn giao', 400);
      }
      const contract = await prisma.contract.findFirst({
        where: { roomId: request.roomId, tenantId: request.tenantId, status: 'ACTIVE' },
        select: { id: true, tenantSignedAt: true },
      });
      if (!contract) throw new AppError('Bạn cần có hợp đồng đang hiệu lực trước khi xác nhận bàn giao', 400);
      if (!contract.tenantSignedAt) {
        throw new AppError('Bạn cần ký hợp đồng trước khi xác nhận bàn giao', 400, 'TENANT_SIGNATURE_REQUIRED');
      }
      return prisma.rentalRequest.update({ where: { id }, data: { status: 'SIGNED' } });
    }
    const allowed = isLandlord ? true : isTenant ? status === 'CANCELLED' : false;
    if (!allowed) throw new AppError('Bạn không có quyền cập nhật yêu cầu này', 403);

    if (request.status === 'APPROVED') {
      if (role === 'LANDLORD' && ['CANCELLED', 'REJECTED'].includes(status)) {
        const hasActiveContract = typeof prisma.contract?.findFirst === 'function'
          ? await prisma.contract.findFirst({
              where: { roomId: request.roomId, tenantId: request.tenantId, status: 'ACTIVE' },
              select: { id: true },
            })
          : null;
        if (hasActiveContract) {
          throw new AppError('Không thể hủy yêu cầu thuê khi đã có hợp đồng đang có hiệu lực', 400);
        }
        const updated = await prisma.$transaction(async (tx) => {
          await tx.room.updateMany({
            where: { id: request.roomId, status: 'RENTED' },
            data: { status: 'AVAILABLE' },
          });
          return tx.rentalRequest.update({
            where: { id },
            data: { status },
          });
        });
        await notificationService.createNotification(
          request.tenantId,
          'Cập nhật yêu cầu thuê phòng',
          `Yêu cầu thuê phòng đã được chủ trọ hủy/từ chối do quá hạn hoặc bỏ dở: ${status.toLowerCase()}.`,
          'RENTAL_REQUEST',
          request.id
        ).catch(() => undefined);
        await auditService.record({
          userId,
          action: `RENTAL_REQUEST_${status}`,
          entityType: 'RentalRequest',
          entityId: id,
        }).catch(() => undefined);
        return updated;
      }
      throw new AppError('Yêu cầu đã được xử lý', 400);
    }

    if (request.status !== 'SUBMITTED') throw new AppError('Yêu cầu đã được xử lý', 400);
    if (status !== 'APPROVED') {
      const updated = await prisma.rentalRequest.update({ where: { id }, data: { status } });
      await notificationService.createNotification(
        request.tenantId,
        'Cập nhật yêu cầu thuê phòng',
        `Yêu cầu thuê phòng đã được cập nhật: ${status.toLowerCase()}.`,
        'RENTAL_REQUEST',
        request.id
      );
      await auditService.record({
        userId,
        action: `RENTAL_REQUEST_${status}`,
        entityType: 'RentalRequest',
        entityId: id,
      }).catch(() => undefined);
      return updated;
    }

    if (typeof (prisma as any).kycSubmission?.findUnique === 'function') {
      const tenantKyc = await loadKycState(request.tenantId);
      assertKycApproved(tenantKyc, 'được phê duyệt thuê phòng', TENANT_KYC_REQUIRED);
    }

    const result = await prisma.$transaction(async (tx) => {
      const roomClaim = await tx.room.updateMany({
        where: { id: request.roomId, status: 'AVAILABLE' },
        data: { status: 'RENTED' },
      });
      if (roomClaim.count !== 1) {
        throw new AppError('Phòng đã được giữ hoặc cho thuê bởi yêu cầu khác', 409);
      }
      await tx.post.updateMany({
        where: { roomId: request.roomId, status: { in: ['PENDING', 'APPROVED'] } },
        data: { status: 'CLOSED' },
      });

      const approved = await tx.rentalRequest.update({
        where: { id: request.id, status: 'SUBMITTED' },
        data: { status: 'APPROVED' },
      });
      // Phòng vừa chuyển sang RENTED ⇒ huỷ ngay mọi yêu cầu thuê/lịch xem khác
      // trong CÙNG transaction để không còn nhu cầu nào trỏ vào phòng đã thuê.
      const cancelled = await roomDemandService.cancelOpenDemand(tx, {
        roomId: request.roomId,
        excludeRentalRequestId: request.id,
      });
      return { approved, cancelled };
    });
    await roomDemandService.notifyCancelledDemand(result.cancelled, request.room.roomNumber);
    await notificationService.createNotification(
      request.tenantId,
      'Yêu cầu thuê phòng được chấp thuận',
      'Yêu cầu thuê phòng của bạn đã được chủ trọ chấp thuận.',
      'RENTAL_REQUEST',
      request.id
    );
    await auditService.record({
      userId,
      action: 'RENTAL_REQUEST_APPROVED',
      entityType: 'RentalRequest',
      entityId: id,
    }).catch(() => undefined);
    return result.approved;
  },
};
