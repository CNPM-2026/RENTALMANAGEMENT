"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ChevronLeft, Send, CheckCircle2 } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api";
import type { SupportTicket } from "@/types/models";

function getStatusLabel(status: SupportTicket["status"]) {
  if (status === "RESOLVED" || status === "CLOSED") return "Đã giải quyết";
  if (status === "IN_PROGRESS") return "Đang xử lý";
  return "Đang chờ";
}

function AdminSupportTicketDetailContent() {
  const { id } = useParams<{ id: string }>();
  const [ticket, setTicket] = React.useState<SupportTicket | null>(null);
  const [reply, setReply] = React.useState("");
  const [isLoading, setIsLoading] = React.useState(true);
  const [isSaving, setIsSaving] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;
    apiClient.support
      .getById(id)
      .then((loaded) => {
        if (!active) return;
        setTicket(loaded);
        setReply(loaded.adminReply ?? "");
      })
      .catch((error: unknown) => {
        if (!active) return;
        setErrorMessage(error instanceof Error ? error.message : "Không tải được yêu cầu hỗ trợ.");
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  async function saveReply(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ticket || !reply.trim()) return;

    setIsSaving(true);
    setErrorMessage(null);
    try {
      const updated = await apiClient.support.update(ticket.id, { adminReply: reply.trim() });
      setTicket(updated);
      setReply(updated.adminReply ?? "");
    } catch (error: unknown) {
      setErrorMessage(error instanceof Error ? error.message : "Không thể gửi phản hồi.");
    } finally {
      setIsSaving(false);
    }
  }

  async function resolveTicket() {
    if (!ticket) return;

    setIsSaving(true);
    setErrorMessage(null);
    try {
      const updated = await apiClient.support.update(ticket.id, { status: "RESOLVED" });
      setTicket(updated);
    } catch (error: unknown) {
      setErrorMessage(error instanceof Error ? error.message : "Không thể cập nhật trạng thái yêu cầu.");
    } finally {
      setIsSaving(false);
    }
  }

  const senderName = ticket?.user?.fullName || ticket?.guestName || "Người dùng";
  const isResolved = ticket ? ["RESOLVED", "CLOSED"].includes(ticket.status) : false;

  return (
    <div className="mx-auto max-w-[1100px] space-y-6">
      <Link
        href="/admin/support"
        className="inline-flex items-center gap-1 text-[13px] text-[#74817b] transition-colors hover:text-[#15594f]"
      >
        <ChevronLeft className="size-4" />
        Quay lại danh sách yêu cầu
      </Link>

      {errorMessage && (
        <p role="alert" className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {errorMessage}
        </p>
      )}

      {isLoading ? (
        <p className="text-sm text-[#74817b]">Đang tải chi tiết yêu cầu...</p>
      ) : ticket ? (
        <>
          <section className="rounded-[12px] border border-[#e2e7e1] bg-white p-6 shadow-xs">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="font-mono text-[12px] font-semibold text-[#15594f]">#{ticket.id}</p>
                <h1 className="mt-1 text-[24px] font-semibold text-[#203c37]">{ticket.subject}</h1>
                <p className="mt-2 text-[13px] text-[#74817b]">
                  {ticket.category} · Tạo lúc {new Date(ticket.createdAt).toLocaleString("vi-VN")}
                </p>
              </div>
              <span
                className={`inline-flex w-fit rounded-full px-3 py-1 text-[12px] font-semibold ${
                  isResolved ? "bg-[#eaf2ed] text-[#15594f]" : "bg-[#fbf1dc] text-[#9a6a12]"
                }`}
              >
                {getStatusLabel(ticket.status)}
              </span>
            </div>
          </section>

          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
            <section className="space-y-5 lg:col-span-8">
              <article className="space-y-4 rounded-[12px] border border-[#e2e7e1] bg-white p-5 shadow-xs">
                <div className="flex items-center gap-3 border-b border-[#eef3ef] pb-3">
                  <Avatar
                    src={ticket.user?.avatarUrl}
                    alt={senderName}
                    className="size-10 rounded-full object-cover"
                  />
                  <div>
                    <p className="text-[14px] font-semibold text-[#203c37]">{senderName}</p>
                    <p className="text-[12px] text-[#74817b]">
                      {ticket.user?.email || ticket.guestEmail || "Không có email liên hệ"}
                    </p>
                  </div>
                </div>
                <p className="whitespace-pre-wrap text-[14px] leading-relaxed text-[#203c37]">
                  {ticket.description}
                </p>
              </article>

              {ticket.adminReply && (
                <article className="space-y-2 rounded-[12px] border border-[#15594f]/25 bg-[#eaf2ed]/50 p-5">
                  <p className="text-[13px] font-semibold text-[#15594f]">Phản hồi của bộ phận hỗ trợ</p>
                  <p className="whitespace-pre-wrap text-[14px] leading-relaxed text-[#203c37]">
                    {ticket.adminReply}
                  </p>
                  <p className="text-[11px] text-[#74817b]">
                    Cập nhật lúc {new Date(ticket.updatedAt).toLocaleString("vi-VN")}
                  </p>
                </article>
              )}

              {!isResolved && (
                <form onSubmit={saveReply} className="space-y-3 rounded-[12px] border border-[#e2e7e1] bg-white p-5 shadow-xs">
                  <label htmlFor="support-reply" className="text-[15px] font-semibold text-[#203c37]">
                    Phản hồi yêu cầu
                  </label>
                  <textarea
                    id="support-reply"
                    rows={5}
                    value={reply}
                    onChange={(event) => setReply(event.target.value)}
                    placeholder="Nhập nội dung phản hồi..."
                    className="w-full resize-y rounded-[8px] border border-[#e2e7e1] p-3 text-[14px] text-[#203c37] outline-none focus:border-[#15594f]"
                    required
                  />
                  <div className="flex flex-wrap justify-end gap-2">
                    <Button type="submit" variant="primary" size="sm" loading={isSaving} leftIcon={<Send className="size-4" />}>
                      Gửi phản hồi
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isSaving}
                      onClick={resolveTicket}
                      leftIcon={<CheckCircle2 className="size-4" />}
                    >
                      Đánh dấu đã xử lý
                    </Button>
                  </div>
                </form>
              )}
            </section>

            <aside className="space-y-3 rounded-[12px] border border-[#e2e7e1] bg-white p-5 shadow-xs lg:col-span-4">
              <h2 className="text-[15px] font-semibold text-[#203c37]">Thông tin yêu cầu</h2>
              <dl className="space-y-3 text-[13px]">
                <div>
                  <dt className="text-[#74817b]">Mã phiếu</dt>
                  <dd className="mt-0.5 break-all font-medium text-[#203c37]">#{ticket.id}</dd>
                </div>
                <div>
                  <dt className="text-[#74817b]">Trạng thái</dt>
                  <dd className="mt-0.5 font-medium text-[#203c37]">{getStatusLabel(ticket.status)}</dd>
                </div>
                <div>
                  <dt className="text-[#74817b]">Ưu tiên</dt>
                  <dd className="mt-0.5 font-medium text-[#203c37]">{ticket.priority}</dd>
                </div>
                <div>
                  <dt className="text-[#74817b]">Số điện thoại</dt>
                  <dd className="mt-0.5 font-medium text-[#203c37]">
                    {ticket.user?.phone || ticket.guestPhone || "Chưa cung cấp"}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#74817b]">Phòng liên quan</dt>
                  <dd className="mt-0.5 font-medium text-[#203c37]">
                    {ticket.room?.roomNumber || "Không gắn phòng"}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#74817b]">Cập nhật gần nhất</dt>
                  <dd className="mt-0.5 font-medium text-[#203c37]">
                    {new Date(ticket.updatedAt).toLocaleString("vi-VN")}
                  </dd>
                </div>
              </dl>
            </aside>
          </div>
        </>
      ) : !errorMessage ? (
        <p className="text-sm text-[#74817b]">Không tìm thấy yêu cầu hỗ trợ.</p>
      ) : null}
    </div>
  );
}

export default function AdminSupportTicketDetailPage() {
  return (
    <React.Suspense
      fallback={<div className="py-12 text-center text-sm text-[#74817b]">Đang tải chi tiết yêu cầu...</div>}
    >
      <AdminSupportTicketDetailContent />
    </React.Suspense>
  );
}
