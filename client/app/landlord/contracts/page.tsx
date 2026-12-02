"use client";

import * as React from "react";
import Link from "next/link";
import { Plus, FileCheck, Search, Eye, Download } from "lucide-react";
import { apiClient } from "@/lib/api";
import { downloadContractPdf } from "@/lib/contract-pdf";
import { Contract, ContractStatus, RentalRequest } from "@/types/models";
import { Modal } from "@/components/ui/modal";

const STATUS_MAP: Record<ContractStatus, { label: string; bg: string; text: string }> = {
  PENDING: { label: "Chờ ký", bg: "bg-[#fbf1dc]", text: "text-[#9a6a12]" },
  ACTIVE: { label: "Hiệu lực", bg: "bg-[#eaf2ed]", text: "text-[#15594f]" },
  EXPIRED: { label: "Hết hạn", bg: "bg-[#f7f6f2]", text: "text-[#74817b]" },
  TERMINATED: { label: "Đã chấm dứt", bg: "bg-[#fbeae6]", text: "text-[#a4422c]" },
  SUSPENDED: { label: "Tạm đình chỉ (User bị khóa, chờ kháng cáo)", bg: "bg-gray-200", text: "text-gray-700" },
};

function formatCurrency(val: number) {
  return new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(val);
}

function toDateInput(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function dateOffset(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return toDateInput(date);
}

function addYears(dateString: string, years: number) {
  if (!dateString) return "";
  const date = new Date(`${dateString}T00:00:00`);
  if (Number.isNaN(date.getTime())) return "";
  date.setFullYear(date.getFullYear() + years);
  return toDateInput(date);
}

function addMonths(dateString: string, months: number) {
  if (!dateString || !months || months <= 0) return "";
  const date = new Date(`${dateString}T00:00:00`);
  if (Number.isNaN(date.getTime())) return "";
  date.setMonth(date.getMonth() + months);
  return toDateInput(date);
}

function uniqueContractsById(items: Contract[]) {
  return Array.from(new Map(items.map((item) => [item.id, item])).values());
}

export default function LandlordContractsPage() {
  const [contracts, setContracts] = React.useState<Contract[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [rentalRequests, setRentalRequests] = React.useState<RentalRequest[]>([]);
  const [search, setSearch] = React.useState("");
  const [isCreateOpen, setIsCreateOpen] = React.useState(false);
  const [form, setForm] = React.useState({ roomId: "", tenantId: "", startDate: "", endDate: "", depositPaid: "", monthlyRent: "", terms: "" });
  const [formError, setFormError] = React.useState("");
  const [downloadingId, setDownloadingId] = React.useState<string | null>(null);
  const [pdfError, setPdfError] = React.useState<string | null>(null);
  const [dateBounds, setDateBounds] = React.useState({
    minStart: "",
    maxStart: "",
    defaultEndMin: "",
    defaultEndMax: "",
  });

  React.useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      setDateBounds({
        minStart: dateOffset(-30),
        maxStart: dateOffset(365),
        defaultEndMin: dateOffset(0),
        defaultEndMax: dateOffset(365 * 5),
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  React.useEffect(() => {
    Promise.all([apiClient.contracts.getMyContracts(), apiClient.rentalRequests.getMine()])
      .then(([contractData, requestData]) => {
        setContracts(uniqueContractsById(contractData ?? []));
        setRentalRequests((requestData ?? []).filter((request) => request.status === "APPROVED"));
      })
      .catch(() => {
        setContracts([]);
        setRentalRequests([]);
      })
      .finally(() => setIsLoading(false));
  }, []);

  const filtered = contracts.filter((c) =>
    (c.tenant?.fullName ?? "").toLowerCase().includes(search.toLowerCase()) ||
    (c.room?.roomNumber ?? "").toLowerCase().includes(search.toLowerCase())
  );
  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError("");
    if (!form.startDate) {
      setFormError("Vui lòng chọn ngày bắt đầu hợp đồng.");
      return;
    }
    if (form.startDate < dateOffset(-30)) {
      setFormError("Ngày bắt đầu hợp đồng không được lùi quá 30 ngày.");
      return;
    }
    if (form.startDate > dateOffset(365)) {
      setFormError("Ngày bắt đầu hợp đồng không được vượt quá 1 năm.");
      return;
    }
    if (form.endDate && form.endDate <= form.startDate) {
      setFormError("Ngày kết thúc phải sau ngày bắt đầu.");
      return;
    }
    if (form.endDate && form.endDate > addYears(form.startDate, 5)) {
      setFormError("Thời hạn hợp đồng không được vượt quá 5 năm.");
      return;
    }
    try {
      const created = await apiClient.contracts.create({ ...form, depositPaid: Number(form.depositPaid), monthlyRent: Number(form.monthlyRent), endDate: form.endDate || undefined });
      setContracts((prev) => uniqueContractsById([created, ...prev]));
      setRentalRequests((prev) => prev.filter((request) => request.roomId !== form.roomId || request.tenantId !== form.tenantId));
      setIsCreateOpen(false);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Không thể tạo hợp đồng.");
    }
  };

  const handleDownloadPdf = async (contract: Contract) => {
    if (downloadingId) return;
    setDownloadingId(contract.id);
    setPdfError(null);
    try {
      await downloadContractPdf(contract);
    } catch (error) {
      setPdfError(error instanceof Error ? error.message : "Không thể tạo file PDF hợp đồng.");
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {pdfError && (
        <p className="rounded-[8px] border border-[#efc6bb] bg-[#fbeae6] px-3 py-2 text-[13px] text-[#a4422c]">
          {pdfError}
        </p>
      )}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-[12px] text-[#74817b]">Cho thuê</p>
          <h1 className="text-[26px] font-semibold text-[#203c37] mt-0.5">Hợp đồng & Đặt cọc</h1>
          <p className="text-[14px] text-[#74817b] mt-0.5">Quản lý các hợp đồng thuê nhà điện tử và tiền cọc phòng.</p>
        </div>
        <button
          onClick={() => {
            setForm((current) => ({
              ...current,
              startDate: current.startDate || dateOffset(0),
            }));
            setFormError("");
            setIsCreateOpen(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[8px] bg-[#15594f] text-white text-[13px] font-medium hover:bg-[#124b42] transition-colors shadow-sm self-start cursor-pointer"
        >
          <Plus className="size-4" />
          <span>Lập hợp đồng mới</span>
        </button>
      </div>

      <div className="flex items-center gap-3 bg-white p-3 rounded-[10px] border border-[#e2e7e1] shadow-xs">
        <Search className="size-4 text-[#74817b] ml-1" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Tìm theo tên khách thuê hoặc số phòng..."
          className="flex-1 text-[13px] text-[#203c37] placeholder-[#74817b] bg-transparent outline-none"
        />
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-20 rounded-[10px] bg-white border border-[#e2e7e1] animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-[12px] border border-[#e2e7e1] bg-white p-12 text-center shadow-xs">
          <FileCheck className="size-12 text-[#9bb5a8] mx-auto mb-3" />
          <h3 className="text-[16px] font-semibold text-[#203c37]">Chưa có hợp đồng nào</h3>
          <p className="text-[13px] text-[#74817b] mt-1">Khi bạn ký hợp đồng với khách thuê, thông tin hợp đồng sẽ hiển thị ở đây.</p>
        </div>
      ) : (
        <div className="rounded-[12px] border border-[#e2e7e1] bg-white overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-[#e2e7e1] bg-[#f7f6f2] text-[#74817b] text-[12px] font-semibold">
                  <th className="py-3 px-4">Khách thuê</th>
                  <th className="py-3 px-4">Nhà trọ / cơ sở</th>
                  <th className="py-3 px-4">Phòng</th>
                  <th className="py-3 px-4">Địa chỉ</th>
                  <th className="py-3 px-4">Thời hạn</th>
                  <th className="py-3 px-4">Tiền thuê</th>
                  <th className="py-3 px-4">Tiền cọc</th>
                  <th className="py-3 px-4">Trạng thái</th>
                  <th className="py-3 px-4 text-right">Chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eef3ef] text-[#203c37]">
                {filtered.map((item) => {
                  const isSuspended = item.status === "SUSPENDED" || item.tenant?.isActive === false;
                  const st = STATUS_MAP[item.status] || STATUS_MAP.ACTIVE;
                  return (
                    <tr
                      key={item.id}
                      className={`transition-colors ${
                        isSuspended
                          ? "bg-gray-100/80 text-gray-400 hover:bg-gray-200/60"
                          : "hover:bg-[#f7f6f2]/60"
                      }`}
                    >
                      <td className="py-3.5 px-4 font-semibold">
                        {item.tenant?.fullName || "Khách thuê"}
                        {isSuspended && (
                          <span className="block text-[11px] text-red-600 font-normal">
                            (Tài khoản bị khóa - Chờ kháng cáo)
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-semibold">{item.room?.property?.name || "Chưa cập nhật"}</td>
                      <td className="py-3.5 px-4 font-medium">Phòng {item.room?.roomNumber || "---"}</td>
                      <td className="py-3.5 px-4 text-[#74817b]">{item.room?.property?.address || "Chưa cập nhật"}</td>
                      <td className="py-3.5 px-4 text-[#74817b]">
                        {new Date(item.startDate).toLocaleDateString("vi-VN")} - {item.endDate ? new Date(item.endDate).toLocaleDateString("vi-VN") : "Vô thời hạn"}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-[#15594f]">{formatCurrency(item.monthlyRent)}</td>
                      <td className="py-3.5 px-4">{formatCurrency(item.depositPaid)}</td>
                      <td className="py-3.5 px-4">
                        <span className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${st.bg} ${st.text}`}>
                          {st.label}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-3">
                          <button
                            type="button"
                            disabled={downloadingId === item.id}
                            onClick={() => void handleDownloadPdf(item)}
                            className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#203c37] hover:text-[#15594f] disabled:opacity-50 cursor-pointer"
                          >
                            <Download className="size-3.5" />
                            <span>{downloadingId === item.id ? "Đang xuất..." : "Tải PDF"}</span>
                          </button>
                          <Link
                            href={`/landlord/contracts/${item.id}`}
                            className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#15594f] hover:underline"
                          >
                            <Eye className="size-3.5" />
                            <span>Quản lý</span>
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <Modal isOpen={isCreateOpen} onClose={() => setIsCreateOpen(false)} title="Lập hợp đồng mới" size="lg">
        {(() => {
          const selectedRequest = rentalRequests.find(
            (item) => item.roomId === form.roomId && item.tenantId === form.tenantId,
          );
          const selectedRoom = selectedRequest?.room;

          return (
            <form onSubmit={handleCreate} className="space-y-4">
              {formError && (
                <p className="rounded-[8px] border border-[#efc6bb] bg-[#fbeae6] px-3 py-2 text-[13px] text-[#a4422c]">
                  {formError}
                </p>
              )}

              {/* 1. Chọn yêu cầu thuê */}
              <div className="space-y-1.5">
                <label className="block text-[13px] font-semibold text-[#203c37]">
                  Yêu cầu thuê đã được duyệt (Phòng &amp; Khách thuê) <span className="text-[#991b1b]">*</span>
                </label>
                <select
                  required
                  value={form.roomId && form.tenantId ? `${form.roomId}:${form.tenantId}` : ""}
                  onChange={(e) => {
                    const [roomId, tenantId] = e.target.value.split(":");
                    if (!roomId || !tenantId) {
                      setForm({ roomId: "", tenantId: "", startDate: "", endDate: "", depositPaid: "", monthlyRent: "", terms: "" });
                      return;
                    }
                    const request = rentalRequests.find((item) => item.roomId === roomId && item.tenantId === tenantId);
                    const start = request?.moveInDate?.slice(0, 10) ?? "";
                    const computedEnd = start && request?.leaseTermMonths ? addMonths(start, request.leaseTermMonths) : "";
                    const roomDeposit =
                      request?.room?.depositAmount != null && Number(request.room.depositAmount) >= 0
                        ? String(request.room.depositAmount)
                        : request?.room?.priceMonthly != null
                          ? String(request.room.priceMonthly)
                          : "";
                    setForm({
                      roomId,
                      tenantId,
                      startDate: start,
                      endDate: computedEnd,
                      depositPaid: roomDeposit,
                      monthlyRent: request?.room?.priceMonthly != null ? String(request.room.priceMonthly) : "",
                      terms: request?.note?.trim() ?? "",
                    });
                  }}
                  className="w-full rounded-[8px] border border-[#e2e7e1] bg-white p-2.5 text-[13px] text-[#203c37] outline-none focus:border-[#15594f]"
                >
                  <option value="">-- Chọn yêu cầu thuê đã được duyệt --</option>
                  {rentalRequests.map((request) => (
                    <option key={request.id} value={`${request.roomId}:${request.tenantId}`}>
                      Phòng {request.room?.roomNumber ?? request.roomId} · {request.tenant?.fullName ?? "Khách thuê"}
                      {request.leaseTermMonths ? ` (${request.leaseTermMonths} tháng)` : ""}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-[#74817b]">
                  Hệ thống tự động điền ngày dọn vào, thời hạn đề xuất, giá thuê và tiền cọc thực tế của phòng để hai bên thỏa thuận.
                </p>
              </div>

              {/* Thông tin fetch từ phòng & đề xuất của khách */}
              {selectedRequest && (
                <div className="rounded-[10px] border border-[#d2e4d7] bg-[#eaf2ed]/50 p-3.5 text-[12px] text-[#203c37] space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 font-semibold text-[#15594f]">
                    <span>Thông tin phòng &amp; đề xuất từ khách thuê</span>
                    <span>
                      Thời hạn khách đề xuất:{" "}
                      <strong>{selectedRequest.leaseTermMonths ? `${selectedRequest.leaseTermMonths} tháng` : "Chưa nêu"}</strong>
                      {" · "}Số người dự kiến: <strong>{selectedRequest.occupantsCount ?? 1}/{selectedRoom?.maxOccupants ?? 2} người</strong>
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 border-t border-[#d2e4d7]/70 text-[11px]">
                    <div>
                      <span className="text-[#74817b] block">Giá điện</span>
                      <strong>
                        {selectedRoom?.electricityRate != null
                          ? `${formatCurrency(Number(selectedRoom.electricityRate))}/kWh`
                          : "3.500 đ/kWh (mặc định)"}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[#74817b] block">Giá nước</span>
                      <strong>
                        {selectedRoom?.waterRate != null
                          ? `${formatCurrency(Number(selectedRoom.waterRate))}/${selectedRoom.waterBillingType === "BY_METER" ? "m³" : "người/tháng"}`
                          : `15.000 đ/${selectedRoom?.waterBillingType === "BY_METER" ? "m³" : "người/tháng"} (mặc định)`}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[#74817b] block">Internet / Dịch vụ</span>
                      <strong>
                        {`${formatCurrency(Number(selectedRoom?.internetFee ?? 0))} / ${formatCurrency(Number(selectedRoom?.serviceFee ?? 0))}`}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[#74817b] block">Phí giữ xe</span>
                      <strong>
                        {selectedRoom?.parkingFee != null && Number(selectedRoom.parkingFee) > 0
                          ? `${formatCurrency(Number(selectedRoom.parkingFee))}/tháng`
                          : "Miễn phí / 0 đ"}
                      </strong>
                    </div>
                  </div>
                  {selectedRequest.note && (
                    <p className="text-[11px] text-[#5d6b65] italic pt-1 border-t border-[#d2e4d7]/70">
                      Ghi chú từ khách thuê: &ldquo;{selectedRequest.note}&rdquo;
                    </p>
                  )}
                </div>
              )}

              {/* 2. Ngày bắt đầu & Ngày kết thúc (cho phép deal thời hạn) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-[13px] font-semibold text-[#203c37]">
                    Ngày bắt đầu hợp đồng <span className="text-[#991b1b]">*</span>
                  </label>
                  <input
                    required
                    type="date"
                    value={form.startDate}
                    min={dateBounds.minStart}
                    max={dateBounds.maxStart}
                    onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                    className="w-full rounded-[8px] border border-[#e2e7e1] bg-white p-2.5 text-[13px] text-[#203c37] outline-none focus:border-[#15594f]"
                  />
                  <p className="text-[11px] text-[#74817b]">
                    Ngày khách thuê bắt đầu nhận phòng và tính tiền thuê.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[13px] font-semibold text-[#203c37]">
                    Ngày kết thúc hợp đồng (Thỏa thuận thời hạn)
                  </label>
                  <input
                    type="date"
                    value={form.endDate}
                    min={form.startDate || dateBounds.defaultEndMin}
                    max={form.startDate ? addYears(form.startDate, 5) : dateBounds.defaultEndMax}
                    onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                    className="w-full rounded-[8px] border border-[#e2e7e1] bg-white p-2.5 text-[13px] text-[#203c37] outline-none focus:border-[#15594f]"
                  />
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { label: "3 tháng", months: 3 },
                      { label: "6 tháng", months: 6 },
                      { label: "12 tháng", months: 12 },
                      { label: "Vô thời hạn", months: 0 },
                    ].map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        disabled={!form.startDate && opt.months > 0}
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            endDate: opt.months > 0 && prev.startDate ? addMonths(prev.startDate, opt.months) : "",
                          }))
                        }
                        className="rounded border border-[#e2e7e1] bg-[#f7f6f2] px-2 py-0.5 text-[11px] font-medium text-[#15594f] hover:border-[#15594f] disabled:opacity-40 cursor-pointer"
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* 3. Tiền thuê & Tiền cọc (cho phép deal thỏa thuận) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-[13px] font-semibold text-[#203c37]">
                    Tiền thuê phòng hàng tháng (VNĐ) <span className="text-[#991b1b]">*</span>
                  </label>
                  <input
                    required
                    type="number"
                    min={100000}
                    step={50000}
                    placeholder="VD: 4000000"
                    value={form.monthlyRent}
                    onChange={(e) => setForm({ ...form, monthlyRent: e.target.value })}
                    className="w-full rounded-[8px] border border-[#e2e7e1] bg-white p-2.5 text-[13px] text-[#203c37] outline-none focus:border-[#15594f]"
                  />
                  <p className="text-[11px] text-[#74817b]">
                    {form.monthlyRent && Number(form.monthlyRent) > 0
                      ? `Hiển thị: ${formatCurrency(Number(form.monthlyRent))}/tháng (có thể thỏa thuận lại với khách)`
                      : "Nhập giá thuê thỏa thuận giữa chủ trọ và người thuê."}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[13px] font-semibold text-[#203c37]">
                    Tiền đặt cọc giữ phòng (VNĐ) <span className="text-[#991b1b]">*</span>
                  </label>
                  <input
                    required
                    type="number"
                    min={0}
                    step={50000}
                    placeholder="VD: 4000000"
                    value={form.depositPaid}
                    onChange={(e) => setForm({ ...form, depositPaid: e.target.value })}
                    className="w-full rounded-[8px] border border-[#e2e7e1] bg-white p-2.5 text-[13px] text-[#203c37] outline-none focus:border-[#15594f]"
                  />
                  <p className="text-[11px] text-[#74817b]">
                    {form.depositPaid !== "" && Number(form.depositPaid) >= 0
                      ? `Hiển thị: ${formatCurrency(Number(form.depositPaid))} (mặc định theo tiền cọc phòng, có thể thỏa thuận)`
                      : "Nhập số tiền cọc hai bên đã thống nhất (0 nếu miễn cọc)."}
                  </p>
                </div>
              </div>

              {/* 4. Điều khoản thỏa thuận */}
              <div className="space-y-1.5">
                <label className="block text-[13px] font-semibold text-[#203c37]">
                  Điều khoản bổ sung &amp; Thỏa thuận riêng
                </label>
                <textarea
                  rows={3}
                  placeholder="Ghi rõ các thỏa thuận riêng về thời hạn, chi phí điện nước, nội quy hoặc tài sản bàn giao..."
                  value={form.terms}
                  onChange={(e) => setForm({ ...form, terms: e.target.value })}
                  className="w-full rounded-[8px] border border-[#e2e7e1] bg-white p-2.5 text-[13px] text-[#203c37] outline-none focus:border-[#15594f]"
                />
              </div>

              <button
                type="submit"
                className="w-full rounded-[8px] bg-[#15594f] hover:bg-[#103f39] py-2.5 text-[14px] font-semibold text-white transition-colors cursor-pointer"
              >
                Tạo hợp đồng
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
  );
}
