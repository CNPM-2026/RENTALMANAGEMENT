import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Server as HttpServer } from 'http';

const mocks = vi.hoisted(() => {
  const handlers = new Map<string, (...args: unknown[]) => unknown>();
  const roomEmit = vi.fn();
  const socketTo = vi.fn(() => ({ emit: roomEmit }));
  const socket = {
    user: { id: 'user-1', role: 'TENANT' },
    data: { authVersion: 1 },
    connected: true,
    join: vi.fn(),
    leave: vi.fn(),
    emit: vi.fn(),
    disconnect: vi.fn(),
    use: vi.fn(),
    on: vi.fn((event: string, handler: (...args: unknown[]) => unknown) => {
      handlers.set(event, handler);
    }),
    to: socketTo,
  };

  let connectionListener: ((s: typeof socket) => void) | null = null;
  class MockServer {
    use = vi.fn();
    on = vi.fn((event: string, listener: (s: typeof socket) => void) => {
      if (event === 'connection') connectionListener = listener;
    });
  }

  return {
    handlers,
    roomEmit,
    socketTo,
    socket,
    MockServer,
    getConnectionListener: () => connectionListener,
    memberFindUnique: vi.fn(),
  };
});

vi.mock('socket.io', () => ({ Server: mocks.MockServer }));
vi.mock('../../src/config/db', () => ({
  default: {
    user: { findUnique: vi.fn() },
    conversationMember: { findUnique: mocks.memberFindUnique },
  },
}));
vi.mock('../../src/socket/socket.instance', () => ({ setIoInstance: vi.fn() }));
vi.mock('../../src/config/env', () => ({ env: { CORS_ORIGIN: 'http://localhost:3000' } }));
vi.mock('../../src/services/chat.service', () => ({ chatService: { sendMessage: vi.fn() } }));

import { initSocket } from '../../src/socket';

describe('Socket typing event', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.handlers.clear();
  });

  it('emits conversationId alongside userId and isTyping for members', async () => {
    mocks.memberFindUnique.mockResolvedValue({ conversationId: 'conv-1', userId: 'user-1' });
    initSocket({} as HttpServer);
    const onConnection = mocks.getConnectionListener();
    expect(onConnection).toBeTypeOf('function');
    onConnection!(mocks.socket);

    const typingHandler = mocks.handlers.get('typing');
    expect(typingHandler).toBeTypeOf('function');

    await typingHandler!({ conversationId: 'conv-1', isTyping: true });

    expect(mocks.socketTo).toHaveBeenCalledWith('conversation_conv-1');
    expect(mocks.roomEmit).toHaveBeenCalledWith('user_typing', {
      conversationId: 'conv-1',
      userId: 'user-1',
      isTyping: true,
    });
  });

  it('rejects typing emit when user is not a conversation member', async () => {
    mocks.memberFindUnique.mockResolvedValue(null);
    initSocket({} as HttpServer);
    mocks.getConnectionListener()!(mocks.socket);

    const typingHandler = mocks.handlers.get('typing');
    await typingHandler!({ conversationId: 'conv-other', isTyping: true });

    expect(mocks.socketTo).not.toHaveBeenCalled();
    expect(mocks.socket.emit).toHaveBeenCalledWith(
      'error_message',
      'Bạn không thuộc cuộc trò chuyện này',
    );
  });
});
