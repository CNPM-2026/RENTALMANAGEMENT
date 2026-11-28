import { beforeEach, describe, expect, it, vi } from 'vitest';
import { adminService } from '../../src/services/admin.service';

const mocks = vi.hoisted(() => {
  const tx = {
    $queryRaw: vi.fn(),
    user: { update: vi.fn() },
    refreshToken: { updateMany: vi.fn() },
    post: { updateMany: vi.fn() },
  };
  return {
    tx,
    transaction: vi.fn(),
    maintenanceTaskFindMany: vi.fn(),
    maintenanceTaskUpdate: vi.fn(),
    maintenanceTaskApplicationUpdateMany: vi.fn(),
    blacklistUpsert: vi.fn(),
    blacklistDeleteMany: vi.fn(),
    notifyUsers: vi.fn(),
    auditRecord: vi.fn(),
  };
});

vi.mock('../../src/config/db', () => ({
  default: {
    $transaction: mocks.transaction,
    maintenanceTask: {
      findMany: mocks.maintenanceTaskFindMany,
      update: mocks.maintenanceTaskUpdate,
    },
    maintenanceTaskApplication: {
      updateMany: mocks.maintenanceTaskApplicationUpdateMany,
    },
    blacklist: {
      upsert: mocks.blacklistUpsert,
      deleteMany: mocks.blacklistDeleteMany,
    },
    contract: {
      findMany: vi.fn().mockResolvedValue([]),
      updateMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
  },
}));

vi.mock('../../src/services/audit.service', () => ({
  auditService: { record: mocks.auditRecord },
}));

vi.mock('../../src/services/notification.service', () => ({
  notificationService: {
    notifyUsers: mocks.notifyUsers,
    createNotification: vi.fn(),
  },
}));

vi.mock('../../src/services/storage.service', () => ({
  storageService: { deleteImage: vi.fn(), getPrivateImageUrl: vi.fn() },
}));

describe('adminService ban handling for Staff tasks and Blacklist', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.transaction.mockImplementation(async (arg: unknown) => {
      return (arg as (tx: unknown) => unknown)(mocks.tx);
    });
    mocks.tx.$queryRaw.mockResolvedValue([{ id: 'staff-1', role: 'STAFF', is_active: true }]);
    mocks.auditRecord.mockResolvedValue({});
    mocks.maintenanceTaskFindMany.mockResolvedValue([]);
    mocks.maintenanceTaskUpdate.mockResolvedValue({});
    mocks.maintenanceTaskApplicationUpdateMany.mockResolvedValue({ count: 1 });
    mocks.blacklistUpsert.mockResolvedValue({});
    mocks.blacklistDeleteMany.mockResolvedValue({ count: 1 });
    mocks.notifyUsers.mockResolvedValue({});
  });

  it('removes banned staff from assigned maintenance tasks, resets task to OPEN, and notifies landlord', async () => {
    mocks.tx.user.update.mockResolvedValue({
      id: 'staff-1',
      fullName: 'Nguyễn Văn Thợ',
      email: 'tho@example.com',
      phone: '0988776655',
      role: 'STAFF',
      isActive: false,
    });

    mocks.maintenanceTaskFindMany.mockResolvedValue([
      {
        id: 'task-101',
        title: 'Sửa đường ống nước tầng 2',
        landlordId: 'landlord-99',
        status: 'ASSIGNED',
      },
    ]);

    await adminService.updateUserStatus('admin-1', 'staff-1', false, 'Vi phạm quy chế dịch vụ');

    // 1. Task phải được query theo assignedStaffId
    expect(mocks.maintenanceTaskFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          assignedStaffId: 'staff-1',
          status: { in: ['ASSIGNED', 'IN_PROGRESS', 'SUBMITTED'] },
        }),
      })
    );

    // 2. Thợ phải bị xóa khỏi task và task reset về OPEN
    expect(mocks.maintenanceTaskUpdate).toHaveBeenCalledWith({
      where: { id: 'task-101' },
      data: {
        assignedStaffId: null,
        assignedApplicationId: null,
        assignedAt: null,
        status: 'OPEN',
      },
    });

    // 3. Đơn ứng tuyển của thợ phải bị chuyển sang REJECTED
    expect(mocks.maintenanceTaskApplicationUpdateMany).toHaveBeenCalledWith({
      where: { taskId: 'task-101', staffId: 'staff-1' },
      data: { status: 'REJECTED' },
    });

    // 4. Chủ trọ (landlord) phải nhận được thông báo
    expect(mocks.notifyUsers).toHaveBeenCalledWith(
      ['landlord-99'],
      expect.objectContaining({
        title: 'Thợ bảo trì bị khóa tài khoản',
        content: expect.stringContaining('Nguyễn Văn Thợ'),
        type: 'TASK',
        referenceId: 'task-101',
      }),
      expect.any(Function)
    );
  });

  it('adds email and phone to blacklist with reason when user is banned', async () => {
    mocks.tx.user.update.mockResolvedValue({
      id: 'user-88',
      fullName: 'Lê Khanh',
      email: 'khanh@example.com',
      phone: '0359884008',
      role: 'TENANT',
      isActive: false,
    });

    await adminService.updateUserStatus('admin-1', 'user-88', false, 'Gian lận thanh toán');

    // Email phải vào blacklist kèm lý do
    expect(mocks.blacklistUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { value: 'khanh@example.com' },
        create: expect.objectContaining({
          type: 'EMAIL',
          value: 'khanh@example.com',
          reason: expect.stringContaining('Gian lận thanh toán'),
          createdById: 'admin-1',
        }),
      })
    );

    // SĐT phải vào blacklist kèm lý do
    expect(mocks.blacklistUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { value: '0359884008' },
        create: expect.objectContaining({
          type: 'PHONE',
          value: '0359884008',
          reason: expect.stringContaining('Gian lận thanh toán'),
          createdById: 'admin-1',
        }),
      })
    );
  });

  it('removes email and phone from blacklist when user is unbanned', async () => {
    mocks.tx.user.update.mockResolvedValue({
      id: 'user-88',
      fullName: 'Lê Khanh',
      email: 'khanh@example.com',
      phone: '0359884008',
      role: 'TENANT',
      isActive: true,
    });

    await adminService.updateUserStatus('admin-1', 'user-88', true);

    // Email và SĐT phải được xóa khỏi blacklist
    expect(mocks.blacklistDeleteMany).toHaveBeenCalledWith({
      where: {
        value: { in: ['khanh@example.com', '0359884008'] },
      },
    });
  });
});
