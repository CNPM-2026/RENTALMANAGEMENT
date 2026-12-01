import { beforeEach, describe, expect, it, vi } from 'vitest';
import { statisticService } from '../../src/services/statistic.service';

const mocks = vi.hoisted(() => ({
  transaction: vi.fn(),
  userCount: vi.fn(),
  userGroupBy: vi.fn(),
  postCount: vi.fn(),
  postAggregate: vi.fn(),
  appointmentCount: vi.fn(),
  reportCount: vi.fn(),
  roomCount: vi.fn(),
  kycCount: vi.fn(),
  propertyCount: vi.fn(),
}));

vi.mock('../../src/config/db', () => ({
  default: {
    $transaction: mocks.transaction,
    user: { count: mocks.userCount, groupBy: mocks.userGroupBy },
    post: { count: mocks.postCount, aggregate: mocks.postAggregate },
    appointment: { count: mocks.appointmentCount },
    report: { count: mocks.reportCount },
    room: { count: mocks.roomCount },
    kycSubmission: { count: mocks.kycCount },
    property: { count: mocks.propertyCount },
  },
}));

beforeEach(() => {
  vi.resetAllMocks();
  mocks.transaction.mockResolvedValue([
    12,
    8,
    7,
    2,
    3,
    10,
    4,
    5,
    6,
    3,
    { _sum: { viewCount: 99 } },
    [{ role: 'ADMIN', _count: { _all: 5 } }],
  ]);
});

describe('statisticService.getAdminStats', () => {
  it('fetches all dashboard counts in one transaction', async () => {
    const result = await statisticService.getAdminStats();

    expect(mocks.transaction).toHaveBeenCalledOnce();
    expect(mocks.transaction.mock.calls[0][0]).toHaveLength(12);
    expect(result.overview).toMatchObject({
      totalUsers: 12,
      totalPosts: 8,
      totalRooms: 10,
      occupiedRooms: 4,
      totalPostViews: 99,
    });
    expect(result.usersByRole).toEqual([{ role: 'ADMIN', count: 5 }]);
  });
});
