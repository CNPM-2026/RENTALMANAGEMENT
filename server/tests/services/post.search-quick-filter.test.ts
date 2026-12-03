import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  postCount: vi.fn(),
  postFindMany: vi.fn(),
}));

vi.mock('../../src/config/db', () => ({
  default: {
    post: {
      count: mocks.postCount,
      findMany: mocks.postFindMany,
    },
  },
}));

vi.mock('../../src/services/storage.service', () => ({ storageService: {} }));
vi.mock('../../src/services/notification.service', () => ({ notificationService: {} }));
vi.mock('../../src/services/audit.service', () => ({ auditService: {} }));
vi.mock('../../src/services/kycGate.service', () => ({
  assertKycApproved: vi.fn(),
  loadKycState: vi.fn(),
}));

import { postService } from '../../src/services/post.service';

describe('postService.searchPosts quick filters', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.postCount.mockResolvedValue(0);
    mocks.postFindMany.mockResolvedValue([]);
  });

  it('searches free-time rules and listing text instead of requiring a matching amenity ID', async () => {
    await postService.searchPosts({
      quickFilters: ['free-time'],
      page: 1,
      limit: 10,
    });

    const where = mocks.postCount.mock.calls[0][0].where;
    const serializedWhere = JSON.stringify(where);

    expect(serializedWhere).toContain('"rules"');
    expect(serializedWhere).toContain('"description"');
    expect(serializedWhere).toContain('giờ giấc tự do');
    expect(mocks.postFindMany.mock.calls[0][0].where).toEqual(where);
  });
});
