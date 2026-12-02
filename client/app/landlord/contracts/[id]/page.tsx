"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Building2, CalendarDays, Download, ExternalLink, FileCheck, Mail, Phone, Printer, ShieldCheck, User, Users } from "lucide-react";
import { apiClient } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/avatar";
import { formatCurrency } from "@/lib/utils";
import { ContractLifecyclePanel } from "@/components/contracts/contract-lifecycle-panel";
import { ContractDocumentSheet } from "@/components/contracts/contract-document-sheet";
import { downloadContractPdf } from "@/lib/contract-pdf";
import type { Contract } from "@/types/models";

function formatDate(value?: string | null) {
  if (!value) return "Vô thời hạn";
  return new Date(value).toLocaleDateString("vi-VN");
}

export default function LandlordContractDetailPage() {
  const params = useParams();
  const contractId = params?.id as string;
  const [contract, setContract] = React.useState<Contract | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [downloadingPdf, setDownloadingPdf] = React.useState(false);
  const [pdfError, setPdfError] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    try {
      const items = await apiClient.contracts.getMyContracts();
      const found = items.find((item) => item.id === contractId);
      if (!found) throw new Error("Không tìm thấy hợp đồng hoặc bạn không có quyền xem.");
      setContract(found);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không tải được hợp đồng.");
    } finally {
      setIsLoading(false);
    }
  }, [contractId]);

  // Nạp dữ liệu lần đầu bằng promise callback để không setState đồng bộ trong effect.
  React.useEffect(() => {
    let isCancelled = false;
    apiClient.contracts
      .getMyContracts()
      .then((items) => {
        if (isCancelled) return;
        const found = items.find((item) => item.id === contractId);
        if (!found) throw new Error("Không tìm thấy hợp đồng hoặc bạn không có quyền xem.");
        setContract(found);
        setError(null);
      })
      .catch((err) => {
        if (isCancelled) return;
        setError(err instanceof Error ? err.message : "Không tải được hợp đồng.");
      })
      .finally(() => {
        if (!isCancelled) setIsLoading(false);
      });
    return () => {
      isCancelled = true;
    };
  }, [contractId]);

  if (isLoading) {
    return <div className="p-8 text-center text-[13px] text-[#74817b]">Đang tải hợp đồng...</div>;
  }

  if (error || !contract) {
    return (
      <div className="space-y-4">
        <p className="rounded-[8px] border border-[#efc6bb] bg-[#fbeae6] px-3 py-2 text-[13px] text-[#a4422c]">
          {error ?? "Không tìm thấy hợp đồng."}
        </p>
        <Link href="/landlord/contracts" className="text-[13px] font-semibold text-[#15594f] underline">
          Quay lại danh sách hợp đồng
        </Link>
      </div>
    );
  }

  const property = contract.room?.property;
  const isExpired = contract.isExpired || contract.status === "EXPIRED";
  const isTerminated =
    contract.status === "TERMINATED" ||
    (contract.status as string) === "CANCELLED" ||
    contract.status === "EXPIRED" ||
    contract.status === "SUSPENDED";

  const handlePrint = () => {
    if (typeof window !== "undefined") {
      window.print();
    }
  };

  const handleDownloadPdf = async () => {
    if (downloadingPdf) return;
    setDownloadingPdf(true);
    setPdfError(null);
    try {
      await downloadContractPdf(contract);
    } catch (err) {
      setPdfError(
        err instanceof Error ? err.message : "Không thể tạo file PDF hợp đồng.",
      );
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <div className="space-y-6">
      {pdfError && (
        <p className="rounded-[8px] border border-[#efc6bb] bg-[#fbeae6] px-3 py-2 text-[13px] text-[#a4422c] print:hidden">
          {pdfError}
        </p>
      )}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <div className="space-y-1">
          <Link
            href="/landlord/contracts"
            className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#15594f] hover:underline"
          >
            <ArrowLeft className="size-3.5" /> Danh sách hợp đồng
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-[26px] font-semibold text-[#203c37]">Chi tiết hợp đồng</h1>
            <Badge
              variant={
                contract.status === "TERMINATED" ||
                (contract.status as string) === "CANCELLED" ||
                contract.status === "SUSPENDED"
                  ? "error"
                  : isExpired
                    ? "warning"
                    : contract.status === "ACTIVE"
                      ? "success"
                      : "neutral"
              }
            >
              {contract.status === "TERMINATED" ||
              (contract.status as string) === "CANCELLED"
                ? "Đã chấm dứt"
                : contract.status === "SUSPENDED"
                  ? "Tạm đình chỉ"
                  : isExpired
                    ? "Đã đến hạn ký tiếp"
                    : contract.status === "ACTIVE"
                      ? "Đang hiệu lực"
                      : "Chờ ký"}
            </Badge>
          </div>
          <p className="text-[13px] text-[#74817b]">
            Mã hợp đồng: <strong className="text-[#203c37]">{contract.id}</strong>
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            onClick={handlePrint}
            leftIcon={<Printer className="size-4 text-[#15594f]" />}
            className="font-medium bg-white"
          >
            In hợp đồng
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={downloadingPdf}
            loading={downloadingPdf}
            onClick={() => void handleDownloadPdf()}
            leftIcon={<Download className="size-4 text-[#15594f]" />}
            className="font-medium bg-white"
          >
            Tải bản PDF
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-[10px] border border-[#e2e7e1] bg-white p-4">
          <p className="flex items-center gap-1 text-[11px] text-[#74817b]"><User className="size-3" /> Khách thuê</p>
          <p className="mt-1 text-[14px] font-semibold text-[#203c37]">{contract.tenant?.fullName ?? "Chưa cập nhật"}</p>
          <p className="text-[12px] text-[#74817b]">{contract.tenant?.phone ?? "Chưa có SĐT"}</p>
        </div>
        <div className="rounded-[10px] border border-[#e2e7e1] bg-white p-4 flex flex-col justify-between">
          <div>
            <p className="flex items-center gap-1 text-[11px] text-[#74817b]"><Building2 className="size-3" /> Phòng</p>
            <p className="mt-1 text-[14px] font-semibold text-[#203c37]">Phòng {contract.room?.roomNumber ?? "—"}</p>
            <p className="text-[12px] text-[#74817b]">{property?.name ?? "Chưa cập nhật"}</p>
          </div>
          {contract.roomId && (
            <Link
              href={`/rooms/${contract.roomId}`}
              className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-[#15594f] hover:underline"
              target="_blank"
            >
              Xem chi tiết phòng <ExternalLink className="size-3" />
            </Link>
          )}
        </div>
        <div className="rounded-[10px] border border-[#e2e7e1] bg-white p-4">
          <p className="flex items-center gap-1 text-[11px] text-[#74817b]"><CalendarDays className="size-3" /> Thời hạn</p>
          <p className="mt-1 text-[14px] font-semibold text-[#203c37]">{formatDate(contract.startDate)}</p>
          <p className="text-[12px] text-[#74817b]">đến {formatDate(contract.endDate)}</p>
        </div>
        <div className="rounded-[10px] border border-[#e2e7e1] bg-white p-4">
          <p className="flex items-center gap-1 text-[11px] text-[#74817b]"><FileCheck className="size-3" /> Tài chính</p>
          <p className="mt-1 text-[14px] font-semibold text-[#15594f]">
            {formatCurrency(contract.monthlyRent, { showUnit: false })} đ/tháng
          </p>
          <p className="text-[12px] text-[#74817b]">
            Cọc {formatCurrency(contract.depositPaid, { showUnit: false })} đ
          </p>
          <div className="mt-2 space-y-1 text-[11px] text-[#74817b]">
            <p>
              Điện: {contract.room?.electricityRate != null
                ? `${formatCurrency(Number(contract.room.electricityRate), { showUnit: false })} đ/kWh`
                : "3.500 đ/kWh (mặc định)"}
            </p>
            <p>
              Nước: {contract.room?.waterRate != null
                ? `${formatCurrency(Number(contract.room.waterRate), { showUnit: false })} đ/${contract.room.waterBillingType === "BY_METER" ? "m³" : "người/tháng"}`
                : `15.000 đ/${contract.room?.waterBillingType === "BY_METER" ? "m³" : "người/tháng"} (mặc định)`}
            </p>
            <p>Internet: {formatCurrency(Number(contract.room?.internetFee ?? 0), { showUnit: false })} đ/phòng/tháng</p>
            <p>Dịch vụ: {formatCurrency(Number(contract.room?.serviceFee ?? 0), { showUnit: false })} đ/phòng/tháng</p>
            <p>Giữ xe: {formatCurrency(Number(contract.room?.parkingFee ?? 0), { showUnit: false })} đ/phòng/tháng</p>
          </div>
        </div>
      </div>

      {contract.terms && (
        <div className="rounded-[10px] border border-[#e2e7e1] bg-white p-4 text-[13px] shadow-xs">
          <p className="font-semibold text-[#15594f] text-[12px] uppercase tracking-wider mb-1">
            Điều khoản &amp; Thỏa thuận bổ sung
          </p>
          <p className="whitespace-pre-line text-[#203c37]">{contract.terms}</p>
        </div>
      )}

      {/* Thông tin các bên ký kết & Người ở chung phòng */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Cột trái: Thông tin Chủ trọ & Bên thuê chính */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-[12px] border border-[#e2e7e1] bg-white p-5 shadow-xs space-y-4">
            <h3 className="text-[15px] font-bold text-[#203c37] border-b border-[#e2e7e1] pb-2 flex items-center justify-between">
              <span>Thông tin các bên ký kết</span>
              <ShieldCheck className="size-4 text-[#15594f]" />
            </h3>

            {/* Chủ trọ */}
            <div className="rounded-[8px] bg-[#f7f6f2] p-3.5 space-y-1.5 text-[13px] border border-[#e2e7e1]">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#15594f]">
                  BÊN A · CHỦ TRỌ
                </span>
                <Badge variant="success" size="sm">Đại diện cho thuê</Badge>
              </div>
              <p className="font-semibold text-[#203c37] text-[14px]">
                {property?.landlord?.fullName ?? "Chưa cập nhật"}
              </p>
              <p className="text-[#74817b] flex items-center gap-1.5 text-[12px]">
                <Phone className="size-3 text-[#15594f]" />
                {property?.landlord?.phone ?? "Chưa có SĐT"}
              </p>
              {property?.landlord?.email && (
                <p className="text-[#74817b] flex items-center gap-1.5 text-[12px]">
                  <Mail className="size-3 text-[#15594f]" />
                  {property?.landlord?.email}
                </p>
              )}
              <p className="text-[#74817b] text-[12px] pt-0.5">
                Cơ sở: <strong>{property?.name}</strong> · {property?.address}
              </p>
            </div>

            {/* Người thuê chính */}
            <div className="rounded-[8px] bg-[#f7f6f2] p-3.5 space-y-1.5 text-[13px] border border-[#e2e7e1]">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#15594f]">
                  BÊN B · BÊN THUÊ CHÍNH
                </span>
                <Badge variant="success" size="sm">Chủ hợp đồng</Badge>
              </div>
              <p className="font-semibold text-[#203c37] text-[14px]">
                {contract.tenant?.fullName ?? "Chưa cập nhật"}
              </p>
              <p className="text-[#74817b] flex items-center gap-1.5 text-[12px]">
                <Phone className="size-3 text-[#15594f]" />
                {contract.tenant?.phone ?? "Chưa có SĐT"}
              </p>
              {contract.tenant?.email && (
                <p className="text-[#74817b] flex items-center gap-1.5 text-[12px]">
                  <Mail className="size-3 text-[#15594f]" />
                  {contract.tenant?.email}
                </p>
              )}
              <p className="text-[11px] text-[#74817b] pt-0.5">
                Là người đầu tiên ký kết hợp đồng thuê phòng số {contract.room?.roomNumber ?? "—"}.
              </p>
            </div>
          </div>
        </div>

        {/* Cột phải: Danh sách người ở chung phòng */}
        <div className="lg:col-span-7">
          <div className="rounded-[12px] border border-[#e2e7e1] bg-white p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-[#e2e7e1] pb-2">
              <h3 className="text-[15px] font-bold text-[#203c37] flex items-center gap-2">
                <Users className="size-4.5 text-[#15594f]" />
                Người ở chung phòng ({contract.coTenants?.length ?? 1})
              </h3>
              {contract.roomId && (
                <Link
                  href={`/rooms/${contract.roomId}`}
                  className="text-[12px] font-semibold text-[#15594f] hover:underline inline-flex items-center gap-1"
                >
                  Xem phòng &rarr;
                </Link>
              )}
            </div>

            <div className="space-y-3">
              {(contract.coTenants && contract.coTenants.length > 0) ? (
                contract.coTenants.map((person) => {
                  const isBanned = person.isActive === false;
                  return (
                    <div
                      key={person.id}
                      className={`p-3.5 rounded-[10px] border flex items-start gap-3.5 transition-colors ${
                        isBanned
                          ? "bg-[#ecefeLink/bg-neutral-100] bg-neutral-100/90 border-neutral-300 opacity-80"
                          : person.isPrimary
                            ? "bg-[#f4f8f5] border-[#b8dbc6]"
                            : "bg-white border-[#e2e7e1] hover:border-[#15594f]/40"
                      }`}
                    >
                      <div className="size-11 rounded-full overflow-hidden bg-[#eaf2ed] shrink-0 border border-[#d2e4d7]">
                        <Avatar
                          src={person.avatarUrl ?? "/images/default-avatar.svg"}
                          alt={person.fullName}
                          className={`size-full object-cover ${isBanned ? "grayscale" : ""}`}
                        />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2">
                            <span className={`font-bold text-[14px] truncate ${isBanned ? "text-neutral-500 line-through/none" : "text-[#203c37]"}`}>
                              {person.fullName}
                            </span>
                            {isBanned && (
                              <Badge variant="error" size="sm">Bị ban</Badge>
                            )}
                          </div>
                          {person.isOriginalPrimary ? (
                            <Badge variant="neutral" size="sm">Chủ HĐ gốc</Badge>
                          ) : person.isTemporaryPrimary ? (
                            <Badge variant="warning" size="sm">Chủ HĐ tạm thời</Badge>
                          ) : person.isPrimary ? (
                            <Badge variant={isBanned ? "neutral" : "success"} size="sm">
                              {isBanned ? "Chủ HĐ (Bị ban)" : "Người thuê chính (Chủ HĐ)"}
                            </Badge>
                          ) : (
                            <Badge variant="neutral" size="sm">Bạn ở ghép</Badge>
                          )}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[12px] text-[#74817b]">
                          <p className="flex items-center gap-1.5 truncate">
                            <Phone className="size-3 text-[#15594f] shrink-0" />
                            <span>{person.phone || "Chưa có SĐT"}</span>
                          </p>
                          {person.email && (
                            <p className="flex items-center gap-1.5 truncate">
                              <Mail className="size-3 text-[#15594f] shrink-0" />
                              <span>{person.email}</span>
                            </p>
                          )}
                        </div>
                        {person.joinedAt && (
                          <p className="text-[11px] text-[#74817b]">
                            Ngày vào ở: {new Date(person.joinedAt).toLocaleDateString("vi-VN")}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="p-4 rounded-[8px] bg-[#f7f6f2] text-center text-[13px] text-[#74817b]">
                  Chưa có bạn ở ghép nào được thêm vào phòng này.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="print:hidden space-y-6">
        <ContractLifecyclePanel
          contract={contract}
          role="LANDLORD"
          currentUserId={property?.landlord?.id ?? ""}
          onChanged={() => void load()}
        />
      </div>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
          <div>
            <h2 className="text-[18px] font-bold text-[#203c37]">
              Văn bản hợp đồng điện tử hai bên
            </h2>
            <p className="text-[12px] text-[#74817b]">
              Bản hợp đồng đầy đủ gồm thông tin Bên A, Bên B, điều khoản và chữ ký số xác thực.
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            disabled={downloadingPdf}
            loading={downloadingPdf}
            onClick={() => void handleDownloadPdf()}
            leftIcon={<Download className="size-4" />}
          >
            Tải bản PDF
          </Button>
        </div>
        <ContractDocumentSheet
          contract={contract}
          contractId={contract.id}
          isSigned={Boolean(contract.tenantSignedAt)}
          signatureTimestamp={
            contract.tenantSignedAt
              ? new Date(contract.tenantSignedAt).toLocaleString("vi-VN")
              : null
          }
          isTerminated={isTerminated}
        />
      </section>
    </div>
  );
}
