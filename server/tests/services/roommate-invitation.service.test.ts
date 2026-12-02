import { beforeEach, describe, expect, it, vi } from 'vitest';
import { roommateInvitationService } from '../../src/services/roommate-invitation.service';

const mocks = vi.hoisted(() => ({
  invitationFindUnique: vi.fn(),
  invitationUpdate: vi.fn(),
  declarationUpdateMany: vi.fn(),
  notifyCreate: vi.fn(),
}));

vi.mock('../../src/config/db', () => ({
  default: {
    roommateInvitation: {
      findUnique: mocks.invitationFindUnique,
      update: mocks.invitationUpdate,
    },
    roomOccupancyDeclaration: {
      updateMany: mocks.declarationUpdateMany,
    },
  },
}));

vi.mock('../../src/services/notification.service', () => ({
  notificationService: { createNotification: mocks.notifyCreate },
}));

vi.mock('../../src/services/kycGate.service', () => ({
  assertKycApproved: vi.fn(),
  loadKycState: vi.fn(),
}));

beforeEach(() => {
  vi.resetAllMocks();
  mocks.notifyCreate.mockResolvedValue({});
});

describe('roommateInvitationService.updateStatus', () => {
  it('does NOT supersede unrelated PENDING occupancy declarations when declining an invitation', async () => {
    mocks.invitationFindUnique.mockResolvedValue({
      id: 'inv-1',
      senderId: 'sender-1',
      recipientId: 'recipient-1',
      roomId: 'room-1',
      status: 'PENDING',
      sender: { id: 'sender-1', fullName: 'Sender', role: 'TENANT' },
      recipient: { id: 'recipient-1', fullName: 'Recipient', role: 'TENANT' },
      post: { id: 'post-1', title: 'Find roommate', roomId: 'room-1' },
    });
    mocks.invitationUpdate.mockResolvedValue({ id: 'inv-1', status: 'DECLINED' });

    const res = await roommateInvitationService.updateStatus('recipient-1', 'inv-1', 'DECLINED');

    expect(res.status).toBe('DECLINED');
    expect(mocks.declarationUpdateMany).not.toHaveBeenCalled();
  });
});
