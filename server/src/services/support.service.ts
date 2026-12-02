import prisma from '../config/db';
import { AppError } from '../utils/AppError';
import { notificationService } from './notification.service';

export const supportService = {
  create: async (userId: string, data: {
    roomId?: string;
    category: string;
    subject: string;
    description: string;
    priority?: 'LOW' | 'MEDIUM' | 'HIGH';
  }) => {
    if (data.roomId) {
      const room = await prisma.room.findFirst({
        where: { id: data.roomId, contracts: { some: { tenantId: userId, status: 'ACTIVE' } } },
        select: { id: true },
      });
      if (!room) throw new AppError('Bạn không có hợp đồng thuê đang hoạt động ở phòng này', 403);
    }
    const ticket = await prisma.supportTicket.create({ data: { ...data, userId } });

    // Admin theo dõi hàng đợi hỗ trợ; type riêng giúp deep-link đúng ticket.
    // Lỗi thông báo không được làm hỏng ticket.
    await notificationService
      .notifyAdmins(
        {
          title: 'Yêu cầu hỗ trợ mới',
          content: `Có phiếu hỗ trợ mới: "${ticket.subject}".`,
          type: 'SUPPORT_TICKET',
          referenceId: ticket.id,
        },
        (adminId) => `support:${ticket.id}:created:${adminId}`,
      )
      .catch(() => undefined);

    return ticket;
  },

  getMine: (userId: string) => prisma.supportTicket.findMany({
    where: { userId },
    include: { room: { select: { roomNumber: true } } },
    orderBy: { updatedAt: 'desc' },
  }),

  getById: async (userId: string, id: string, isAdmin = false) => {
    const ticket = await prisma.supportTicket.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, fullName: true, email: true, phone: true, avatarUrl: true } },
        room: true,
      },
    });
    if (!ticket) throw new AppError('Không tìm thấy phiếu hỗ trợ', 404);
    if (!isAdmin && ticket.userId !== userId) throw new AppError('Bạn không có quyền xem phiếu này', 403);
    return ticket;
  },

  getAll: (status?: string) => prisma.supportTicket.findMany({
    where: status ? { status: status as never } : undefined,
    include: { user: { select: { fullName: true, email: true } }, room: { select: { roomNumber: true } } },
    orderBy: { updatedAt: 'desc' },
  }),

  createPublic: async (data: {
    guestName: string;
    guestEmail: string;
    guestPhone?: string;
    category?: string;
    subject: string;
    description: string;
  }) => {
    const isText = (value: unknown): value is string => typeof value === 'string';
    if (!isText(data.guestName) || !isText(data.guestEmail) || !isText(data.subject) || !isText(data.description)) {
      throw new AppError('Dữ liệu gửi lên không hợp lệ', 400);
    }
    if (!data.guestName.trim() || !data.guestEmail.trim() || !data.subject.trim() || !data.description.trim()) {
      throw new AppError('Vui lòng điền đầy đủ họ tên, email, tiêu đề và nội dung', 400);
    }
    const ticket = await prisma.supportTicket.create({
      data: {
        guestName: data.guestName.trim(),
        guestEmail: data.guestEmail.trim(),
        guestPhone: data.guestPhone?.trim() || null,
        category: data.category?.trim() || 'Hỗ trợ chung',
        subject: data.subject.trim(),
        description: data.description.trim(),
      },
    });

    await notificationService
      .notifyAdmins(
        {
          title: 'Phiếu hỗ trợ công khai mới',
          content: `Có liên hệ từ ${data.guestName} (${data.guestEmail}): "${ticket.subject}".`,
          type: 'SUPPORT_TICKET',
          referenceId: ticket.id,
        },
        (adminId) => `support:${ticket.id}:public:${adminId}`,
      )
      .catch(() => undefined);

    return ticket;
  },

  update: async (id: string, data: { status?: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED'; adminReply?: string }) => {
    const ticket = await prisma.supportTicket.findUnique({ where: { id }, select: { id: true } });
    if (!ticket) throw new AppError('Không tìm thấy phiếu hỗ trợ', 404);
    return prisma.supportTicket.update({
      where: { id },
      data: {
        ...data,
        resolvedAt: data.status === 'RESOLVED' || data.status === 'CLOSED' ? new Date() : undefined,
      },
    });
  },
};
