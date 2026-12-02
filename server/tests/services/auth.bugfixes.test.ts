import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NO_PASSWORD } from '../../src/utils/email';
import { authService } from '../../src/services/auth.service';

const mocks = vi.hoisted(() => {
  const tx = {
    user: { create: vi.fn() },
    emailVerificationCode: { create: vi.fn() },
  };
  return {
    tx,
    transaction: vi.fn(),
    userFindMany: vi.fn(),
    userFindUnique: vi.fn(),
    userDeleteMany: vi.fn(),
    sendEmailVerification: vi.fn(),
    checkBlacklist: vi.fn(),
  };
});

vi.mock('../../src/config/env', () => ({
  env: {
    OTP_PEPPER: 'test-otp-pepper-with-at-least-32-characters-long',
    OTP_PEPPER_VERSION: 1,
    JWT_SECRET: 'test-jwt-secret-with-at-least-32-characters-long',
    DB_URL: 'postgresql://postgres:postgres@localhost:5432/rental_test',
  },
}));

vi.mock('../../src/config/db', () => ({
  default: {
    $transaction: mocks.transaction,
    user: {
      findMany: mocks.userFindMany,
      findUnique: mocks.userFindUnique,
      deleteMany: mocks.userDeleteMany,
    },
    emailVerificationCode: { findFirst: vi.fn() },
  },
}));

vi.mock('../../src/services/mail.service', () => ({
  mailService: { sendEmailVerification: mocks.sendEmailVerification, sendPasswordReset: vi.fn() },
}));

vi.mock('../../src/services/blacklist.service', () => ({
  blacklistService: { checkBlacklist: mocks.checkBlacklist },
}));

vi.mock('../../src/services/audit.service', () => ({
  auditService: { record: vi.fn() },
}));

beforeEach(() => {
  vi.resetAllMocks();
  mocks.checkBlacklist.mockResolvedValue(undefined);
  mocks.sendEmailVerification.mockResolvedValue(undefined);
  mocks.userDeleteMany.mockResolvedValue({ count: 0 });
  mocks.transaction.mockImplementation(async (cb: (tx: unknown) => unknown) => cb(mocks.tx));
});

describe('authService bug fixes', () => {
  it('register cleanup requires some: {} with every: { expiresAt: { lt } } so unverified users without OTP codes are not deleted', async () => {
    mocks.userFindMany.mockResolvedValue([]);
    mocks.tx.user.create.mockResolvedValue({
      id: 'u-1',
      email: 'new@rental.local',
      fullName: 'New User',
      role: 'TENANT',
      createdAt: new Date(),
    });
    mocks.tx.emailVerificationCode.create.mockResolvedValue({ id: 'otp-1' });

    await authService.register({
      email: 'new@rental.local',
      password: 'Password123!',
      fullName: 'New User',
      phone: '0901234567',
      role: 'TENANT',
    });

    expect(mocks.userFindMany).toHaveBeenNthCalledWith(1, {
      where: {
        isEmailVerified: false,
        emailVerificationCodes: {
          some: {},
          every: { expiresAt: { lt: expect.any(Date) } },
        },
      },
      select: { id: true },
    });
  });

  it('changePassword rejects Google-only NO_PASSWORD accounts with Google guidance error', async () => {
    mocks.userFindUnique.mockResolvedValue({
      id: 'u-google',
      isActive: true,
      passwordHash: NO_PASSWORD,
    });

    await expect(
      authService.changePassword('u-google', 'anything', 'NewPassword123!'),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: expect.stringContaining('Google'),
    });
  });
});
