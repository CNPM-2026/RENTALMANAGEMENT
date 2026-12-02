import { beforeEach, describe, expect, it, vi } from 'vitest';
import { contractService } from '../../src/services/contract.service';
import { contractLifecycleService } from '../../src/services/contractLifecycle.service';
import { roomDemandService } from '../../src/services/roomDemand.service';

const mocks = vi.hoisted(() => {
  const tx = {
    room: { findUnique: vi.fn(), updateMany: vi.fn() },
    post: { findFirst: vi.fn(), updateMany: vi.fn() },
    contract: { findFirst: vi.fn(), updateMany: vi.fn(), update: vi.fn(), findUniqueOrThrow: vi.fn() },
    roomOccupancyDeclaration: { updateMany: vi.fn() },
    contractRenewalRequest: { updateMany: vi.fn(), findUniqueOrThrow: vi.fn() },
  };
  return {
    tx,
    transaction: vi.fn(),
    contractFindUnique: vi.fn(),
    contractFindMany: vi.fn(),
    contractUpdateMany: vi.fn(),
    renewalFindUnique: vi.fn(),
    notifyCreate: vi.fn(),
    notifyUsers: vi.fn(),
    cancelOpenDemand: vi.fn(),
    notifyCancelledDemand: vi.fn(),
    reopenLatestRentOutPost: vi.fn(),
  };
});

vi.mock('../../src/config/db', () => ({
  default: {
    $transaction: mocks.transaction,
    contract: {
      findUnique: mocks.contractFindUnique,
      findMany: mocks.contractFindMany,
      updateMany: mocks.contractUpdateMany,
    },
    contractRenewalRequest: {
      findUnique: mocks.renewalFindUnique,
    },
  },
}));

vi.mock('../../src/services/notification.service', () => ({
  notificationService: {
    createNotification: mocks.notifyCreate,
    notifyUsers: mocks.notifyUsers,
  },
}));

vi.mock('../../src/services/audit.service', () => ({
  auditService: { record: vi.fn() },
}));

vi.mock('../../src/services/kycGate.service', () => ({
  assertKycApproved: vi.fn(),
  loadKycState: vi.fn(),
  TENANT_KYC_REQUIRED: 'TENANT_KYC_REQUIRED',
}));

vi.mock('../../src/services/roomDemand.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/services/roomDemand.service')>();
  return {
    roomDemandService: {
      ...actual.roomDemandService,
      cancelOpenDemand: mocks.cancelOpenDemand,
      notifyCancelledDemand: mocks.notifyCancelledDemand,
      reopenLatestRentOutPost: mocks.reopenLatestRentOutPost,
    },
  };
});

beforeEach(() => {
  vi.resetAllMocks();
  mocks.transaction.mockImplementation(async (cb: (tx: unknown) => unknown) => cb(mocks.tx));
  mocks.notifyCreate.mockResolvedValue({});
  mocks.notifyUsers.mockResolvedValue({});
  mocks.notifyCancelledDemand.mockResolvedValue(undefined);
  mocks.cancelOpenDemand.mockResolvedValue({ rentalRequests: [], appointments: [] });
  mocks.reopenLatestRentOutPost.mockResolvedValue(undefined);
  mocks.tx.roomOccupancyDeclaration.updateMany.mockResolvedValue({ count: 0 });
  mocks.tx.post.updateMany.mockResolvedValue({ count: 0 });
  mocks.tx.contract.updateMany.mockResolvedValue({ count: 1 });
});

describe('contractService.updateStatus bug fixes', () => {
  it('releases room back to AVAILABLE when cancelling a PENDING contract', async () => {
    mocks.contractFindUnique.mockResolvedValue({
      id: 'c-1',
      roomId: 'room-1',
      tenantId: 'tenant-1',
      status: 'PENDING',
      tenantSignedAt: null,
      room: { id: 'room-1', roomNumber: '101', property: { landlordId: 'landlord-1' } },
    });
    mocks.tx.contract.findFirst.mockResolvedValue(null);
    mocks.tx.room.updateMany.mockResolvedValue({ count: 1 });
    mocks.tx.contract.findUniqueOrThrow.mockResolvedValue({ id: 'c-1', status: 'TERMINATED' });

    const res = await contractService.updateStatus('landlord-1', 'c-1', 'TERMINATED');

    expect(res.status).toBe('TERMINATED');
    expect(mocks.tx.room.updateMany).toHaveBeenCalledWith({
      where: { id: 'room-1', status: 'RENTED' },
      data: { status: 'AVAILABLE' },
    });
    expect(mocks.reopenLatestRentOutPost).toHaveBeenCalledWith(mocks.tx, 'room-1', expect.any(Date));
  });

  it('allows re-activating a SUSPENDED contract when room is already RENTED', async () => {
    mocks.contractFindUnique.mockResolvedValue({
      id: 'c-1',
      roomId: 'room-1',
      tenantId: 'tenant-1',
      status: 'SUSPENDED',
      tenantSignedAt: new Date(),
      room: { id: 'room-1', roomNumber: '101', property: { landlordId: 'landlord-1' } },
    });
    mocks.tx.room.findUnique.mockResolvedValue({ status: 'RENTED' });
    mocks.tx.contract.findUniqueOrThrow.mockResolvedValue({ id: 'c-1', status: 'ACTIVE' });

    const res = await contractService.updateStatus('landlord-1', 'c-1', 'ACTIVE');

    expect(res.status).toBe('ACTIVE');
    expect(mocks.tx.room.updateMany).not.toHaveBeenCalled();
  });
});

describe('contractLifecycleService bug fixes', () => {
  it('resets expiryNotified=false when approving a renewal request', async () => {
    const futureDate = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000);
    mocks.renewalFindUnique.mockResolvedValue({
      id: 'ren-1',
      contractId: 'c-1',
      requestedById: 'tenant-1',
      status: 'PENDING',
      proposedEndDate: futureDate,
      proposedMonthlyRent: null,
      contract: {
        id: 'c-1',
        roomId: 'room-1',
        tenantId: 'tenant-1',
        status: 'ACTIVE',
        room: { roomNumber: '101', property: { landlordId: 'landlord-1' } },
      },
    });
    mocks.tx.contractRenewalRequest.updateMany.mockResolvedValue({ count: 1 });
    mocks.tx.contract.update.mockResolvedValue({ id: 'c-1' });
    mocks.tx.contractRenewalRequest.findUniqueOrThrow.mockResolvedValue({
      id: 'ren-1',
      status: 'APPROVED',
      proposedEndDate: futureDate,
    });

    await contractLifecycleService.respondRenewalRequest(
      { id: 'landlord-1', role: 'LANDLORD' },
      'ren-1',
      { status: 'APPROVED' },
    );

    expect(mocks.tx.contract.update).toHaveBeenCalledWith({
      where: { id: 'c-1' },
      data: expect.objectContaining({
        status: 'ACTIVE',
        endDate: futureDate,
        expiryNotified: false,
      }),
    });
  });

  it('rejects renewal approval if proposedEndDate is already in the past', async () => {
    const pastDate = new Date(Date.now() - 24 * 60 * 60 * 1000);
    mocks.renewalFindUnique.mockResolvedValue({
      id: 'ren-1',
      contractId: 'c-1',
      requestedById: 'tenant-1',
      status: 'PENDING',
      proposedEndDate: pastDate,
      proposedMonthlyRent: null,
      contract: {
        id: 'c-1',
        roomId: 'room-1',
        tenantId: 'tenant-1',
        status: 'ACTIVE',
        room: { roomNumber: '101', property: { landlordId: 'landlord-1' } },
      },
    });
    mocks.tx.contractRenewalRequest.updateMany.mockResolvedValue({ count: 1 });

    await expect(
      contractLifecycleService.respondRenewalRequest(
        { id: 'landlord-1', role: 'LANDLORD' },
        'ren-1',
        { status: 'APPROVED' },
      ),
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it('uses atomic CAS on expiryNotified=false in checkAndNotifyExpiringContracts', async () => {
    mocks.contractFindMany.mockResolvedValue([
      {
        id: 'c-1',
        tenantId: 'tenant-1',
        endDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
        room: { roomNumber: '101', property: { landlordId: 'landlord-1' } },
      },
    ]);
    // Lost the CAS race to a concurrent call
    mocks.contractUpdateMany.mockResolvedValue({ count: 0 });

    await contractLifecycleService.checkAndNotifyExpiringContracts();

    expect(mocks.contractUpdateMany).toHaveBeenCalledWith({
      where: { id: 'c-1', expiryNotified: false },
      data: { expiryNotified: true },
    });
    expect(mocks.notifyUsers).not.toHaveBeenCalled();
  });
});

describe('roomDemandService.reopenLatestRentOutPost', () => {
  it('reopens only the latest CLOSED RENT_OUT post when no active RENT_OUT exists', async () => {
    const realTx = {
      post: {
        findFirst: vi.fn()
          .mockResolvedValueOnce(null) // no existing active RENT_OUT
          .mockResolvedValueOnce({ id: 'post-closed-latest' }),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
    };
    // Call real implementation via vi.importActual
    const actual = await vi.importActual<typeof import('../../src/services/roomDemand.service')>(
      '../../src/services/roomDemand.service',
    );
    const now = new Date('2026-12-01T00:00:00Z');
    await actual.roomDemandService.reopenLatestRentOutPost(realTx as never, 'room-1', now);

    expect(realTx.post.findFirst).toHaveBeenNthCalledWith(1, {
      where: { roomId: 'room-1', postType: 'RENT_OUT', status: { in: ['PENDING', 'APPROVED'] } },
      select: { id: true },
    });
    expect(realTx.post.findFirst).toHaveBeenNthCalledWith(2, {
      where: { roomId: 'room-1', postType: 'RENT_OUT', status: 'CLOSED', author: { isActive: true } },
      orderBy: { updatedAt: 'desc' },
      select: { id: true },
    });
    expect(realTx.post.updateMany).toHaveBeenCalledWith({
      where: { id: 'post-closed-latest', status: 'CLOSED' },
      data: {
        status: 'APPROVED',
        updatedAt: now,
        expiredAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
      },
    });
  });

  it('does not reopen anything if an active RENT_OUT post already exists', async () => {
    const realTx = {
      post: {
        findFirst: vi.fn().mockResolvedValueOnce({ id: 'existing-active' }),
        updateMany: vi.fn(),
      },
    };
    const actual = await vi.importActual<typeof import('../../src/services/roomDemand.service')>(
      '../../src/services/roomDemand.service',
    );
    await actual.roomDemandService.reopenLatestRentOutPost(realTx as never, 'room-1');

    expect(realTx.post.updateMany).not.toHaveBeenCalled();
  });
});
