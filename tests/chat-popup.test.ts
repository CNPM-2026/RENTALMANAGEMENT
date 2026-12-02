import assert from "node:assert/strict";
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
} from "../client/lib/chat-popup";
import type { Conversation, Message } from "../client/types/models";

function makeConversation(id: string, otherId: string, otherName: string): Conversation {
  return {
    id,
    createdAt: "2026-12-02T05:00:00.000Z",
    updatedAt: "2026-12-02T05:00:00.000Z",
    members: [
      { conversationId: id, userId: "me", user: { id: "me", fullName: "Tôi" } },
      { conversationId: id, userId: otherId, user: { id: otherId, fullName: otherName } },
    ],
    messages: [],
    unreadCount: 0,
  };
}

function makeMessage(
  id: string,
  conversationId: string,
  senderId: string,
  senderName: string,
  content: string,
): Message {
  return {
    id,
    conversationId,
    senderId,
    messageType: "TEXT",
    content,
    isRead: false,
    createdAt: "2026-12-02T05:10:00.000Z",
    sender: { id: senderId, fullName: senderName, avatarUrl: null },
  };
}

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`  [PASS] ${name}`);
}

console.log("Running Facebook-style Popup Chat unit tests...");

test("getMaxExpandedPopups scales with viewport width (mobile=1, tablet=2, PC=3)", () => {
  assert.equal(getMaxExpandedPopups(375), 1);
  assert.equal(getMaxExpandedPopups(640), 2);
  assert.equal(getMaxExpandedPopups(1024), 2);
  assert.equal(getMaxExpandedPopups(1280), 3);
  assert.equal(getMaxExpandedPopups(1920), 3);
});

test("isMessagesRoute detects all portal full-screen message routes", () => {
  assert.equal(isMessagesRoute("/tenant/messages"), true);
  assert.equal(isMessagesRoute("/landlord/messages"), true);
  assert.equal(isMessagesRoute("/admin/messages"), true);
  assert.equal(isMessagesRoute("/staff/messages"), true);
  assert.equal(isMessagesRoute("/tenant/contracts"), false);
  assert.equal(isMessagesRoute("/"), false);
  assert.equal(isMessagesRoute(null), false);
});

test("handleIncomingMessagePopup immediately opens expanded popup when chat was closed", () => {
  const conv = makeConversation("c1", "u2", "Chủ trọ A");
  const msg = makeMessage("m1", "c1", "u2", "Chủ trọ A", "Phòng còn trống nhé!");

  const next = handleIncomingMessagePopup([], conv, msg, "me", 3, { now: 1000 });
  assert.equal(next.length, 1);
  assert.equal(next[0].conversationId, "c1");
  assert.equal(next[0].minimized, false);
  assert.equal(next[0].targetUser?.fullName, "Chủ trọ A");
  assert.equal(next[0].unreadBadge, 0);
  assert.equal(next[0].highlightUntil, 4200);
});

test("handleIncomingMessagePopup sets unreadBadge when tab is hidden", () => {
  const conv = makeConversation("c1", "u2", "Chủ trọ A");
  const msg = makeMessage("m1", "c1", "u2", "Chủ trọ A", "Xin chào");

  const next = handleIncomingMessagePopup([], conv, msg, "me", 3, {
    now: 2000,
    isTabHidden: true,
  });
  assert.equal(next[0].minimized, false);
  assert.equal(next[0].unreadBadge, 1);
});

test("handleIncomingMessagePopup updates unreadBadge and preview pill when chat head is minimized", () => {
  const conv = makeConversation("c1", "u2", "Chủ trọ A");
  let windows: PopupChatSession[] = upsertExpandedPopup([], conv, conv.members[1].user ?? null, 3, {
    now: 1000,
  });
  windows = minimizePopupWindow(windows, "c1");
  assert.equal(windows[0].minimized, true);

  const msg = makeMessage("m2", "c1", "u2", "Chủ trọ A", "Bạn qua xem phòng lúc 3h được không?");
  windows = handleIncomingMessagePopup(windows, conv, msg, "me", 3, { now: 3000 });

  assert.equal(windows[0].minimized, true);
  assert.equal(windows[0].unreadBadge, 1);
  assert.equal(windows[0].latestPreview?.senderName, "Chủ trọ A");
  assert.equal(windows[0].latestPreview?.content, "Bạn qua xem phòng lúc 3h được không?");

  // Dismiss preview keeps unread badge; restore clears both
  const dismissed = dismissPopupPreview(windows, "c1");
  assert.equal(dismissed[0].latestPreview, null);
  assert.equal(dismissed[0].unreadBadge, 1);

  const restored = restorePopupWindow(windows, "c1", 3, 4000);
  assert.equal(restored[0].minimized, false);
  assert.equal(restored[0].unreadBadge, 0);
  assert.equal(restored[0].latestPreview, null);
});

test("enforceExpandedLimit auto-minimizes oldest expanded window when PC max (3) is exceeded", () => {
  let windows: PopupChatSession[] = [];
  for (let i = 1; i <= 4; i += 1) {
    const conv = makeConversation(`c${i}`, `u${i}`, `User ${i}`);
    const msg = makeMessage(`m${i}`, `c${i}`, `u${i}`, `User ${i}`, `Tin ${i}`);
    windows = handleIncomingMessagePopup(windows, conv, msg, "me", 3, { now: i * 1000 });
  }

  assert.equal(windows.length, 4);
  const c1 = windows.find((w) => w.conversationId === "c1")!;
  const c2 = windows.find((w) => w.conversationId === "c2")!;
  const c3 = windows.find((w) => w.conversationId === "c3")!;
  const c4 = windows.find((w) => w.conversationId === "c4")!;

  assert.equal(c1.minimized, true);
  assert.equal(c2.minimized, false);
  assert.equal(c3.minimized, false);
  assert.equal(c4.minimized, false);

  // Restoring c1 on desktop minimizes c2 (now oldest expanded)
  const afterRestore = restorePopupWindow(windows, "c1", 3, 5000);
  assert.equal(afterRestore.find((w) => w.conversationId === "c1")?.minimized, false);
  assert.equal(afterRestore.find((w) => w.conversationId === "c2")?.minimized, true);
  assert.equal(enforceExpandedLimit(afterRestore, 1, "c1").filter((w) => !w.minimized).length, 1);
});

test("closePopupWindow and clearPopupUnread work cleanly", () => {
  const conv = makeConversation("c1", "u2", "Lan");
  let windows = upsertExpandedPopup([], conv, { id: "u2", fullName: "Lan" }, 3, { now: 100 });
  windows = minimizePopupWindow(windows, "c1");
  windows = handleIncomingMessagePopup(
    windows,
    conv,
    makeMessage("m1", "c1", "u2", "Lan", "Alo"),
    "me",
    3,
    { now: 200 },
  );
  assert.equal(windows[0].unreadBadge, 1);

  windows = clearPopupUnread(windows, "c1");
  assert.equal(windows[0].unreadBadge, 0);
  assert.equal(windows[0].latestPreview, null);

  windows = closePopupWindow(windows, "c1");
  assert.equal(windows.length, 0);
});

test("buildProvisionalConversation and resolveConversationTargetUser handle brand-new conversations", () => {
  const msg = makeMessage("m9", "c-new", "u9", "Khách Thuê B", "Em muốn hỏi phòng ạ");
  const conv = buildProvisionalConversation(msg, "me");
  const target = resolveConversationTargetUser(conv, "me");
  assert.equal(conv.id, "c-new");
  assert.equal(conv.unreadCount, 1);
  assert.equal(target?.id, "u9");
  assert.equal(target?.fullName, "Khách Thuê B");
});

console.log(`All ${passed} Facebook-style popup chat tests passed!`);
