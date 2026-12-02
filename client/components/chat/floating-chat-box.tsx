"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  FileText,
  Maximize2,
  MessageCircle,
  Minus,
  Send,
  X,
} from "lucide-react";
import { useChat } from "@/context/chat-context";
import { apiClient } from "@/lib/api";
import { getCurrentUser } from "@/lib/auth";
import { filterChatMessage } from "@/lib/chat-filter";
import { isMessagesRoute, PopupChatSession } from "@/lib/chat-popup";
import { refreshChatSocketAuth } from "@/lib/socket";
import { Message, Role } from "@/types/models";
import { Avatar } from "@/components/ui/avatar";

function fullInboxPathForRole(
  role: Role | undefined,
  conversationId: string,
): string {
  const encoded = encodeURIComponent(conversationId);
  switch (role) {
    case "ADMIN":
      return `/admin/messages?conversation=${encoded}`;
    case "STAFF":
      return `/staff/messages?conversation=${encoded}`;
    case "LANDLORD":
      return `/landlord/messages?conversation=${encoded}`;
    default:
      return `/tenant/messages?conversation=${encoded}`;
  }
}

function mergeMessages(existing: Message[], incoming: Message[]): Message[] {
  const result = [...existing];
  for (const msg of incoming) {
    const alreadyExists = result.some(
      (m) =>
        m.id === msg.id ||
        (!!msg.clientMessageId && m.clientMessageId === msg.clientMessageId),
    );
    if (!alreadyExists) {
      result.push(msg);
    }
  }
  return result.sort(
    (a, b) =>
      new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );
}

interface ChatPopupWindowProps {
  session: PopupChatSession;
  hasMinimizedHeads: boolean;
}

function ChatPopupWindow({
  session,
  hasMinimizedHeads,
}: ChatPopupWindowProps) {
  const router = useRouter();
  const {
    closeChat,
    minimizeChat,
    focusChat,
    notifyMessageSent,
    markConversationAsRead,
  } = useChat();

  const { conversationId, conversation, targetUser, highlightUntil } = session;
  const currentUser = getCurrentUser();
  const currentUserId = currentUser?.id;

  const [messages, setMessages] = React.useState<Message[]>(() =>
    conversation.messages ? [...conversation.messages] : [],
  );
  const [loaded, setLoaded] = React.useState(false);
  const [input, setInput] = React.useState("");
  const [sending, setSending] = React.useState(false);
  const [warningNotice, setWarningNotice] = React.useState<string | null>(null);
  const [isOtherTyping, setIsOtherTyping] = React.useState(false);
  const [clearedHighlightAt, setClearedHighlightAt] = React.useState<
    number | undefined
  >(undefined);

  const messagesEndRef = React.useRef<HTMLDivElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const loadedRef = React.useRef(false);
  const typingIdleTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const remoteTypingTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const isTypingSentRef = React.useRef(false);

  const targetName = targetUser?.fullName ?? "Hội thoại";
  const targetAvatar = targetUser?.avatarUrl;
  const targetUserId = targetUser?.id;

  const scrollToBottom = React.useCallback(
    (behavior: ScrollBehavior = "smooth") => {
      messagesEndRef.current?.scrollIntoView({ behavior });
    },
    [],
  );

  const highlighted = Boolean(
    highlightUntil && clearedHighlightAt !== highlightUntil,
  );

  // Hiệu ứng nổi bật ngắn khi cửa sổ vừa tự bật do nhận tin nhắn mới
  React.useEffect(() => {
    if (!highlightUntil) return;
    const remaining = Math.max(0, highlightUntil - Date.now());
    const timer = setTimeout(
      () => setClearedHighlightAt(highlightUntil),
      remaining,
    );
    return () => clearTimeout(timer);
  }, [highlightUntil]);

  // Tải lịch sử tin nhắn & lắng nghe realtime trong popup
  React.useEffect(() => {
    let isMounted = true;
    loadedRef.current = false;

    const loadHistory = () => {
      if (typeof document !== "undefined" && document.hidden) return;
      if (loadedRef.current) return;
      loadedRef.current = true;
      apiClient.chats
        .getMessages(conversationId)
        .then((items) => {
          if (!isMounted) return;
          setMessages((prev) => mergeMessages([...items].reverse(), prev));
          setLoaded(true);
          setTimeout(() => scrollToBottom("auto"), 40);
        })
        .catch(() => {
          if (isMounted) setLoaded(true);
        });
    };

    loadHistory();

    const onVisibilityChange = () => {
      if (!document.hidden && !loadedRef.current) {
        loadHistory();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    const socket = refreshChatSocketAuth();
    socket.connect();
    socket.emit("join_conversation", conversationId);

    const handleMessage = (msg: Message) => {
      if (msg.conversationId !== conversationId) return;
      setMessages((prev) => mergeMessages(prev, [msg]));
      if (msg.senderId !== currentUserId) {
        setIsOtherTyping(false);
      }
      setTimeout(() => scrollToBottom("smooth"), 40);
      if (
        msg.senderId !== currentUserId &&
        typeof document !== "undefined" &&
        !document.hidden
      ) {
        void markConversationAsRead(conversationId);
      }
    };

    const handleTyping = (data: {
      conversationId?: string;
      userId: string;
      isTyping: boolean;
    }) => {
      if (data.userId === currentUserId) return;
      if (data.conversationId && data.conversationId !== conversationId) return;
      if (!data.conversationId && targetUserId && data.userId !== targetUserId) {
        return;
      }

      setIsOtherTyping(data.isTyping);
      if (remoteTypingTimerRef.current) {
        clearTimeout(remoteTypingTimerRef.current);
        remoteTypingTimerRef.current = null;
      }
      if (data.isTyping) {
        remoteTypingTimerRef.current = setTimeout(() => {
          setIsOtherTyping(false);
        }, 4000);
      }
    };

    socket.on("receive_message", handleMessage);
    socket.on("user_typing", handleTyping);

    return () => {
      isMounted = false;
      document.removeEventListener("visibilitychange", onVisibilityChange);
      socket.off("receive_message", handleMessage);
      socket.off("user_typing", handleTyping);
      if (isTypingSentRef.current) {
        socket.emit("typing", { conversationId, isTyping: false });
        isTypingSentRef.current = false;
      }
      if (typingIdleTimerRef.current) clearTimeout(typingIdleTimerRef.current);
      if (remoteTypingTimerRef.current) clearTimeout(remoteTypingTimerRef.current);
      socket.emit("leave_conversation", conversationId);
    };
  }, [
    conversationId,
    currentUserId,
    markConversationAsRead,
    scrollToBottom,
    targetUserId,
  ]);

  const emitTypingStatus = React.useCallback(
    (isTyping: boolean) => {
      const socket = refreshChatSocketAuth();
      if (!socket.connected) return;
      if (isTyping && !isTypingSentRef.current) {
        isTypingSentRef.current = true;
        socket.emit("typing", { conversationId, isTyping: true });
      } else if (!isTyping && isTypingSentRef.current) {
        isTypingSentRef.current = false;
        socket.emit("typing", { conversationId, isTyping: false });
      }
    },
    [conversationId],
  );

  const handleInputChange = (value: string) => {
    setInput(value);
    if (typingIdleTimerRef.current) {
      clearTimeout(typingIdleTimerRef.current);
      typingIdleTimerRef.current = null;
    }

    if (value.trim().length > 0) {
      emitTypingStatus(true);
      typingIdleTimerRef.current = setTimeout(() => {
        emitTypingStatus(false);
      }, 1800);
    } else {
      emitTypingStatus(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawContent = input.trim();
    if (!rawContent || sending) return;

    const { filteredText, hasBannedWords } = filterChatMessage(rawContent);
    if (hasBannedWords) {
      setWarningNotice(
        "Thông báo: Tin nhắn chứa từ cấm đã được chuyển thành ****.",
      );
      setTimeout(() => setWarningNotice(null), 6000);
    }

    emitTypingStatus(false);
    setSending(true);
    try {
      const saved = await apiClient.chats.sendMessage(conversationId, {
        content: filteredText,
        clientMessageId: `c_${crypto.randomUUID()}`,
      });
      setMessages((prev) => mergeMessages(prev, [saved]));
      notifyMessageSent(saved);
      setInput("");
      setTimeout(() => scrollToBottom("smooth"), 40);
    } catch (err: unknown) {
      const errObj = err as { message?: string; code?: string };
      if (
        errObj.code === "MESSAGE_BANNED_KEYWORD" ||
        errObj.message?.includes("từ khóa bị cấm")
      ) {
        setWarningNotice(
          "Thông báo: Tin nhắn chứa từ cấm đã được chuyển thành ****.",
        );
        setTimeout(() => setWarningNotice(null), 6000);
      }
    } finally {
      setSending(false);
    }
  };

  const fullInboxHref = fullInboxPathForRole(
    currentUser?.role,
    conversationId,
  );

  const widthClass = hasMinimizedHeads
    ? "w-full sm:w-[min(336px,calc(100vw-5.25rem))] sm:max-w-[336px]"
    : "w-full sm:w-[min(340px,calc(100vw-1.5rem))] sm:max-w-[340px]";

  return (
    <div
      onMouseDown={() => focusChat(conversationId)}
      className={`flex flex-col ${widthClass} h-[100dvh] max-h-[100dvh] sm:h-[440px] sm:max-h-[calc(100dvh-76px)] rounded-none sm:rounded-t-2xl border sm:border-b-0 bg-white overflow-hidden overscroll-contain animate-in slide-in-from-bottom-5 duration-200 transition-shadow ${
        highlighted
          ? "border-[#15594f] ring-2 ring-[#15594f]/25 shadow-[0_-10px_36px_rgba(21,89,79,0.28)]"
          : "border-[#d0dcd4] shadow-[0_-8px_30px_rgba(32,60,55,0.18)]"
      }`}
    >
      {/* Facebook-style Chat Header */}
      <header
        className={`flex items-center justify-between border-b px-3.5 py-2.5 shrink-0 transition-colors ${
          highlighted
            ? "border-[#cce0d5] bg-[#eaf2ed]"
            : "border-[#e8eee9] bg-white"
        }`}
      >
        <div
          onClick={() => minimizeChat(conversationId)}
          className="flex items-center gap-2.5 min-w-0 cursor-pointer hover:opacity-85"
        >
          <div className="relative shrink-0">
            <Avatar
              src={targetAvatar}
              alt={targetName}
              className="size-8.5 rounded-full object-cover border border-[#e2e7e1]"
            />
            <span className="absolute bottom-0 right-0 size-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h3 className="text-[13px] font-bold text-[#203c37] truncate leading-tight">
                {targetName}
              </h3>
              {highlighted && (
                <span className="shrink-0 rounded-full bg-[#15594f] px-1.5 py-0.5 text-[9px] font-bold text-white animate-pulse">
                  Mới
                </span>
              )}
            </div>
            <p className="text-[10px] text-emerald-600 font-medium leading-none mt-0.5">
              {isOtherTyping ? "Đang nhập..." : "Đang hoạt động"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 text-[#74817b] shrink-0">
          <button
            type="button"
            title="Thu nhỏ thành bong bóng"
            onClick={(e) => {
              e.stopPropagation();
              minimizeChat(conversationId);
            }}
            className="size-7 rounded-full flex items-center justify-center hover:bg-[#f2f5f3] hover:text-[#203c37] transition-colors cursor-pointer"
          >
            <Minus className="size-4" />
          </button>
          <button
            type="button"
            title="Mở toàn màn hình"
            onClick={(e) => {
              e.stopPropagation();
              closeChat(conversationId);
              router.push(fullInboxHref);
            }}
            className="size-7 rounded-full flex items-center justify-center hover:bg-[#f2f5f3] hover:text-[#203c37] transition-colors cursor-pointer"
          >
            <Maximize2 className="size-3.5" />
          </button>
          <button
            type="button"
            title="Đóng chat"
            onClick={(e) => {
              e.stopPropagation();
              closeChat(conversationId);
            }}
            className="size-7 rounded-full flex items-center justify-center hover:bg-[#f2f5f3] hover:text-[#a4422c] transition-colors cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </div>
      </header>

      {/* Message Stream Body */}
      <div
        onClick={() => inputRef.current?.focus()}
        className="flex-1 min-h-0 overflow-y-auto bg-[#f8faf9] p-3 space-y-2.5 text-xs"
      >
        {!loaded && messages.length === 0 ? (
          <div className="flex h-full items-center justify-center text-[#74817b] text-xs">
            Đang tải tin nhắn...
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center text-[#74817b] p-4">
            <MessageCircle className="size-8 text-[#b8c9bf] mb-2" />
            <p className="font-semibold text-[#203c37] text-xs">
              Bắt đầu cuộc trò chuyện
            </p>
            <p className="text-[11px] mt-0.5">
              Gửi lời chào tới {targetName} để trao đổi thông tin!
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isMine = msg.senderId === currentUserId;
            const isImageAttachment =
              msg.attachment?.mimeType?.startsWith("image/");

            return (
              <div
                key={msg.id}
                className={`flex ${
                  isMine ? "justify-end" : "justify-start"
                } items-end gap-1.5`}
              >
                {!isMine && (
                  <Avatar
                    src={targetAvatar}
                    alt={targetName}
                    className="size-5 rounded-full object-cover shrink-0 mb-0.5"
                  />
                )}
                <div
                  className={`max-w-[78%] rounded-2xl px-3 py-2 leading-relaxed shadow-2xs break-words ${
                    isMine
                      ? "rounded-br-xs bg-[#15594f] text-white"
                      : "rounded-bl-xs border border-[#e2e7e1] bg-white text-[#203c37]"
                  }`}
                >
                  {msg.attachment && (
                    <div className="mb-1.5">
                      {isImageAttachment ? (
                        <a
                          href={msg.attachment.url}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={msg.attachment.url}
                            alt={msg.attachment.name}
                            className="max-h-40 rounded-lg object-cover border border-black/10"
                          />
                        </a>
                      ) : (
                        <a
                          href={msg.attachment.url}
                          target="_blank"
                          rel="noreferrer"
                          className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] underline ${
                            isMine
                              ? "bg-white/15 text-white"
                              : "bg-[#f2f5f3] text-[#15594f]"
                          }`}
                        >
                          <FileText className="size-3.5 shrink-0" />
                          <span className="truncate max-w-[160px]">
                            {msg.attachment.name}
                          </span>
                        </a>
                      )}
                    </div>
                  )}
                  {msg.content ? (
                    <p className="whitespace-pre-wrap">{msg.content}</p>
                  ) : null}
                  <span
                    className={`block text-[9px] mt-0.5 text-right ${
                      isMine ? "text-white/70" : "text-[#74817b]"
                    }`}
                  >
                    {new Date(msg.createdAt).toLocaleTimeString("vi-VN", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
              </div>
            );
          })
        )}

        {isOtherTyping && (
          <div className="flex items-end gap-1.5 justify-start">
            <Avatar
              src={targetAvatar}
              alt={targetName}
              className="size-5 rounded-full object-cover shrink-0 mb-0.5"
            />
            <div className="rounded-2xl rounded-bl-xs border border-[#e2e7e1] bg-white px-3 py-2 shadow-2xs">
              <div className="flex items-center gap-1">
                <span className="size-1.5 rounded-full bg-[#74817b] animate-bounce [animation-delay:0ms]" />
                <span className="size-1.5 rounded-full bg-[#74817b] animate-bounce [animation-delay:150ms]" />
                <span className="size-1.5 rounded-full bg-[#74817b] animate-bounce [animation-delay:300ms]" />
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {warningNotice && (
        <div className="bg-amber-50 border-t border-amber-200 px-3 py-1.5 text-[11px] text-amber-800 font-medium flex items-center justify-between animate-in fade-in">
          <span>⚠️ {warningNotice}</span>
          <button
            type="button"
            onClick={() => setWarningNotice(null)}
            className="text-amber-600 hover:text-amber-900 ml-2"
          >
            ×
          </button>
        </div>
      )}

      {/* Facebook-style Input Footer — chỉ gửi văn bản */}
      <form
        onSubmit={handleSend}
        className="flex items-center gap-1.5 border-t border-[#e8eee9] bg-white p-2 pb-[env(safe-area-inset-bottom)] sm:pb-2"
      >
        <input
          ref={inputRef}
          type="text"
          value={input}
          onChange={(e) => handleInputChange(e.target.value)}
          placeholder="Nhập tin nhắn..."
          className="flex-1 rounded-full border border-[#dfe8e1] bg-[#f8faf9] px-3.5 py-2 text-xs text-[#203c37] outline-none placeholder:text-[#9aa8a0] focus:border-[#15594f] focus:bg-white transition-colors"
        />
        <button
          type="submit"
          disabled={!input.trim() || sending}
          className="size-8.5 rounded-full bg-[#15594f] text-white flex items-center justify-center hover:bg-[#124b42] disabled:opacity-40 disabled:cursor-not-allowed transition-colors shrink-0 cursor-pointer"
        >
          <Send className="size-3.5" />
        </button>
      </form>
    </div>
  );
}

interface MinimizedChatHeadProps {
  session: PopupChatSession;
}

function MinimizedChatHead({ session }: MinimizedChatHeadProps) {
  const { restoreChat, closeChat, dismissPreview } = useChat();
  const { conversationId, targetUser, unreadBadge, latestPreview } = session;
  const targetName = targetUser?.fullName ?? "Hội thoại";
  const targetAvatar = targetUser?.avatarUrl;

  // Tự ẩn bong bóng xem trước tin nhắn sau 6 giây (giữ lại badge số đỏ trên avatar)
  React.useEffect(() => {
    if (!latestPreview) return;
    const timer = setTimeout(() => {
      dismissPreview(conversationId);
    }, 6000);
    return () => clearTimeout(timer);
  }, [conversationId, dismissPreview, latestPreview]);

  return (
    <div className="relative group flex items-center justify-end">
      {/* Bong bóng xem trước tin nhắn mới cạnh Chat Head (giống Messenger trên PC) */}
      {latestPreview ? (
        <div
          onClick={() => restoreChat(conversationId)}
          className="absolute right-full mr-3 top-1/2 -translate-y-1/2 w-[230px] rounded-2xl border border-[#d0dcd4] bg-white px-3 py-2 shadow-[0_8px_24px_rgba(32,60,55,0.18)] cursor-pointer hover:bg-[#f7faf8] transition-all animate-in fade-in slide-in-from-right-2 duration-150"
        >
          <div className="flex items-start justify-between gap-1.5">
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold text-[#203c37] truncate">
                {latestPreview.senderName}
              </p>
              <p className="text-[11px] text-[#4b5a53] line-clamp-2 leading-snug mt-0.5">
                {latestPreview.content}
              </p>
            </div>
            <button
              type="button"
              title="Ẩn xem trước"
              onClick={(e) => {
                e.stopPropagation();
                dismissPreview(conversationId);
              }}
              className="size-4 rounded-full flex items-center justify-center text-[#9aa8a0] hover:text-[#203c37] hover:bg-gray-100 shrink-0"
            >
              <X className="size-3" />
            </button>
          </div>
          <span className="absolute -right-1.5 top-1/2 -translate-y-1/2 size-3 rotate-45 border-r border-t border-[#d0dcd4] bg-white" />
        </div>
      ) : (
        /* Tên người dùng khi hover vào chat head */
        <div className="pointer-events-none absolute right-full mr-3 top-1/2 -translate-y-1/2 whitespace-nowrap rounded-lg bg-[#203c37] px-2.5 py-1 text-[11px] font-medium text-white opacity-0 shadow-md transition-opacity group-hover:opacity-100">
          {targetName}
        </div>
      )}

      {/* Nút đóng nhanh ở góc trên trái khi hover */}
      <button
        type="button"
        title="Đóng bong bóng chat"
        onClick={(e) => {
          e.stopPropagation();
          closeChat(conversationId);
        }}
        className="absolute -top-1 -left-1 z-10 size-5 rounded-full border border-[#d0dcd4] bg-white text-[#74817b] shadow-xs flex items-center justify-center opacity-0 group-hover:opacity-100 hover:text-[#a4422c] hover:bg-[#f8faf9] transition-opacity cursor-pointer"
      >
        <X className="size-3" />
      </button>

      {/* Bong bóng avatar tròn giống Facebook Web PC */}
      <button
        type="button"
        onClick={() => restoreChat(conversationId)}
        title={`Mở lại trò chuyện với ${targetName}`}
        className="relative size-12 rounded-full border-2 border-white bg-white shadow-[0_6px_22px_rgba(32,60,55,0.22)] ring-1 ring-[#d0dcd4] hover:scale-105 transition-transform cursor-pointer focus:outline-none"
      >
        <Avatar
          src={targetAvatar}
          alt={targetName}
          className="size-full rounded-full object-cover"
        />
        <span className="absolute bottom-0 right-0 size-3 rounded-full bg-emerald-500 ring-2 ring-white" />
        {unreadBadge > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-red-600 text-[10px] font-bold text-white flex items-center justify-center ring-2 ring-white shadow-xs animate-in zoom-in-75">
            {unreadBadge > 9 ? "9+" : unreadBadge}
          </span>
        )}
      </button>
    </div>
  );
}

export function FloatingChatBox() {
  const { popupWindows, currentPathname } = useChat();

  // Trang tin nhắn toàn màn hình đã có khung chat đầy đủ -> ẩn popup nổi để không che màn hình
  if (isMessagesRoute(currentPathname) || popupWindows.length === 0) {
    return null;
  }

  const expandedWindows = popupWindows.filter((w) => !w.minimized);
  const minimizedWindows = popupWindows.filter((w) => w.minimized);

  return (
    <div className="fixed inset-x-0 bottom-0 z-50 flex w-full items-end justify-end pointer-events-none sm:inset-auto sm:bottom-0 sm:right-6 sm:w-auto sm:max-w-[calc(100vw-1rem)]">
      {expandedWindows.length > 0 && (
        <div className="flex w-full items-end gap-3 pointer-events-auto sm:w-auto">
          {expandedWindows.map((session) => (
            <ChatPopupWindow
              key={session.conversationId}
              session={session}
              hasMinimizedHeads={minimizedWindows.length > 0}
            />
          ))}
        </div>
      )}

      {minimizedWindows.length > 0 && (
        <div
          className={`flex flex-col-reverse items-end gap-2.5 pb-4 pointer-events-auto shrink-0 ${
            expandedWindows.length > 0 ? "hidden sm:flex" : ""
          }`}
        >
          {minimizedWindows.map((session) => (
            <MinimizedChatHead
              key={session.conversationId}
              session={session}
            />
          ))}
        </div>
      )}
    </div>
  );
}
