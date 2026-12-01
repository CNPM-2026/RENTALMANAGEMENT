import { beforeEach, describe, expect, it, vi } from 'vitest';
import { contractService } from '../../src/services/contract.service';

const mocks = vi.hoisted(() => ({
  contractFindUnique: vi.fn(),
  contractUpdateMany: vi.fn(),
  contractFindUniqueOrThrow: vi.fn(),
  transaction: vi.fn(),
  auditRecord: vi.fn(),
}));

vi.mock('../../src/config/db', () => ({
  default: {
    $transaction: mocks.transaction,
    contract: {
      findUnique: mocks.contractFindUnique,
    },
  },
}));

vi.mock('../../src/services/audit.service', () => ({
  auditService: { record: mocks.auditRecord },
}));

vi.mock('../../src/services/notification.service', () => ({
  notificationService: { createNotification: vi.fn() },
}));

vi.mock('../../src/services/roomDemand.service', () => ({
  roomDemandService: {
    cancelOpenDemand: vi.fn(),
    notifyCancelledDemand: vi.fn(),
  },
}));

vi.mock('../../src/services/contractLifecycle.service', () => ({
  contractLifecycleService: { checkAndNotifyExpiringContracts: vi.fn() },
}));

vi.mock('../../src/services/kycGate.service', () => ({
  assertKycApproved: vi.fn(),
  loadKycState: vi.fn(),
  TENANT_KYC_REQUIRED: 'TENANT_KYC_REQUIRED',
}));

const contract = {
  id: 'contract-1',
  tenantId: 'tenant-1',
  status: 'PENDING',
  tenantSignedAt: null,
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.contractFindUnique.mockResolvedValue(contract);
  mocks.contractUpdateMany.mockResolvedValue({ count: 1 });
  mocks.contractFindUniqueOrThrow.mockResolvedValue({
    ...contract,
    status: 'ACTIVE',
    landlordSignedAt: new Date('2026-01-01T00:00:00.000Z'),
    tenantSignedAt: new Date('2026-01-02T00:00:00.000Z'),
  });
  mocks.transaction.mockImplementation(async (callback: (tx: unknown) => unknown) =>
    callback({
      contract: {
        updateMany: mocks.contractUpdateMany,
        findUniqueOrThrow: mocks.contractFindUniqueOrThrow,
      },
    }),
  );
  mocks.auditRecord.mockResolvedValue(undefined);
});

describe('contractService.signContract', () => {
  it('records tenant signature and activates the pending contract', async () => {
    const result = await contractService.signContract('tenant-1', 'contract-1');

    expect(result).toMatchObject({ id: 'contract-1', status: 'ACTIVE' });
    expect(mocks.contractUpdateMany).toHaveBeenCalledWith({
      where: {
        id: 'contract-1',
        tenantId: 'tenant-1',
        status: 'PENDING',
        tenantSignedAt: null,
      },
      data: { tenantSignedAt: expect.any(Date), status: 'ACTIVE' },
    });
  });

  it('rejects a user who is not the contract tenant', async () => {
    await expect(
      contractService.signContract('tenant-2', 'contract-1'),
    ).rejects.toMatchObject({ statusCode: 403 });

    expect(mocks.contractUpdateMany).not.toHaveBeenCalled();
  });
});
