import { Conversation, Message, User } from "@/types/models";

export interface PopupMessagePreview {
  id: string;
  senderName: string;
  content: string;
  createdAt: string;
}

export interface PopupChatSession {
  conversationId: string;
  conversation: Conversation;
  targetUser: Partial<User> | null;
  minimized: boolean;
  /** Số tin nhắn mới nhận được trong lúc cửa sổ đang thu nhỏ hoặc tab nền. */
  unreadBadge: number;
  /** Tin nhắn mới nhất hiển thị dạng bong bóng preview cạnh avatar khi đang thu nhỏ. */
  latestPreview: PopupMessagePreview | null;
  /** Mốc thời gian tương tác/mở gần nhất để ưu tiên giữ cửa sổ trên màn hình. */
  lastActiveAt: number;
  /** Mốc thời gian kết thúc hiệu ứng nổi bật khi vừa tự bật popup. */
  highlightUntil?: number;
}

/** Số cửa sổ popup mở rộng tối đa cùng lúc theo độ rộng màn hình (giống Facebook Web PC). */
export function getMaxExpandedPopups(viewportWidth: number): number {
  if (viewportWidth < 640) return 1;
  if (viewportWidth < 1280) return 2;
  return 3;
}

/** Trang tin nhắn toàn màn hình không cần bật thêm popup nổi đè lên. */
export function isMessagesRoute(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return /\/messages(?:\/|$)/.test(pathname);
}

/** Tìm thông tin đối phương trong hội thoại 1-1. */
export function resolveConversationTargetUser(
  conversation: Conversation,
  currentUserId?: string | null,
  fallbackTargetUser?: Partial<User> | null,
): Partial<User> | null {
  const memberUser = conversation.members?.find(
    (member) => member.userId !== currentUserId,
  )?.user;
  return memberUser ?? fallbackTargetUser ?? null;
}

/** Tạo object hội thoại tạm thời từ tin nhắn realtime khi client chưa kịp tải danh sách hội thoại mới. */
export function buildProvisionalConversation(
  message: Message,
  currentUserId?: string | null,
): Conversation {
  const members = [
    {
      conversationId: message.conversationId,
      userId: message.senderId,
      user: message.sender ?? { id: message.senderId, fullName: "Người dùng" },
    },
  ];
  if (currentUserId && currentUserId !== message.senderId) {
    members.push({
      conversationId: message.conversationId,
      userId: currentUserId,
      user: { id: currentUserId },
    });
  }
  return {
    id: message.conversationId,
    createdAt: message.createdAt,
    updatedAt: message.createdAt,
    members,
    messages: [message],
    lastMessage: message,
    unreadCount: message.senderId !== currentUserId ? 1 : 0,
  };
}

/**
 * Đảm bảo tổng số cửa sổ đang mở rộng không vượt `maxExpanded`.
 * Cửa sổ mở rộng cũ nhất sẽ tự động thu nhỏ thành bong bóng avatar ở góc phải.
 */
export function enforceExpandedLimit(
  windows: PopupChatSession[],
  maxExpanded: number,
  pinnedConversationId?: string,
): PopupChatSession[] {
  const safeMax = Math.max(1, maxExpanded);
  const expanded = windows.filter((w) => !w.minimized);
  if (expanded.length <= safeMax) return windows;

  const toMinimizeCount = expanded.length - safeMax;
  const victims = expanded
    .filter((w) => w.conversationId !== pinnedConversationId)
    .sort((a, b) => a.lastActiveAt - b.lastActiveAt)
    .slice(0, toMinimizeCount)
    .map((w) => w.conversationId);

  if (victims.length === 0) return windows;
  const victimSet = new Set(victims);

  return windows.map((w) =>
    victimSet.has(w.conversationId) ? { ...w, minimized: true } : w,
  );
}

/** Mở hoặc đưa một cửa sổ chat lên trạng thái mở rộng. */
export function upsertExpandedPopup(
  windows: PopupChatSession[],
  conversation: Conversation,
  targetUser: Partial<User> | null,
  maxExpanded: number,
  options: { now?: number; highlightMs?: number; clearUnread?: boolean } = {},
): PopupChatSession[] {
  const now = options.now ?? Date.now();
  const highlightUntil =
    options.highlightMs && options.highlightMs > 0
      ? now + options.highlightMs
      : undefined;
  const clearUnread = options.clearUnread ?? true;
  const existing = windows.find((w) => w.conversationId === conversation.id);

  let next: PopupChatSession[];
  if (existing) {
    next = windows.map((w) =>
      w.conversationId === conversation.id
        ? {
            ...w,
            conversation,
            targetUser: targetUser ?? w.targetUser,
            minimized: false,
            unreadBadge: clearUnread ? 0 : w.unreadBadge,
            latestPreview: clearUnread ? null : w.latestPreview,
            lastActiveAt: now,
            highlightUntil: highlightUntil ?? w.highlightUntil,
          }
        : w,
    );
  } else {
    const created: PopupChatSession = {
      conversationId: conversation.id,
      conversation,
      targetUser,
      minimized: false,
      unreadBadge: 0,
      latestPreview: null,
      lastActiveAt: now,
      highlightUntil,
    };
    next = [...windows, created];
  }

  return enforceExpandedLimit(next, maxExpanded, conversation.id);
}

function previewTextOf(message: Message): string {
  const trimmed = message.content?.trim();
  if (trimmed) return trimmed;
  if (message.attachment?.name) return `Đã gửi tệp: ${message.attachment.name}`;
  return "Bạn có tin nhắn mới";
}

/**
 * Xử lý trạng thái popup ngay khi có tin nhắn mới từ người khác đến:
 * - Nếu chưa mở popup cho hội thoại này: BẬT NGAY popup mở rộng ở góc dưới bên phải.
 * - Nếu đang mở rộng: giữ nguyên trạng thái mở, làm mới mốc nổi bật (nếu tab nền thì tăng badge).
 * - Nếu người dùng đã thu nhỏ thành bong bóng: tăng badge đỏ + hiện bong bóng xem trước tin nhắn.
 */
export function handleIncomingMessagePopup(
  windows: PopupChatSession[],
  conversation: Conversation,
  message: Message,
  currentUserId: string | null | undefined,
  maxExpanded: number,
  options: { now?: number; isTabHidden?: boolean } = {},
): PopupChatSession[] {
  const now = options.now ?? Date.now();
  const targetUser = resolveConversationTargetUser(
    conversation,
    currentUserId,
    message.sender,
  );
  const existing = windows.find((w) => w.conversationId === conversation.id);
  const senderName =
    message.sender?.fullName ?? targetUser?.fullName ?? "Tin nhắn mới";
  const preview: PopupMessagePreview = {
    id: message.id,
    senderName,
    content: previewTextOf(message),
    createdAt: message.createdAt,
  };

  if (!existing) {
    const created: PopupChatSession = {
      conversationId: conversation.id,
      conversation,
      targetUser,
      minimized: false,
      unreadBadge: options.isTabHidden ? 1 : 0,
      latestPreview: null,
      lastActiveAt: now,
      highlightUntil: now + 3200,
    };
    return enforceExpandedLimit(
      [...windows, created],
      maxExpanded,
      conversation.id,
    );
  }

  if (!existing.minimized) {
    return windows.map((w) =>
      w.conversationId === conversation.id
        ? {
            ...w,
            conversation,
            targetUser: targetUser ?? w.targetUser,
            unreadBadge: options.isTabHidden ? w.unreadBadge + 1 : 0,
            highlightUntil: now + 2200,
          }
        : w,
    );
  }

  // Đang thu nhỏ dạng bong bóng chat head -> cập nhật badge chưa đọc + xem trước tin nhắn
  return windows.map((w) =>
    w.conversationId === conversation.id
      ? {
          ...w,
          conversation,
          targetUser: targetUser ?? w.targetUser,
          unreadBadge: w.unreadBadge + 1,
          latestPreview: preview,
        }
      : w,
  );
}

export function minimizePopupWindow(
  windows: PopupChatSession[],
  conversationId: string,
): PopupChatSession[] {
  return windows.map((w) =>
    w.conversationId === conversationId
      ? { ...w, minimized: true, highlightUntil: undefined }
      : w,
  );
}

export function restorePopupWindow(
  windows: PopupChatSession[],
  conversationId: string,
  maxExpanded: number,
  now: number = Date.now(),
): PopupChatSession[] {
  const next = windows.map((w) =>
    w.conversationId === conversationId
      ? {
          ...w,
          minimized: false,
          unreadBadge: 0,
          latestPreview: null,
          lastActiveAt: now,
        }
      : w,
  );
  return enforceExpandedLimit(next, maxExpanded, conversationId);
}

export function closePopupWindow(
  windows: PopupChatSession[],
  conversationId: string,
): PopupChatSession[] {
  return windows.filter((w) => w.conversationId !== conversationId);
}

export function clearPopupUnread(
  windows: PopupChatSession[],
  conversationId: string,
): PopupChatSession[] {
  return windows.map((w) =>
    w.conversationId === conversationId
      ? { ...w, unreadBadge: 0, latestPreview: null }
      : w,
  );
}

export function dismissPopupPreview(
  windows: PopupChatSession[],
  conversationId: string,
): PopupChatSession[] {
  return windows.map((w) =>
    w.conversationId === conversationId ? { ...w, latestPreview: null } : w,
  );
}
