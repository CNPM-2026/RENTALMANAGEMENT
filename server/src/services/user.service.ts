import prisma from '../config/db';
import { AppError } from '../utils/AppError';
import { storageService } from './storage.service';
import { notificationService } from './notification.service';
import { auditService } from './audit.service';
import { encryptData, decryptData, hashIdNumber } from '../utils/crypto';

export const userService = {
  updateProfile: async (userId: string, data: any, file?: Express.Multer.File) => {
    const { fullName, phone, gender, dob, bio, occupation } = data;

    if (fullName !== undefined) {
      const existingUser = await prisma.user.findUnique({
        where: { id: userId },
        select: { fullName: true },
      });
      if (existingUser && existingUser.fullName !== fullName) {
        const approvedKyc = typeof prisma.kycSubmission?.findFirst === 'function'
          ? await prisma.kycSubmission.findFirst({
              where: { userId, status: 'APPROVED' },
              select: { id: true },
            })
          : null;
        if (approvedKyc) {
          throw new AppError('Không thể thay đổi họ tên sau khi tài khoản đã xác thực KYC thành công', 400);
        }
      }
    }

    const previous = file ? await prisma.user.findUnique({ where: { id: userId }, select: { avatarUrl: true } }) : null;
    const avatarUrl = file ? await storageService.uploadImage(file, 'rental-management/avatars') : undefined;
    try {
      const result = await prisma.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: userId },
          data: {
            ...(fullName !== undefined && { fullName }),
            ...(phone !== undefined && { phone }),
            ...(avatarUrl !== undefined && { avatarUrl }),
          }
        });

        await tx.userProfile.upsert({
          where: { userId },
          create: {
            userId,
            gender: gender ?? null,
            bio: bio ?? null,
            occupation: occupation ?? null,
            dob: dob ? new Date(dob) : null,
          },
          update: {
            ...(gender !== undefined && { gender }),
            ...(bio !== undefined && { bio }),
            ...(occupation !== undefined && { occupation }),
            ...(dob !== undefined && { dob: dob ? new Date(dob) : null }),
          }
        });

        return await tx.user.findUnique({
          where: { id: userId },
          select: {
            id: true, email: true, fullName: true, phone: true, avatarUrl: true, role: true, profile: true
          }
        });
      });
      if (avatarUrl && previous?.avatarUrl && previous.avatarUrl !== avatarUrl) {
        await storageService.deleteImage(previous.avatarUrl);
      }
      await auditService.record({
        userId,
        action: 'UPDATE_PROFILE',
        entityType: 'User',
        entityId: userId,
        metadata: { changedFields: Object.keys(data) },
      }).catch(() => undefined);
      return result;
    } catch (error) {
      if (avatarUrl) await storageService.deleteImage(avatarUrl);
      throw error;
    }
  },

  submitKyc: async (userId: string, data: {
    idNumber: string;
    permanentAddress: string;
    frontIdUrl: string;
    backIdUrl: string;
  }) => (async () => {
    const previous = await prisma.kycSubmission.findUnique({
      where: { userId },
      select: { status: true, frontIdUrl: true, backIdUrl: true },
    });

    // KYC là quyết định MỘT LẦN cho mỗi tài khoản:
    //  - APPROVED: không bao giờ cho nộp lại/thay đổi danh tính đã xác thực;
    //  - PENDING: đang chờ admin đối soát, nộp lại chỉ tạo hồ sơ trùng và có thể
    //    ghi đè ảnh mà admin đang xem.
    // REJECTED được phép nộp lại — đó là lý do trạng thái này tồn tại.
    if (previous?.status === 'APPROVED') {
      throw new AppError(
        'Tài khoản đã xác thực KYC. Mỗi tài khoản chỉ được xác thực một lần.',
        409,
        'KYC_ALREADY_APPROVED',
      );
    }
    if (previous?.status === 'PENDING') {
      throw new AppError(
        'Hồ sơ KYC đang chờ duyệt. Vui lòng chờ kết quả trước khi nộp lại.',
        409,
        'KYC_ALREADY_PENDING',
      );
    }

    const cleanedIdNumber = data.idNumber.trim();
    if (!/^[0-9]{9}$|^[0-9]{12}$/.test(cleanedIdNumber)) {
      throw new AppError('Số CMND/CCCD phải gồm 9 hoặc 12 chữ số hợp lệ', 400);
    }

    const hashedId = hashIdNumber(cleanedIdNumber);
    const encryptedId = encryptData(cleanedIdNumber);
    const encryptedAddress = encryptData(data.permanentAddress);

    const duplicateApprovedKyc = typeof prisma.kycSubmission?.findFirst === 'function'
      ? await prisma.kycSubmission.findFirst({
          where: {
            OR: [
              { idNumberHash: hashedId },
              { idNumber: cleanedIdNumber },
            ],
            userId: { not: userId },
            status: 'APPROVED',
          },
          select: { id: true },
        })
      : null;
    if (duplicateApprovedKyc) {
      throw new AppError('Số CMND/CCCD này đã được xác thực cho một tài khoản khác', 409, 'KYC_ID_NUMBER_DUPLICATE');
    }

    const submissionData = {
      ...data,
      idNumber: encryptedId,
      idNumberHash: hashedId,
      permanentAddress: encryptedAddress,
    };

    const result = await prisma.kycSubmission.upsert({
      where: { userId },
      create: { userId, ...submissionData, status: 'PENDING' },
      update: { ...submissionData, status: 'PENDING', rejectionReason: null, reviewedById: null, reviewedAt: null },
    });
    await Promise.all([
      previous?.frontIdUrl && storageService.deleteImage(previous.frontIdUrl, 'authenticated'),
      previous?.backIdUrl && storageService.deleteImage(previous.backIdUrl, 'authenticated'),
    ]);
    await auditService.record({
      userId,
      action: 'SUBMIT_KYC',
      entityType: 'KycSubmission',
      entityId: result.id,
      metadata: { idNumber: cleanedIdNumber },
    }).catch(() => undefined);
    // ADMIN cần thấy hồ sơ KYC mới trong trung tâm thông báo để xử lý hàng đợi.
    // Lỗi thông báo không được làm hỏng việc nộp KYC đã commit.
    const admins = await prisma.user
      .findMany({ where: { role: 'ADMIN', isActive: true }, select: { id: true } })
      .catch(() => []);
    await notificationService
      .notifyUsers(
        admins.map((admin) => admin.id),
        {
          title: 'Hồ sơ KYC mới',
          content: 'Có hồ sơ xác minh danh tính mới đang chờ duyệt.',
          type: 'KYC',
          referenceId: result.id,
        },
        (adminId) => `kyc:${result.id}:submitted:${adminId}`,
      )
      .catch(() => undefined);
    return result;
  })(),

  /**
   * Hồ sơ CÔNG KHAI của một người dùng (mọi role).
   *
   * Nguyên tắc bảo mật: chỉ trả thông tin người khác được phép thấy. KHÔNG bao
   * giờ trả `email`, `phone`, toạ độ nhà của thợ hay dữ liệu KYC thô. Phần chi
   * tiết thay đổi theo role:
   *  - STAFF: kỹ năng, mô tả kinh nghiệm, khoảng giá, số việc đã hoàn thành,
   *    điểm đánh giá tổng hợp từ review TASK;
   *  - LANDLORD: số cơ sở / phòng đang quản lý, số công việc đã hoàn thành;
   *  - TENANT: mô tả bản thân + nghề nghiệp (nếu đã khai trong hồ sơ).
   */
  getPublicProfile: async (userId: string) => {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        fullName: true,
        phone: true,
        avatarUrl: true,
        role: true,
        isActive: true,
        createdAt: true,
        profile: { select: { bio: true, occupation: true } },
        kycSubmission: { select: { status: true, permanentAddress: true } },
        roommatePreference: {
          select: {
            currentAddress: true,
            currentWard: true,
            currentDistrict: true,
            currentProvince: true,
          },
        },
        properties: {
          select: { address: true, ward: true, district: true, province: true },
          take: 1,
          orderBy: { createdAt: 'desc' },
        },
        staffProfile: {
          select: {
            description: true,
            serviceAddress: true,
            priceMin: true,
            priceMax: true,
            isAvailable: true,
            skills: { select: { category: true }, orderBy: { category: 'asc' } },
          },
        },
      },
    });
    if (!user || !user.isActive) throw new AppError('Không tìm thấy người dùng', 404);

    // Che 4 số cuối điện thoại
    const rawPhone = user.phone?.trim();
    const maskedPhone = rawPhone
      ? (rawPhone.length <= 4 ? '****' : rawPhone.slice(0, -4) + '****')
      : 'Không có';

    // Tìm hợp đồng của người dùng (kể cả chính chủ lẫn ở ghép / thuê chung)
    const [primaryContracts, coTenantDeclarations] = await Promise.all([
      prisma.contract.findMany({
        where: { tenantId: user.id, status: 'ACTIVE' },
        include: { room: { include: { property: true } } },
      }),
      prisma.roomOccupancyDeclaration.findMany({
        where: {
          tenantId: user.id,
          status: { in: ['PENDING', 'VERIFIED'] },
          supersededAt: null,
          contract: { status: 'ACTIVE' },
        },
        include: {
          contract: { include: { room: { include: { property: true } } } },
        },
      }),
    ]);

    const activeContractIds = new Set<string>();
    let activeRentedPropertyAddress: string | null = null;

    for (const c of primaryContracts) {
      activeContractIds.add(c.id);
      if (!activeRentedPropertyAddress && c.room?.property?.address) {
        activeRentedPropertyAddress = c.room.property.address;
      }
    }
    for (const d of coTenantDeclarations) {
      if (d.contract) {
        activeContractIds.add(d.contract.id);
        if (!activeRentedPropertyAddress && d.contract.room?.property?.address) {
          activeRentedPropertyAddress = d.contract.room.property.address;
        }
      }
    }

    // Che địa chỉ chi tiết (chỉ giữ phần Quận/Huyện, Tỉnh/TP)
    const maskAddress = (fullAddr?: string | null): string => {
      if (!fullAddr) return 'Không có';
      const parts = fullAddr.split(',').map((p) => p.trim());
      if (parts.length > 1) {
        return `***, ${parts.slice(1).join(', ')}`;
      }
      return '*** (Địa chỉ đã che chi tiết)';
    };

    let displayAddress = 'Không có';
    if (activeRentedPropertyAddress) {
      displayAddress = maskAddress(activeRentedPropertyAddress);
    } else if (user.kycSubmission?.permanentAddress) {
      const decryptedPermanent = decryptData(user.kycSubmission.permanentAddress);
      displayAddress = maskAddress(decryptedPermanent);
    } else if (user.roommatePreference) {
      const prefAddr = [
        user.roommatePreference.currentAddress,
        user.roommatePreference.currentWard,
        user.roommatePreference.currentDistrict,
        user.roommatePreference.currentProvince,
      ]
        .map((s) => s?.trim())
        .filter(Boolean)
        .join(', ');
      if (prefAddr) {
        displayAddress = maskAddress(prefAddr);
      }
    } else if (user.staffProfile?.serviceAddress) {
      displayAddress = maskAddress(user.staffProfile.serviceAddress);
    } else if (user.properties?.[0]) {
      const prop = user.properties[0];
      const propAddr = [prop.address, prop.ward, prop.district, prop.province]
        .map((s) => s?.trim())
        .filter(Boolean)
        .join(', ');
      if (propAddr) {
        displayAddress = maskAddress(propAddr);
      }
    }

    const base = {
      id: user.id,
      fullName: user.fullName,
      avatarUrl: user.avatarUrl,
      role: user.role,
      phone: maskedPhone,
      address: displayAddress,
      joinedAt: user.createdAt,
      bio: user.profile?.bio ?? null,
      occupation: user.profile?.occupation ?? null,
      kycVerified: user.kycSubmission?.status === 'APPROVED',
    };

    if (user.role === 'STAFF') {
      const [completedTasks, taskIds] = await Promise.all([
        prisma.maintenanceTask.count({ where: { assignedStaffId: user.id, status: 'COMPLETED' } }),
        prisma.maintenanceTask.findMany({
          where: { assignedStaffId: user.id, status: 'COMPLETED' },
          select: { id: true },
        }),
      ]);
      const reviews = taskIds.length
        ? await prisma.review.aggregate({
            where: { targetType: 'TASK', targetId: { in: taskIds.map((task) => task.id) } },
            _avg: { rating: true },
            _count: { _all: true },
          })
        : null;

      return {
        ...base,
        stats: {
          completedTasks,
          reviewCount: reviews?._count._all ?? 0,
          averageRating: reviews?._avg.rating ? Number(reviews._avg.rating.toFixed(1)) : 0,
        },
        staffProfile: user.staffProfile
          ? {
              ...user.staffProfile,
              priceMin: user.staffProfile.priceMin?.toString() ?? null,
              priceMax: user.staffProfile.priceMax?.toString() ?? null,
            }
          : null,
      };
    }

    if (user.role === 'LANDLORD') {
      const [properties, rooms, completedTasks] = await Promise.all([
        prisma.property.count({ where: { landlordId: user.id } }),
        prisma.room.count({ where: { property: { landlordId: user.id } } }),
        prisma.maintenanceTask.count({ where: { landlordId: user.id, status: 'COMPLETED' } }),
      ]);
      return { ...base, stats: { properties, rooms, completedTasks } };
    }

    if (user.role === 'ADMIN') {
      return { ...base, stats: {} };
    }

    // TENANT: số lượng hợp đồng bao gồm cả hợp đồng chính chủ và thuê chung / ở ghép
    const completedTasks = await prisma.maintenanceTask.count({ where: { landlordId: user.id, status: 'COMPLETED' } });
    return {
      ...base,
      stats: {
        activeContracts: activeContractIds.size,
        completedTasks,
      },
    };
  },

  getMyKyc: async (userId: string) => {
    const result = await prisma.kycSubmission.findUnique({ where: { userId } });
    if (!result) return null;
    return {
      ...result,
      idNumber: decryptData(result.idNumber),
      permanentAddress: decryptData(result.permanentAddress),
      // Hồ sơ APPROVED đã xoá ảnh: hai cột là NULL và không được cố tạo signed URL.
      frontIdUrl: result.frontIdUrl
        ? storageService.getPrivateImageUrl(result.frontIdUrl)
        : null,
      backIdUrl: result.backIdUrl
        ? storageService.getPrivateImageUrl(result.backIdUrl)
        : null,
    };
  },
};