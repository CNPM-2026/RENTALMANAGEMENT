"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { apiClient } from "@/lib/api";
import { AUTH_CHANGE_EVENT, getAuthToken, getCurrentUser } from "@/lib/auth";
import {
  buildProvisionalConversation,
  clearPopupUnread,
  closePopupWindow,
  dismissPopupPreview,
  enforceExpandedLimit,
  getMaxExpandedPopups,
  handleIncomingMessagePopup,
  isMessagesRoute,
  minimizePopupWindow,
  PopupChatSession,
  resolveConversationTargetUser,
  restorePopupWindow,
  upsertExpandedPopup,
} from "@/lib/chat-popup";
import { playIncomingMessageSound } from "@/lib/chat-sound";
import { refreshChatSocketAuth } from "@/lib/socket";
import { Conversation, Message, Notification, User } from "@/types/models";

interface ChatContextType {
  conversations: Conversation[];
  unreadCount: number;
  popupWindows: PopupChatSession[];
  maxExpandedPopups: number;
  currentPathname: string | null;
  activeConversation: Conversation | null;
  activeTargetUser: Partial<User> | null;
  isMinimized: boolean;
  openChat: (
    conversationIdOrTarget: string | Conversation,
    targetUser?: Partial<User>,
  ) => Promise<void>;
  closeChat: (conversationId?: string) => void;
  minimizeChat: (conversationId?: string) => void;
  restoreChat: (conversationId?: string) => void;
  focusChat: (conversationId: string) => void;
  dismissPreview: (conversationId: string) => void;
  notifyMessageSent: (message: Message) => void;
  refreshConversations: () => Promise<void>;
  markConversationAsRead: (conversationId: string) => Promise<void>;
}

const ChatContext = React.createContext<ChatContextType | undefined>(undefined);

function PathnameWatcher({
  onChange,
}: {
  onChange: (pathname: string | null) => void;
}) {
  const pathname = usePathname();
  React.useEffect(() => {
    onChange(pathname);
  }, [onChange, pathname]);
  return null;
}

export function ChatProvider({ children }: { children: React.ReactNode }) {
  const [currentPathname, setCurrentPathname] = React.useState<string | null>(
    null,
  );
  const [conversations, setConversations] = React.useState<Conversation[]>([]);
  const [popupWindows, setPopupWindows] = React.useState<PopupChatSession[]>(
    [],
  );
  const [maxExpandedPopups, setMaxExpandedPopups] = React.useState<number>(2);
  /**
   * `null` = chưa có phiên. Đây là "chìa khoá" cho cả việc tải hội thoại và mở
   * socket: ChatProvider nằm ở root layout nên được mount khi người dùng còn ở
   * /login, lúc đó chưa có token. Chỉ tải một lần lúc mount sẽ khiến chat rỗng
   * cho tới khi F5. `authUserId` được đồng bộ lại mỗi khi phiên thay đổi.
   */
  const [authUserId, setAuthUserId] = React.useState<string | null>(null);
  const authUserIdRef = React.useRef<string | null>(null);
  const conversationsRef = React.useRef<Conversation[]>([]);
  const popupWindowsRef = React.useRef<PopupChatSession[]>([]);
  const maxExpandedRef = React.useRef<number>(2);
  const pathnameRef = React.useRef<string | null>(currentPathname);
  const handledAutoPopupRef = React.useRef<Map<string, number>>(new Map());

  React.useEffect(() => {
    conversationsRef.current = conversations;
  }, [conversations]);

  React.useEffect(() => {
    popupWindowsRef.current = popupWindows;
  }, [popupWindows]);

  React.useEffect(() => {
    pathnameRef.current = currentPathname;
  }, [currentPathname]);

  // Đồng bộ số lượng popup mở rộng tối đa theo kích thước màn hình (PC hiển thị 2-3 cửa sổ song song)
  React.useEffect(() => {
    const syncViewportLimit = () => {
      const nextLimit = getMaxExpandedPopups(window.innerWidth);
      maxExpandedRef.current = nextLimit;
      setMaxExpandedPopups(nextLimit);
      setPopupWindows((prev) => enforceExpandedLimit(prev, nextLimit));
    };
    syncViewportLimit();
    window.addEventListener("resize", syncViewportLimit);
    return () => window.removeEventListener("resize", syncViewportLimit);
  }, []);

  React.useEffect(() => {
    const syncAuth = () => {
      const user = getAuthToken() ? getCurrentUser() : null;
      const nextId = user?.id ?? null;
      if (authUserIdRef.current === nextId) return;

      // Đổi tài khoản/đăng xuất: bỏ dữ liệu của người cũ NGAY, không chờ API.
      authUserIdRef.current = nextId;
      setAuthUserId(nextId);
      setConversations([]);
      setPopupWindows([]);
      handledAutoPopupRef.current.clear();

      // Socket singleton giữ token của lần handshake đầu tiên. Ngắt để effect
      // realtime bên dưới kết nối lại bằng token mới (hoặc dừng hẳn khi logout).
      refreshChatSocketAuth().disconnect();
      if (nextId) refreshChatSocketAuth();
    };

    syncAuth();
    window.addEventListener(AUTH_CHANGE_EVENT, syncAuth);
    window.addEventListener("storage", syncAuth);
    window.addEventListener("focus", syncAuth);
    return () => {
      window.removeEventListener(AUTH_CHANGE_EVENT, syncAuth);
      window.removeEventListener("storage", syncAuth);
      window.removeEventListener("focus", syncAuth);
    };
  }, []);

  // Tải hội thoại mỗi khi danh tính đã xác thực thay đổi (đăng nhập / đổi tài khoản).
  React.useEffect(() => {
    if (!authUserId) return;
    let cancelled = false;

    const load = async () => {
      try {
        const items = await apiClient.chats.getMyConversations();
        if (cancelled) return;
        setConversations(items ?? []);
      } catch {
        // 401/offline: giữ danh sách hiện tại, socket reconnect sẽ tải lại.
      }
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, [authUserId]);

  const refreshConversations = React.useCallback(async () => {
    const user = getCurrentUser();
    if (!user) return;
    try {
      const items = await apiClient.chats.getMyConversations();
      const safeItems = items ?? [];
      setConversations(safeItems);
      // Đồng bộ metadata hội thoại mới cho các popup tạm thời vừa tự bật
      setPopupWindows((prev) =>
        prev.map((win) => {
          const fresh = safeItems.find((c) => c.id === win.conversationId);
          if (!fresh) return win;
          return {
            ...win,
            conversation: fresh,
            targetUser:
              resolveConversationTargetUser(fresh, user.id, win.targetUser) ??
              win.targetUser,
          };
        }),
      );
    } catch {
      // Ignore initial unauthenticated load
    }
  }, []);

  const markConversationAsRead = React.useCallback(
    async (conversationId: string) => {
      try {
        await apiClient.chats.markAsRead(conversationId);
        setConversations((prev) =>
          prev.map((c) =>
            c.id === conversationId ? { ...c, unreadCount: 0 } : c,
          ),
        );
        setPopupWindows((prev) => clearPopupUnread(prev, conversationId));
      } catch {
        // Ignore
      }
    },
    [],
  );

  // Real-time socket events: nhận tin nhắn + nhận thông báo tin nhắn -> tự bật popup ngay như Facebook Web PC
  React.useEffect(() => {
    if (!authUserId) return;
    const user = getCurrentUser();
    if (!user) return;

    const socket = refreshChatSocketAuth();
    socket.connect();

    const handleNewMessage = (message: Message) => {
      const isFromOther = message.senderId !== user.id;
      const onMessagesPage = isMessagesRoute(pathnameRef.current);
      const isTabHidden =
        typeof document !== "undefined" ? document.hidden : false;
      const existingWin = popupWindowsRef.current.find(
        (w) => w.conversationId === message.conversationId,
      );
      const isViewingInExpandedPopup =
        Boolean(existingWin && !existingWin.minimized) &&
        !isTabHidden &&
        !onMessagesPage;

      let matchedConv: Conversation | undefined;
      setConversations((prev) => {
        const existing = prev.find((c) => c.id === message.conversationId);
        if (existing) {
          const updatedConv: Conversation = {
            ...existing,
            updatedAt: message.createdAt,
            messages: [message],
            lastMessage: message,
            unreadCount:
              isFromOther && !isViewingInExpandedPopup && !onMessagesPage
                ? (existing.unreadCount ?? 0) + 1
                : existing.unreadCount ?? 0,
          };
          matchedConv = updatedConv;
          return [
            updatedConv,
            ...prev.filter((c) => c.id !== message.conversationId),
          ];
        }

        const provisional = buildProvisionalConversation(message, user.id);
        matchedConv = provisional;
        void refreshConversations();
        return [provisional, ...prev];
      });

      if (isFromOther && !onMessagesPage) {
        handledAutoPopupRef.current.set(message.conversationId, Date.now());
        const convForPopup =
          matchedConv ??
          conversationsRef.current.find(
            (c) => c.id === message.conversationId,
          ) ??
          buildProvisionalConversation(message, user.id);

        setPopupWindows((prev) =>
          handleIncomingMessagePopup(
            prev,
            convForPopup,
            message,
            user.id,
            maxExpandedRef.current,
            { isTabHidden },
          ),
        );
        playIncomingMessageSound();
      }
    };

    const handleNewNotification = async (notification: Notification) => {
      if (notification.type !== "MESSAGE" || !notification.referenceId) return;
      if (isMessagesRoute(pathnameRef.current)) return;

      const conversationId = notification.referenceId;
      const lastHandledAt = handledAutoPopupRef.current.get(conversationId) ?? 0;
      // Nếu `receive_message` vừa tự bật popup cho cùng hội thoại trong 4 giây qua thì không lặp lại
      if (Date.now() - lastHandledAt < 4000) return;

      handledAutoPopupRef.current.set(conversationId, Date.now());

      let conv = conversationsRef.current.find((c) => c.id === conversationId);
      if (!conv) {
        try {
          const list = await apiClient.chats.getMyConversations();
          setConversations(list ?? []);
          conv = (list ?? []).find((c) => c.id === conversationId);
        } catch {
          // Ignore
        }
      }
      if (!conv) return;

      const targetUser = resolveConversationTargetUser(conv, user.id);
      const lastMessage = conv.lastMessage ?? conv.messages?.[0];
      const fallbackMessage: Message = lastMessage ?? {
        id: notification.id,
        conversationId,
        senderId: targetUser?.id ?? "other",
        messageType: "TEXT",
        content: notification.content || "Bạn có tin nhắn mới.",
        isRead: false,
        createdAt: notification.createdAt,
        sender: targetUser ?? undefined,
      };

      const isTabHidden =
        typeof document !== "undefined" ? document.hidden : false;
      setPopupWindows((prev) =>
        handleIncomingMessagePopup(
          prev,
          conv,
          fallbackMessage,
          user.id,
          maxExpandedRef.current,
          { isTabHidden },
        ),
      );
      playIncomingMessageSound();
    };

    const handleConversationRead = (payload: {
      conversationId: string;
      unreadCount?: number;
    }) => {
      if (!payload?.conversationId) return;
      const nextUnread = payload.unreadCount ?? 0;
      setConversations((prev) =>
        prev.map((c) =>
          c.id === payload.conversationId
            ? { ...c, unreadCount: nextUnread }
            : c,
        ),
      );
      if (nextUnread === 0) {
        setPopupWindows((prev) =>
          clearPopupUnread(prev, payload.conversationId),
        );
      }
    };

    socket.on("receive_message", handleNewMessage);
    socket.on("new_notification", handleNewNotification);
    socket.on("conversation_read", handleConversationRead);

    return () => {
      socket.off("receive_message", handleNewMessage);
      socket.off("new_notification", handleNewNotification);
      socket.off("conversation_read", handleConversationRead);
      // Giữ socket khi chuyển trang; chỉ ngắt khi mất phiên.
      if (!getAuthToken()) socket.disconnect();
    };
  }, [authUserId, refreshConversations]);

  // Calculate total unread messages count
  const unreadCount = React.useMemo(() => {
    return conversations.reduce(
      (total, conv) => total + (conv.unreadCount ?? 0),
      0,
    );
  }, [conversations]);

  const openChat = React.useCallback(
    async (
      conversationOrId: string | Conversation,
      fallbackTargetUser?: Partial<User>,
    ) => {
      const user = getCurrentUser();
      let conv: Conversation | undefined;

      if (typeof conversationOrId === "object") {
        conv = conversationOrId;
      } else {
        conv = conversationsRef.current.find((c) => c.id === conversationOrId);
        if (!conv) {
          try {
            const list = await apiClient.chats.getMyConversations();
            setConversations(list);
            conv = list.find((c) => c.id === conversationOrId);
          } catch {}
        }
      }

      if (conv) {
        const target = resolveConversationTargetUser(
          conv,
          user?.id,
          fallbackTargetUser,
        );
        setPopupWindows((prev) =>
          upsertExpandedPopup(prev, conv, target, maxExpandedRef.current, {
            clearUnread: true,
          }),
        );
        void markConversationAsRead(conv.id);
      } else if (
        typeof conversationOrId === "string" &&
        fallbackTargetUser?.id
      ) {
        try {
          const created = await apiClient.chats.getOrCreateConversationWithUser(
            fallbackTargetUser.id,
          );
          setPopupWindows((prev) =>
            upsertExpandedPopup(
              prev,
              created,
              fallbackTargetUser,
              maxExpandedRef.current,
              { clearUnread: true },
            ),
          );
          void refreshConversations();
        } catch {}
      }
    },
    [markConversationAsRead, refreshConversations],
  );

  const primaryPopup = React.useMemo(() => {
    if (popupWindows.length === 0) return null;
    const expanded = popupWindows.filter((w) => !w.minimized);
    const pool = expanded.length > 0 ? expanded : popupWindows;
    return [...pool].sort((a, b) => b.lastActiveAt - a.lastActiveAt)[0] ?? null;
  }, [popupWindows]);

  const closeChat = React.useCallback(
    (conversationId?: string) => {
      const targetId = conversationId ?? primaryPopup?.conversationId;
      if (!targetId) {
        setPopupWindows([]);
        return;
      }
      setPopupWindows((prev) => closePopupWindow(prev, targetId));
    },
    [primaryPopup],
  );

  const minimizeChat = React.useCallback(
    (conversationId?: string) => {
      const targetId = conversationId ?? primaryPopup?.conversationId;
      if (!targetId) return;
      setPopupWindows((prev) => minimizePopupWindow(prev, targetId));
    },
    [primaryPopup],
  );

  const restoreChat = React.useCallback(
    (conversationId?: string) => {
      const targetId = conversationId ?? primaryPopup?.conversationId;
      if (!targetId) return;
      setPopupWindows((prev) =>
        restorePopupWindow(prev, targetId, maxExpandedRef.current),
      );
      void markConversationAsRead(targetId);
    },
    [markConversationAsRead, primaryPopup],
  );

  const focusChat = React.useCallback(
    (conversationId: string) => {
      setPopupWindows((prev) =>
        prev.map((w) =>
          w.conversationId === conversationId
            ? {
                ...w,
                unreadBadge: 0,
                latestPreview: null,
                lastActiveAt: Date.now(),
                highlightUntil: undefined,
              }
            : w,
        ),
      );
      void markConversationAsRead(conversationId);
    },
    [markConversationAsRead],
  );

  const dismissPreview = React.useCallback((conversationId: string) => {
    setPopupWindows((prev) => dismissPopupPreview(prev, conversationId));
  }, []);

  const notifyMessageSent = React.useCallback((message: Message) => {
    setConversations((prev) => {
      const existing = prev.find((c) => c.id === message.conversationId);
      if (!existing) return prev;
      const updatedConv: Conversation = {
        ...existing,
        updatedAt: message.createdAt,
        messages: [message],
        lastMessage: message,
      };
      return [
        updatedConv,
        ...prev.filter((c) => c.id !== message.conversationId),
      ];
    });
  }, []);

  const activeConversation = primaryPopup?.conversation ?? null;
  const activeTargetUser = primaryPopup?.targetUser ?? null;
  const isMinimized = primaryPopup ? primaryPopup.minimized : false;

  return (
    <ChatContext.Provider
      value={{
        conversations,
        unreadCount,
        popupWindows,
        maxExpandedPopups,
        currentPathname,
        activeConversation,
        activeTargetUser,
        isMinimized,
        openChat,
        closeChat,
        minimizeChat,
        restoreChat,
        focusChat,
        dismissPreview,
        notifyMessageSent,
        refreshConversations,
        markConversationAsRead,
      }}
    >
      <React.Suspense fallback={null}>
        <PathnameWatcher onChange={setCurrentPathname} />
      </React.Suspense>
      {children}
    </ChatContext.Provider>
  );
}

export function useChat() {
  const context = React.useContext(ChatContext);
  if (!context) {
    throw new Error("useChat must be used within a ChatProvider");
  }
  return context;
}

export function useOptionalChat() {
  return React.useContext(ChatContext) ?? null;
}
