"use client";

import * as React from "react";
import Link from "next/link";
import { apiClient } from "@/lib/api";
import { SupportTicket } from "@/types/models";

export default function AdminSupportPage() {
  const [tickets, setTickets] = React.useState<SupportTicket[]>([]);
  const loadTickets = React.useCallback(() => {
    apiClient.support.getAll().then(setTickets).catch(() => setTickets([]));
  }, []);

  React.useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  React.useEffect(() => {
    const targetId = window.location.hash.replace(/^#/, "");
    if (!targetId) return;
    document
      .getElementById(targetId)
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [tickets]);

  const resolveTicket = async (id: string) => {
    await apiClient.support.update(id, { status: "RESOLVED" });
    loadTickets();
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[12px] text-[#74817b]">Kiểm duyệt & Tranh chấp</p>
        <h1 className="text-[26px] font-semibold text-[#203c37] mt-0.5">Quản lý Yêu cầu Hỗ trợ (Tickets)</h1>
        <p className="text-[14px] text-[#74817b] mt-0.5">Tiếp nhận và giải quyết yêu cầu kỹ thuật từ người dùng và chủ trọ.</p>
      </div>

      <div className="rounded-[12px] border border-[#e2e7e1] bg-white overflow-hidden shadow-xs">
        <table className="w-full text-left border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-[#e2e7e1] bg-[#f7f6f2] text-[#74817b] text-[12px] font-semibold">
              <th className="py-3 px-4">Người gửi</th>
              <th className="py-3 px-4">Tiêu đề yêu cầu</th>
              <th className="py-3 px-4">Thời gian</th>
              <th className="py-3 px-4">Trạng thái</th>
              <th className="py-3 px-4 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#eef3ef] text-[#203c37]">
            {tickets.map((t) => (
              <tr
                key={t.id}
                id={`ticket-${t.id}`}
                className="scroll-mt-24 transition-colors hover:bg-[#f7f6f2]/60 target:bg-[#eaf2ed] target:ring-2 target:ring-inset target:ring-[#15594f]"
              >
                <td className="py-3.5 px-4 font-semibold">{t.user?.fullName ?? t.guestName ?? "Người dùng"}</td>
                <td className="py-3.5 px-4">
                  <Link href={`/admin/support/${t.id}`} className="hover:text-[#15594f] hover:underline">
                    {t.subject}
                  </Link>
                </td>
                <td className="py-3.5 px-4 text-[#74817b]">{new Date(t.createdAt).toLocaleString("vi-VN")}</td>
                <td className="py-3.5 px-4">
                  <span
                    className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                      ["RESOLVED", "CLOSED"].includes(t.status) ? "bg-[#eaf2ed] text-[#15594f]" : "bg-[#fbf1dc] text-[#9a6a12]"
                    }`}
                  >
                    {["RESOLVED", "CLOSED"].includes(t.status) ? "Đã giải quyết" : "Đang chờ"}
                  </span>
                </td>
                <td className="py-3.5 px-4 text-right">
                  <div className="inline-flex items-center gap-3">
                    <Link
                      href={`/admin/support/${t.id}`}
                      className="text-[12px] text-[#15594f] font-semibold hover:underline"
                    >
                      Xem chi tiết
                    </Link>
                    {["RESOLVED", "CLOSED"].includes(t.status) ? (
                      <span className="text-[12px] text-[#74817b]">Đã xử lý</span>
                    ) : (
                      <button
                        onClick={() => resolveTicket(t.id)}
                        className="text-[12px] text-[#15594f] font-semibold hover:underline cursor-pointer"
                      >
                        Đánh dấu đã xử lý
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
