"use client";

import * as React from "react";
import Link from "next/link";
import { formatCurrency } from "@/lib/utils";
import {
  CheckCircle2,
  MessageCircle,
  ShieldCheck,
  FileCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { apiClient } from "@/lib/api";
import { RentalRequest as ApiRentalRequest } from "@/types/models";
import { useRouter } from "next/navigation";
import { readFocusParam, scrollToFocus } from "@/lib/notification-focus";
import {
  filterRentalRequestCards,
  MappedRentalRequestCard,
  mapRentalRequestCards,
  RentalRequestTab,
} from "@/lib/rental-request-status";

export default function TenantRentalRequestsPage() {
  const [activeTab, setActiveTab] = React.useState<RentalRequestTab>("ALL");
  const [requests, setRequests] = React.useState<MappedRentalRequestCard[]>([]);
  const router = useRouter();
  const [focusId, setFocusId] = React.useState<string | null>(null);

  React.useEffect(() => {
    Promise.all([apiClient.rentalRequests.getMine("tenant"), apiClient.contracts.getMyContracts("tenant")]).then(([items, contracts]) => {
      setRequests(mapRentalRequestCards(items as ApiRentalRequest[], contracts));
    }).catch(() => setRequests([]));
  }, []);

  // Thông báo RENTAL_REQUEST của tenant mở `?request=<id>`.
  React.useEffect(() => {
    const id = readFocusParam("request");
    if (!id) return;
    const frame = window.requestAnimationFrame(() => {
      setFocusId(id);
      scrollToFocus(`request-${id}`);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [requests]);

  const handleHandoverConfirmation = async (requestId: string) => {
    const target = requests.find((item) => item.id === requestId);
    if (target?.isContractTerminated) return;
    try {
      await apiClient.rentalRequests.updateStatus(requestId, "SIGNED", "tenant");
      setRequests((current) => current.map((request) => request.id === requestId
        ? { ...request, status: "SIGNED", currentStep: 4 }
        : request));
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "Không thể xác nhận bàn giao.");
    }
  };

  const filteredRequests = filterRentalRequestCards(requests, activeTab);

  const stepsDef = [
    { stepNum: 1, label: "Gửi yêu cầu", desc: "Hồ sơ đã nộp" },
    { stepNum: 2, label: "Chủ trọ duyệt", desc: "Thẩm định hồ sơ" },
    { stepNum: 3, label: "Ký hợp đồng số", desc: "Ký kết & cọc" },
    { stepNum: 4, label: "Nhận bàn giao", desc: "Hoàn tất thủ tục" },
  ];

  return (
    <div className="space-y-6">
      {/* =======================================================================
          1. HEADER & BREADCRUMBS (Figma Node 44:65013)
      ======================================================================== */}
      <div className="space-y-1">
        <nav className="flex items-center gap-1.5 text-[12px] text-[#74817b]">
          <Link href="/" className="hover:text-[#15594f]">
            Trang chủ
          </Link>
          <span>/</span>
          <span className="text-[#203c37] font-medium">Yêu cầu thuê phòng</span>
        </nav>
        <h1 className="text-2xl font-bold text-[#203c37] tracking-tight pt-0.5">
          Theo dõi yêu cầu thuê phòng
        </h1>
        <p className="text-[14px] text-[#74817b]">
          Cập nhật trạng thái phê duyệt hồ sơ và tiến trình ký hợp đồng thuê điện tử
        </p>
      </div>

      {/* =======================================================================
          2. FILTER TABS (Figma Node 44:65020)
      ======================================================================== */}
      <div className="flex items-center gap-2 border-b border-[#e2e7e1] pb-2">
        {[
          { id: "ALL", label: `Tất cả (${requests.length})` },
          { id: "PENDING", label: "Chờ chủ trọ duyệt" },
          { id: "APPROVED", label: "Đã chấp thuận & Ký HĐ" },
          { id: "COMPLETED", label: "Đã hoàn tất" },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as typeof activeTab)}
            className={`px-4 py-2 rounded-[8px] text-[13px] font-semibold transition-colors cursor-pointer ${
              activeTab === tab.id
                ? "bg-[#15594f] text-white shadow-xs"
                : "bg-white text-[#74817b] hover:text-[#203c37] border border-[#e2e7e1]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* =======================================================================
          3. RENTAL REQUEST CARDS WITH STEPPER PROGRESS (Figma Node 44:65029)
      ======================================================================== */}
      <div className="space-y-6">
        {filteredRequests.map((req) => (
          <div
            key={req.id}
            id={`request-${req.id}`}
            className={`scroll-mt-24 p-6 rounded-[16px] bg-white border shadow-xs space-y-6 ${
              focusId === req.id ? "border-[#15594f] ring-2 ring-[#15594f]/25" : "border-[#e2e7e1]"
            }`}
          >
            {/* Top Card Row */}
            <div className="flex gap-4 items-start min-w-0">
                <img
                  src={req.roomImage}
                  alt={req.roomTitle}
                  className="size-24 rounded-[10px] object-cover shrink-0"
                />

                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded-[4px] bg-[#15594f] text-white text-[11px] font-bold">
                      {req.roomNumber}
                    </span>
                    <h3 className="text-[16px] font-bold text-[#203c37]">
                      {req.roomTitle}
                    </h3>
                    {req.isContractTerminated ? (
                      <Badge variant="neutral" size="sm">
                        HỢP ĐỒNG ĐÃ CHẤM DỨT
                      </Badge>
                    ) : (
                      <>
                        {req.status === "APPROVED" && (
                          <Badge variant="success" size="sm">
                            CHỦ TRỌ ĐÃ CHẤP THUẬN
                          </Badge>
                        )}
                        {req.status === "CONTRACT_READY" && (
                          <Badge variant="warning" size="sm">
                            HỢP ĐỒNG CHỜ BẠN KÝ
                          </Badge>
                        )}
                        {req.status === "SUBMITTED" && (
                          <Badge variant="warning" size="sm">
                            CHỜ DUYỆT HỒ SƠ
                          </Badge>
                        )}
                        {req.status === "SIGNED" && (
                          <Badge variant="neutral" size="sm">
                            ĐÃ KÝ HỢP ĐỒNG
                          </Badge>
                        )}
                      </>
                    )}
                  </div>

                  <p className="text-[13px] text-[#74817b]">
                    {req.roomAddress}
                  </p>

                  <div className="flex flex-wrap items-center gap-4 text-[12px] pt-1">
                    <span>
                      Ngày dọn vào: <strong className="text-[#203c37]">{new Date(req.moveInDate).toLocaleDateString("vi-VN")}</strong>
                    </span>
                    <span>
                      Thời hạn: <strong className="text-[#203c37]">{req.leaseTermMonths} tháng</strong>
                    </span>
                    <span>
                      Giá thuê: <strong className="text-[#15594f]">{formatCurrency(req.monthlyRent, { showUnit: false })} đ/tháng</strong>
                    </span>
                    <span>
                      Tiền cọc: <strong className="text-[#203c37]">{formatCurrency(req.depositAmount, { showUnit: false })} đ</strong>
                    </span>
                  </div>
                </div>
            {/* Action Buttons */}
            <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#e2e7e1] pt-4">
                {(req.status === "APPROVED" || req.status === "CONTRACT_READY" || req.isContractTerminated) && req.contractId && (
                  req.isContractTerminated ? (
                    <Button
                      variant="outline"
                      size="md"
                      disabled
                      className="!bg-gray-100 !text-gray-400 !border-gray-200 shadow-none cursor-not-allowed pointer-events-none"
                      leftIcon={<FileCheck className="size-4 text-gray-400" />}
                    >
                      {req.contractSigned ? "Xem hợp đồng điện tử" : "Xem & Ký hợp đồng điện tử"}
                    </Button>
                  ) : (
                    <Link href={`/tenant/contracts/${req.contractId}`}>
                      <Button
                        variant="primary"
                        size="md"
                        className="font-bold shadow-md"
                        leftIcon={<FileCheck className="size-4" />}
                      >
                        {req.contractSigned ? "Xem hợp đồng điện tử" : "Xem & Ký hợp đồng điện tử"}
                      </Button>
                    </Link>
                  )
                )}

                {(req.status === "APPROVED" || req.status === "CONTRACT_READY") && req.contractId && (req.contractSigned || req.isContractTerminated) && (
                  <Button
                    variant="outline"
                    size="md"
                    disabled={req.isContractTerminated}
                    className={
                      req.isContractTerminated
                        ? "!bg-gray-100 !text-gray-400 !border-gray-200 shadow-none cursor-not-allowed pointer-events-none"
                        : undefined
                    }
                    leftIcon={
                      <CheckCircle2
                        className={`size-4 ${req.isContractTerminated ? "text-gray-400" : "text-[#15594f]"}`}
                      />
                    }
                    onClick={req.isContractTerminated ? undefined : () => void handleHandoverConfirmation(req.id)}
                  >
                    Xác nhận đã nhận bàn giao
                  </Button>
                )}

                <Button
                  variant="outline"
                  size="md"
                  leftIcon={<MessageCircle className="size-4 text-[#15594f]" />}
                  onClick={async () => {
                    const conversation = await apiClient.chats.getOrCreateConversationWithUser(req.landlordId);
                    router.push(`/tenant/messages?conversation=${conversation.id}`);
                  }}
                >
                  Nhắn tin với chủ trọ
                </Button>
            </div>
            </div>

            {/* Stepper Progress Bar (Figma Node 44:65051) */}
            <div className="pt-4 border-t border-[#e2e7e1]">
              <div className="relative flex items-center justify-between max-w-3xl mx-auto px-4">
                {/* Connecting Line */}
                <div className="absolute left-8 right-8 top-4 h-0.5 bg-[#e2e7e1] -z-0" />
                <div
                  className={`absolute left-8 top-4 h-0.5 transition-all duration-300 -z-0 ${
                    req.isContractTerminated ? "bg-gray-400" : "bg-[#15594f]"
                  }`}
                  style={{
                    width: `${((req.currentStep - 1) / 3) * 100}%`,
                    maxWidth: "calc(100% - 4rem)",
                  }}
                />

                {stepsDef.map((s) => {
                  const isDone = req.status === "SIGNED" || req.isContractTerminated || s.stepNum < req.currentStep;
                  const isCurrent = req.status !== "SIGNED" && !req.isContractTerminated && s.stepNum === req.currentStep;
                  return (
                    <div
                      key={s.stepNum}
                      className="relative z-10 flex flex-col items-center text-center space-y-1.5"
                    >
                      <div
                        className={`size-8 rounded-full flex items-center justify-center text-[12px] font-bold transition-colors ${
                          isDone
                            ? req.isContractTerminated
                              ? "bg-gray-400 text-white"
                              : "bg-[#15594f] text-white"
                            : isCurrent
                            ? "bg-white text-[#15594f] ring-2 ring-[#15594f] font-extrabold"
                            : "bg-[#f7f6f2] text-[#74817b] border border-[#e2e7e1]"
                        }`}
                      >
                        {isDone ? <CheckCircle2 className="size-4.5" /> : s.stepNum}
                      </div>

                      <div className="space-y-0.5">
                        <p
                          className={`text-[12px] font-bold ${
                            req.isContractTerminated
                              ? "text-gray-500"
                              : isCurrent || isDone
                                ? "text-[#15594f]"
                                : "text-[#74817b]"
                          }`}
                        >
                          {s.label}
                        </p>
                        <p className="text-[10px] text-[#74817b]">{s.desc}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Safety Notice Card */}
      <div className="p-4 rounded-[12px] bg-[#f2ede3]/70 border border-[#e2e7e1] flex items-start gap-3">
        <ShieldCheck className="size-5 text-[#15594f] shrink-0 mt-0.5" />
        <div className="text-[13px] text-[#203c37] leading-relaxed">
          <strong className="block font-semibold">Quy trình ký hợp đồng an toàn:</strong>
          Sau khi chủ trọ phê duyệt hồ sơ, hợp đồng điện tử sẽ được tạo tự động với các điều khoản đã cam kết. Tiền cọc phòng sẽ được bảo toàn qua tài khoản ký quỹ trung gian của 5K-Rental Manager cho đến khi bạn xác nhận nhận chìa khóa và kiểm tra hiện trạng phòng xong.
        </div>
      </div>
    </div>
  );
}
