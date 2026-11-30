import prisma from '../config/db';
import { AppError } from '../utils/AppError';
import { notificationService } from './notification.service';
import { assertKycApproved, loadKycState } from './kycGate.service';

const activeRoommatePostWhere = () => ({
  status: 'APPROVED' as const,
  postType: 'FIND_ROOMMATE' as const,
  OR: [{ expiredAt: null }, { expiredAt: { gt: new Date() } }],
});

const findActiveRoommatePost = (authorId: string) =>
  prisma.post.findFirst({
    where: { authorId, ...activeRoommatePostWhere() },
    orderBy: { createdAt: 'desc' },
    select: { id: true, title: true, roomId: true, authorId: true },
  });

/**
 * Gửi / xử lý lời mời ở ghép.
 *
 * Khi chấp nhận:
 *  - Tin ở ghép được gắn với phòng của NGƯỜI ĐỒNG Ý (chủ tin) → lấy hợp đồng ACTIVE
 *    của họ làm nguồn sự thật.
 *  - Số người hiện tại lấy từ khai báo còn hiệu lực (PENDING/VERIFIED), đồng thời
 *    không nhỏ hơn số hợp đồng ACTIVE của phòng.
 *  - Nếu +1 vượt `rooms.maxOccupants`, lời mời bị TỰ ĐỘNG TỪ CHỐI; cả người gửi,
 *    người nhận và chủ trọ đều nhận thông báo nêu rõ sức chứa.
 *  - Nếu còn chỗ, một khai báo số người PENDING được tạo để chủ trọ xác minh.
 */
export const roommateInvitationService = {
  create: async (senderId: string, data: { recipientId: string; postId?: string; message?: string; roomId?: string }) => {
    if (senderId === data.recipientId) throw new AppError('Không thể tự gửi lời mời cho chính mình', 400);

    const kycState = await loadKycState(senderId);
    assertKycApproved(kycState, 'gửi lời mời kết nối ở ghép', 'TENANT_KYC_REQUIRED');

    const [recipient, sender] = await Promise.all([
      prisma.user.findFirst({
        where: { id: data.recipientId, isActive: true },
        select: { id: true, fullName: true, role: true },
      }),
      prisma.user.findFirst({
        where: { id: senderId, isActive: true },
        select: { id: true, fullName: true, role: true },
      }),
    ]);
    if (!recipient) throw new AppError('Người nhận không hợp lệ', 404);
    if (!sender) throw new AppError('Người gửi không hợp lệ', 404);

    let postId = data.postId ?? null;
    let post: { id: string; roomId: string | null; authorId: string } | null = null;
    if (postId) {
      post = await prisma.post.findFirst({
        where: { id: postId, authorId: data.recipientId, ...activeRoommatePostWhere() },
        select: { id: true, roomId: true, authorId: true },
      });
      if (!post) {
        throw new AppError('Bài đăng ở ghép không còn hiệu lực hoặc không thuộc người nhận', 400);
      }
    } else {
      post = await findActiveRoommatePost(data.recipientId);
      postId = post?.id ?? null;
    }

    // Nghiệp vụ chọn phòng & validate:
    // Trường hợp 1: Tin đăng chưa có phòng (post.roomId == null)
    // -> Bắt buộc người gửi lời mời phải có phòng, chọn phòng của mình, validate FE + BE.
    // -> Role LANDLORD không được phép đứng chủ hợp đồng đại diện.
    // Trường hợp 2: Tin đăng đã có phòng sẵn
    // -> Không bắt buộc người gửi phải có phòng.
    let targetRoomId = data.roomId ?? null;

    if (!post?.roomId) {
      if (sender.role === 'LANDLORD') {
        throw new AppError(
          'Chủ trọ không được phép đứng làm chủ hợp đồng đại diện trong hợp đồng ở ghép. Bạn chỉ có thể kết nối với tin đăng đã có phòng sẵn.',
          403,
        );
      }

      if (!targetRoomId) {
        const senderContracts = await prisma.contract.findMany({
          where: { tenantId: senderId, status: 'ACTIVE' },
          select: { roomId: true },
        });
        if (senderContracts.length === 0) {
          throw new AppError(
            'Tin đăng này chưa có phòng. Bạn cần có hợp đồng thuê phòng đang hiệu lực và chọn phòng để gửi lời mời kết nối.',
            400,
          );
        }
        if (senderContracts.length === 1) {
          targetRoomId = senderContracts[0].roomId;
        } else {
          throw new AppError('Vui lòng chọn phòng đang thuê của bạn để gửi lời mời cho tin đăng này.', 400);
        }
      }

      // Xác minh phòng được chọn thuộc hợp đồng ACTIVE của sender
      const validContract = await prisma.contract.findFirst({
        where: { tenantId: senderId, roomId: targetRoomId, status: 'ACTIVE' },
        select: { id: true },
      });
      if (!validContract) {
        throw new AppError('Bạn không có hợp đồng thuê đang hiệu lực cho phòng đã chọn.', 403);
      }
    } else {
      // Tin đăng đã có phòng sẵn
      if (recipient.role === 'LANDLORD') {
        throw new AppError('Chủ trọ không được phép đứng làm chủ hợp đồng đại diện trong hợp đồng ở ghép', 403);
      }
      targetRoomId = post.roomId;
    }

    const existing = await prisma.roommateInvitation.findUnique({
      where: { senderId_recipientId: { senderId, recipientId: data.recipientId } },
    });
    if (existing && existing.status !== 'PENDING') {
      // Cho phép gửi lại nếu lời mời trước đó đã bị huỷ hoặc từ chối
      if (existing.status === 'DECLINED' || existing.status === 'CANCELLED') {
        const reinvitation = await prisma.roommateInvitation.update({
          where: { id: existing.id },
          data: {
            status: 'PENDING',
            message: data.message,
            postId: postId ?? existing.postId,
            roomId: targetRoomId ?? existing.roomId,
          },
        });
        await notificationService.createNotification(
          data.recipientId,
          'Lời mời kết nối mới',
          'Bạn nhận được lời mời tìm bạn ở ghép.',
          'ROOMMATE_INVITATION',
          reinvitation.id,
          `roommate-invitation:${reinvitation.id}:received:${Date.now()}`,
        );
        return reinvitation;
      }
      throw new AppError('Lời mời trước đó đã được xử lý, không thể ghi đè lịch sử', 409);
    }
    const invitation = existing
      ? await prisma.roommateInvitation.update({
          where: { id: existing.id },
          data: {
            message: data.message,
            postId: postId ?? existing.postId,
            roomId: targetRoomId ?? existing.roomId,
          },
        })
      : await prisma.roommateInvitation.create({
          data: {
            senderId,
            recipientId: data.recipientId,
            postId,
            roomId: targetRoomId,
            message: data.message,
          },
        });
    if (!existing) {
      await notificationService.createNotification(
        data.recipientId,
        'Lời mời kết nối mới',
        'Bạn nhận được lời mời tìm bạn ở ghép.',
        'ROOMMATE_INVITATION',
        invitation.id,
        `roommate-invitation:${invitation.id}:received`,
      );
    }
    return invitation;
  },
  getMine: (userId: string, type: 'received' | 'sent') => prisma.roommateInvitation.findMany({
    where: type === 'received' ? { recipientId: userId } : { senderId: userId },
    include: {
      sender: {
        select: {
          id: true,
          fullName: true,
          avatarUrl: true,
          role: true,
          profile: { select: { id: true, gender: true, bio: true, occupation: true } },
        },
      },
      recipient: {
        select: {
          id: true,
          fullName: true,
          avatarUrl: true,
          role: true,
          profile: { select: { id: true, gender: true, bio: true, occupation: true } },
        },
      },
      room: {
        select: {
          id: true,
          roomNumber: true,
          property: { select: { id: true, name: true, address: true } },
        },
      },
      post: {
        select: {
          id: true,
          title: true,
          roomId: true,
          room: {
            select: {
              id: true,
              roomNumber: true,
              property: { select: { id: true, name: true, address: true } },
            },
          },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  }),
  updateStatus: async (userId: string, id: string, status: 'ACCEPTED' | 'DECLINED' | 'CANCELLED') => {
    const invitation = await prisma.roommateInvitation.findUnique({
      where: { id },
      include: {
        sender: { select: { id: true, fullName: true, role: true } },
        recipient: { select: { id: true, fullName: true, role: true } },
        post: { select: { id: true, title: true, roomId: true } },
      },
    });
    if (!invitation) throw new AppError('Không tìm thấy lời mời', 404);
    const owns = status === 'CANCELLED' ? invitation.senderId === userId : invitation.recipientId === userId;
    if (!owns) throw new AppError('Bạn không có quyền xử lý lời mời này', 403);
    if (invitation.status !== 'PENDING') throw new AppError('Lời mời đã được xử lý', 400);

    if (status === 'ACCEPTED') {
      const kycState = await loadKycState(userId);
      assertKycApproved(kycState, 'chấp nhận lời mời ở ghép', 'TENANT_KYC_REQUIRED');
      return roommateInvitationService.accept(invitation);
    }

    const updated = await prisma.roommateInvitation.update({ where: { id }, data: { status } });
    if (status === 'DECLINED' || status === 'CANCELLED') {
      const roomId = invitation.roomId || invitation.post?.roomId;
      if (roomId) {
        await prisma.roomOccupancyDeclaration.updateMany({
          where: {
            roomId,
            tenantId: { in: [invitation.senderId, invitation.recipientId] },
            status: 'PENDING',
            supersededAt: null,
          },
          data: { status: 'SUPERSEDED', supersededAt: new Date() },
        });
      }
    }
    if (status === 'DECLINED') {
      await notificationService.createNotification(
        invitation.senderId,
        'Lời mời kết nối đã bị từ chối',
        `${invitation.recipient.fullName} đã từ chối lời mời ở ghép của bạn.`,
        'ROOMMATE_INVITATION',
        invitation.id,
        `roommate-invitation:${invitation.id}:declined`,
      );
    } else {
      await notificationService.createNotification(
        invitation.recipientId,
        'Lời mời kết nối đã được hủy',
        `${invitation.sender.fullName} đã hủy lời mời ở ghép.`,
        'ROOMMATE_INVITATION',
        invitation.id,
        `roommate-invitation:${invitation.id}:cancelled`,
      );
    }
    return updated;
  },

  accept: async (
    invitation: {
      id: string;
      senderId: string;
      recipientId: string;
      postId: string | null;
      roomId?: string | null;
      sender: { id: string; fullName: string; role?: string };
      recipient: { id: string; fullName: string; role?: string };
      post: { id: string; title: string; roomId: string | null } | null;
    },
  ) => {
    const post = invitation.post ?? (await findActiveRoommatePost(invitation.recipientId));
    const effectiveRoomId = invitation.roomId || post?.roomId || null;

    // 1. Tìm hợp đồng của người nhận (recipient) hoặc người gửi (sender)
    // Quy tắc: Role LANDLORD không được phép đứng làm chủ hợp đồng đại diện
    let hostContract = null;
    let hostUserId = invitation.recipientId;
    let roommateUserId = invitation.senderId;

    if (invitation.recipient.role !== 'LANDLORD') {
      hostContract = await prisma.contract.findFirst({
        where: {
          tenantId: invitation.recipientId,
          status: 'ACTIVE',
          ...(effectiveRoomId ? { roomId: effectiveRoomId } : {}),
        },
        orderBy: { startDate: 'desc' },
        include: {
          tenant: { select: { id: true, fullName: true, role: true } },
          room: {
            select: {
              id: true,
              roomNumber: true,
              maxOccupants: true,
              property: { select: { id: true, name: true, landlordId: true } },
            },
          },
        },
      });
    }

    if (!hostContract && invitation.sender.role !== 'LANDLORD') {
      // Nếu bên nhận chưa có phòng hoặc là LANDLORD, kiểm tra bên gửi
      hostContract = await prisma.contract.findFirst({
        where: {
          tenantId: invitation.senderId,
          status: 'ACTIVE',
          ...(effectiveRoomId ? { roomId: effectiveRoomId } : {}),
        },
        orderBy: { startDate: 'desc' },
        include: {
          tenant: { select: { id: true, fullName: true, role: true } },
          room: {
            select: {
              id: true,
              roomNumber: true,
              maxOccupants: true,
              property: { select: { id: true, name: true, landlordId: true } },
            },
          },
        },
      });

      if (hostContract) {
        hostUserId = invitation.senderId;
        roommateUserId = invitation.recipientId;
      }
    }

    if (!hostContract) {
      if (invitation.recipient.role === 'LANDLORD' || invitation.sender.role === 'LANDLORD') {
        throw new AppError(
          'Chủ trọ không được phép đứng làm chủ hợp đồng đại diện trong hợp đồng ở ghép. Cần một bên là khách thuê/admin/staff có hợp đồng đang hiệu lực.',
          403,
        );
      }
      throw new AppError(
        'Cần ít nhất một người (người mời hoặc người được mời) có hợp đồng thuê phòng đang hiệu lực để liên kết ở ghép.',
        400,
        'ROOMMATE_HOST_HAS_NO_ACTIVE_CONTRACT',
      );
    }

    if (hostContract.status === 'SUSPENDED') {
      throw new AppError(
        'Hợp đồng phòng đang ở trạng thái TẠM ĐÌNH CHỈ. Không thể thêm người ở ghép mới cho đến khi được khôi phục hiệu lực hoặc thanh lý xong.',
        400,
        'CONTRACT_SUSPENDED',
      );
    }

    const room = hostContract.room;
    // Đếm số người thực tế đang ở phòng này (tránh đếm trùng roommate đang xử lý)
    const [activeDeclarations, activeContractCount] = await Promise.all([
      prisma.roomOccupancyDeclaration.findMany({
        where: {
          roomId: room.id,
          status: { in: ['PENDING', 'VERIFIED'] },
          supersededAt: null,
        },
        select: { tenantId: true },
      }),
      prisma.contract.count({ where: { roomId: room.id, status: 'ACTIVE' } }),
    ]);

    const activeOccupantIds = new Set<string>();
    if (hostContract.tenantId) activeOccupantIds.add(hostContract.tenantId);
    for (const dec of activeDeclarations) {
      if (dec.tenantId && dec.tenantId !== roommateUserId) {
        activeOccupantIds.add(dec.tenantId);
      }
    }

    const occupiedBefore = Math.max(activeOccupantIds.size, activeContractCount, 1);
    const nextOccupants = occupiedBefore + 1;

    if (nextOccupants > room.maxOccupants) {
      const updated = await prisma.$transaction(async (tx) => {
        // `InvitationStatus` không có REJECTED; DECLINED là trạng thái từ chối.
        // Cờ `autoRejected` trong response cho client biết đây là từ chối hệ thống.
        const claimed = await tx.roommateInvitation.updateMany({
          where: { id: invitation.id, status: 'PENDING' },
          data: { status: 'DECLINED' },
        });
        if (claimed.count !== 1) {
          throw new AppError('Lời mời vừa được xử lý bởi request khác', 409, 'INVITATION_ALREADY_DECIDED');
        }
        return tx.roommateInvitation.findUniqueOrThrow({ where: { id: invitation.id } });
      });

      const targetRoommateName = roommateUserId === invitation.senderId ? invitation.sender.fullName : invitation.recipient.fullName;
      const reason = `Phòng ${room.roomNumber} chỉ cho phép tối đa ${room.maxOccupants} người, hiện dự kiến ${occupiedBefore} người. Không thể thêm ${targetRoommateName} ở ghép.`;
      // Hai bên tenant mở đúng lời mời vừa bị từ chối. Chủ trọ không có "lời mời"
      // để focus (chưa có declaration nào được tạo), nên nhận OCCUPANCY không kèm
      // referenceId — UI sẽ mở hàng đợi khai báo thay vì trỏ tới id phòng sai.
      await Promise.all([
        notificationService.notifyUsers(
          [invitation.senderId, invitation.recipientId],
          {
            title: 'Yêu cầu ở ghép bị từ chối tự động',
            content: reason,
            type: 'ROOMMATE_INVITATION',
            referenceId: invitation.id,
          },
          (recipientId) => `roommate-invitation:${invitation.id}:capacity-rejected:${recipientId}`,
        ),
        notificationService.notifyUsers(
          [room.property.landlordId],
          {
            title: 'Yêu cầu ở ghép bị từ chối tự động',
            content: reason,
            type: 'OCCUPANCY',
          },
          (recipientId) => `roommate-invitation:${invitation.id}:capacity-rejected:${recipientId}`,
        ),
      ]);

      return {
        ...updated,
        autoRejected: true,
        rejectionReason: reason,
        capacity: {
          roomId: room.id,
          roomNumber: room.roomNumber,
          maxOccupants: room.maxOccupants,
          occupiedBefore,
          requestedOccupants: nextOccupants,
        },
      };
    }

    const result = await prisma.$transaction(async (tx) => {
      const claimed = await tx.roommateInvitation.updateMany({
        where: { id: invitation.id, status: 'PENDING' },
        data: { status: 'ACCEPTED' },
      });
      if (claimed.count !== 1) {
        throw new AppError('Lời mời vừa được xử lý bởi request khác', 409, 'INVITATION_ALREADY_DECIDED');
      }

      // Khai báo số người ở mới cho phòng và liên kết hợp đồng của người thuê chính cho roommate
      const now = new Date();
      await tx.roomOccupancyDeclaration.updateMany({
        where: {
          roomId: room.id,
          tenantId: { in: [hostUserId, roommateUserId] },
          status: { in: ['PENDING', 'VERIFIED'] },
          supersededAt: null,
        },
        data: { status: 'SUPERSEDED', supersededAt: now },
      });
      const declaration = await tx.roomOccupancyDeclaration.create({
        data: {
          roomId: room.id,
          tenantId: roommateUserId,
          contractId: hostContract.id,
          occupants: nextOccupants,
          status: 'PENDING',
          declaredById: hostUserId,
        },
        select: { id: true, occupants: true },
      });

      // Xử lý tin ở ghép gắn với lời mời: nếu người đăng không có trọ sẵn (roomId == null) -> xoá luôn tin
      if (invitation.postId) {
        const linkedPost = await tx.post.findUnique({
          where: { id: invitation.postId },
          select: { id: true, roomId: true },
        });
        if (linkedPost && !linkedPost.roomId) {
          await tx.postImage.deleteMany({ where: { postId: linkedPost.id } });
          await tx.post.delete({ where: { id: linkedPost.id } }).catch(() => undefined);
        } else {
          await tx.post.updateMany({
            where: { id: invitation.postId, status: { in: ['PENDING', 'APPROVED'] } },
            data: { status: 'CLOSED' },
          });
        }
      }

      // Xóa các tin tìm ở ghép của người được chấp nhận nếu không có trọ sẵn
      const roommatePostsWithoutRoom = await tx.post.findMany({
        where: {
          authorId: roommateUserId,
          postType: 'FIND_ROOMMATE',
          roomId: null,
        },
        select: { id: true },
      });
      for (const p of roommatePostsWithoutRoom) {
        await tx.postImage.deleteMany({ where: { postId: p.id } });
        await tx.post.delete({ where: { id: p.id } }).catch(() => undefined);
      }

      // Ẩn các tin tìm ở ghép còn lại của người được chấp nhận ở ghép (roommateUserId)
      await tx.post.updateMany({
        where: {
          authorId: roommateUserId,
          postType: 'FIND_ROOMMATE',
          status: { in: ['PENDING', 'APPROVED'] },
        },
        data: { status: 'CLOSED' },
      });

      // Nếu phòng đã đủ số người tối đa, ẩn luôn tin tìm ở ghép của phòng này
      if (nextOccupants >= room.maxOccupants) {
        await tx.post.updateMany({
          where: {
            roomId: room.id,
            postType: 'FIND_ROOMMATE',
            status: { in: ['PENDING', 'APPROVED'] },
          },
          data: { status: 'CLOSED' },
        });
      }

      return {
        updated: await tx.roommateInvitation.findUniqueOrThrow({ where: { id: invitation.id } }),
        declaration,
      };
    });

    const targetRoommateName = roommateUserId === invitation.senderId ? invitation.sender.fullName : invitation.recipient.fullName;
    const targetHostName = hostUserId === invitation.recipientId ? invitation.recipient.fullName : invitation.sender.fullName;

    await notificationService.createNotification(
      roommateUserId,
      'Lời mời ở ghép được chấp nhận',
      `${targetHostName} đã xác nhận bạn vào ở ghép tại phòng ${room.roomNumber}. Bạn đã được liên kết với hợp đồng và hóa đơn của phòng.`,
      'OCCUPANCY',
      result.declaration?.id ?? invitation.id,
      `roommate-invitation:${invitation.id}:accepted`,
    );

    await notificationService.createNotification(
      room.property.landlordId,
      'Có người ở ghép mới cần xác minh',
      `${targetHostName} đã chấp nhận ${targetRoommateName} ở ghép phòng ${room.roomNumber}. Số người dự kiến: ${nextOccupants}/${room.maxOccupants}. Vui lòng xác minh khai báo số người.`,
      'OCCUPANCY',
      result.declaration?.id ?? room.id,
      `roommate-invitation:${invitation.id}:landlord-capacity`,
    );

    return {
      ...result.updated,
      autoRejected: false,
      capacity: {
        roomId: room.id,
        roomNumber: room.roomNumber,
        maxOccupants: room.maxOccupants,
        occupiedBefore,
        requestedOccupants: nextOccupants,
      },
      occupancyDeclarationId: result.declaration?.id ?? null,
    };
  },
};
