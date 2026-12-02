import prisma from '../config/db';
import { AppError } from '../utils/AppError';
import { auditService } from './audit.service';

const DEFAULT_ROOM_TYPE_NAMES = [
  'Nhà trọ',
  'Phòng trọ thường',
  'Studio mini',
  'Phòng gác lửng',
  'Căn hộ',
  'Nhà nguyên căn',
];

export const roomTypeService = {
  ensureDefaults: async () => {
    await prisma.roomType.createMany({
      data: DEFAULT_ROOM_TYPE_NAMES.map((name) => ({ name })),
      skipDuplicates: true,
    });
    const defaultType = await prisma.roomType.findUnique({ where: { name: 'Nhà trọ' } });
    if (!defaultType) throw new AppError('Không thể khởi tạo loại phòng mặc định', 500);
  },

  getAll: async () => {
    await roomTypeService.ensureDefaults();
    return prisma.roomType.findMany({ orderBy: { name: 'asc' } });
  },

  resolveId: async (roomTypeId?: string | null) => {
    await roomTypeService.ensureDefaults();
    if (!roomTypeId) {
      const defaultType = await prisma.roomType.findUnique({ where: { name: 'Nhà trọ' } });
      if (!defaultType) throw new AppError('Không thể khởi tạo loại phòng mặc định', 500);
      return defaultType.id;
    }

    const roomType = await prisma.roomType.findUnique({ where: { id: roomTypeId } });
    if (!roomType) throw new AppError('Loại phòng không tồn tại', 400);
    return roomType.id;
  },

  create: async (name: string, adminId?: string) => {
    const normalizedName = name.trim();
    if (!normalizedName) throw new AppError('Tên loại phòng không được để trống', 400);

    const duplicate = await prisma.roomType.findFirst({
      where: { name: { equals: normalizedName, mode: 'insensitive' } },
      select: { id: true },
    });
    if (duplicate) throw new AppError('Loại phòng này đã tồn tại', 409);

    const created = await prisma.roomType.create({ data: { name: normalizedName } });
    await auditService.record({
      userId: adminId,
      action: 'CREATE_ROOM_TYPE',
      entityType: 'RoomType',
      entityId: created.id,
      metadata: { name: normalizedName },
    }).catch(() => undefined);
    return created;
  },
};
