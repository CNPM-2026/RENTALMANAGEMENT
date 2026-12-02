"use client";

import * as React from "react";
import Link from "next/link";
import { formatCurrency } from "@/lib/utils";
import { useParams } from "next/navigation";
import {
  Download,
  Printer,
  FileCheck,
  ShieldCheck,
  AlertTriangle,
  Info,
  ExternalLink,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { apiClient } from "@/lib/api";
import { Contract } from "@/types/models";
import { ContractLifecyclePanel } from "@/components/contracts/contract-lifecycle-panel";
import { ContractDocumentSheet } from "@/components/contracts/contract-document-sheet";
import { downloadContractPdf } from "@/lib/contract-pdf";
import { getCurrentUser } from "@/lib/auth";

function TenantContractDetailContent() {
  const params = useParams();
  const contractId = params?.id as string;
  const [contract, setContract] = React.useState<Contract | null>(null);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [currentUser, setCurrentUser] = React.useState<ReturnType<typeof getCurrentUser>>(null);

  const [isSigned, setIsSigned] = React.useState<boolean>(false);
  const [signing, setSigning] = React.useState<boolean>(false);
  const [downloadingPdf, setDownloadingPdf] = React.useState<boolean>(false);
  const [signatureTimestamp, setSignatureTimestamp] = React.useState<string | null>(null);
  const landlord = contract?.room?.property?.landlord;
  const tenant = contract?.tenant;
  const property = contract?.room?.property;
  const room = contract?.room;
  const landlordName = landlord?.fullName ?? "Chủ trọ";
  const tenantName = tenant?.fullName ?? "Khách thuê";

  React.useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      setCurrentUser(getCurrentUser());
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  const isPrimaryTenant = Boolean(contract && currentUser && contract.tenantId === currentUser.id);
  const isRoommate = Boolean(contract && currentUser && contract.tenantId !== currentUser.id);
  const isAdminObserver = Boolean(currentUser?.role === "ADMIN" && contract && contract.tenantId !== currentUser.id);
  const isTerminated = Boolean(
    contract &&
      (contract.status === "TERMINATED" ||
        (contract.status as string) === "CANCELLED" ||
        contract.status === "EXPIRED" ||
        contract.status === "SUSPENDED" ||
        contract.terminationRequests?.some(
          (r) =>
            r.status === "PENDING" ||
            (r.status === "APPROVED" && Boolean(r.landlordSignedAt && r.tenantSignedAt))
        ))
  );
  const cannotSign = isTerminated || isAdminObserver;

  React.useEffect(() => {
    const scope = getCurrentUser()?.role === "ADMIN" ? undefined : "tenant";
    apiClient.contracts.getMyContracts(scope)
      .then((items) => {
        const found = items.find((item) => item.id === contractId);
        if (!found) throw new Error("Không tìm thấy hợp đồng.");
        setContract(found);
        setIsSigned(Boolean(found.tenantSignedAt));
        setSignatureTimestamp(
          found.tenantSignedAt ? new Date(found.tenantSignedAt).toLocaleString("vi-VN") : null,
        );
      })
      .catch((error) => setLoadError(error instanceof Error ? error.message : "Không tải được hợp đồng."));
  }, [contractId]);

  // Sau khi gửi / phản hồi yêu cầu vòng đời, tải lại để header và trạng thái hợp
  // đồng phản ánh dữ liệu server (ví dụ hợp đồng đã TERMINATED hoặc đã ký tiếp).
  const reloadContract = React.useCallback(() => {
    const scope = getCurrentUser()?.role === "ADMIN" ? undefined : "tenant";
    void apiClient.contracts
      .getMyContracts(scope)
      .then((items) => {
        const found = items.find((item) => item.id === contractId);
        if (!found) return;
        setContract(found);
        setIsSigned(Boolean(found.tenantSignedAt));
        setSignatureTimestamp(
          found.tenantSignedAt ? new Date(found.tenantSignedAt).toLocaleString("vi-VN") : null,
        );
        setLoadError(null);
      })
      .catch((error) =>
        setLoadError(error instanceof Error ? error.message : "Không tải được hợp đồng."),
      );
  }, [contractId]);

  async function handleSignContract() {
    if (!contract || !isPrimaryTenant || cannotSign) return;
    setSigning(true);
    setLoadError(null);
    try {
      const updated = await apiClient.contracts.sign(contract.id);
      setContract(updated);
      setIsSigned(Boolean(updated.tenantSignedAt));
      setSignatureTimestamp(
        updated.tenantSignedAt
          ? new Date(updated.tenantSignedAt).toLocaleString("vi-VN")
          : new Date().toLocaleString("vi-VN"),
      );
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Không thể ký hợp đồng.");
    } finally {
      setSigning(false);
    }
  }

  function handlePrint() {
    if (typeof window !== "undefined") {
      window.print();
    }
  }

  async function handleDownloadPdf() {
    if (!contract || downloadingPdf) return;
    setDownloadingPdf(true);
    setLoadError(null);
    try {
      await downloadContractPdf(contract);
    } catch (error) {
      setLoadError(
        error instanceof Error ? error.message : "Không thể tạo file PDF hợp đồng.",
      );
    } finally {
      setDownloadingPdf(false);
    }
  }

  return (
    <div className="space-y-6">
      {loadError && <p className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">{loadError}</p>}
      {isAdminObserver && (
        <div className="p-3.5 rounded-[12px] bg-amber-50 border border-amber-200 flex items-center gap-2.5 text-[13px] text-amber-900 font-medium shadow-xs">
          <ShieldCheck className="size-5 text-amber-600 shrink-0" />
          <span>
            <strong>Chế độ Quản trị viên (Chỉ xem):</strong> Bạn đang xem hợp đồng của người dùng với quyền Quản trị viên. Toàn bộ thao tác ký số, chỉnh sửa hoặc gửi yêu cầu đều bị vô hiệu hóa.
          </span>
        </div>
      )}
      {/* =======================================================================
          1. HEADER & ACTION TOOLBAR (Figma Node 44:65135)
      ======================================================================== */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <nav className="flex items-center gap-1.5 text-[12px] text-[#74817b]">
            <Link href="/" className="hover:text-[#15594f]">
              Trang chủ
            </Link>
            <span>/</span>
            <Link href="/tenant/rental-requests" className="hover:text-[#15594f]">
              Hợp đồng
            </Link>
            <span>/</span>
            <span className="text-[#203c37] font-medium">{contract?.id ?? contractId}</span>
          </nav>
          <div className="flex items-center gap-3 pt-0.5">
            <h1 className="text-2xl font-bold text-[#203c37] tracking-tight">
              Hợp đồng thuê phòng điện tử
            </h1>
            {contract?.status === "TERMINATED" || (contract?.status as string) === "CANCELLED" ? (
              <Badge variant="error" size="md">
                ĐÃ CHẤM DỨT
              </Badge>
            ) : contract?.status === "EXPIRED" ? (
              <Badge variant="warning" size="md">
                ĐÃ HẾT HẠN
              </Badge>
            ) : contract?.status === "SUSPENDED" ? (
              <Badge variant="error" size="md">
                TẠM ĐÌNH CHỈ (CHỜ KHÁNG CÁO)
              </Badge>
            ) : isSigned ? (
              <Badge variant="success" size="md">
                ĐANG CÓ HIỆU LỰC
              </Badge>
            ) : (
              <Badge variant="warning" size="md">
                CHỜ KHÁCH THUÊ KÝ SỐ
              </Badge>
            )}
          </div>
          {contract?.status === "SUSPENDED" && (
            <div className="mt-2 p-3.5 rounded-[10px] bg-red-50 border border-red-200 text-red-900 space-y-1">
              <div className="flex items-center gap-2 font-bold text-[13px]">
                <AlertTriangle className="size-4 text-red-600" />
                <span>Hợp đồng đang tạm đình chỉ (Người thuê bị khóa tài khoản & chờ kháng cáo)</span>
              </div>
              <p className="text-[12px] text-red-700">
                {contract.suspendedReason || "Tài khoản của người thuê chính đã bị khóa. Toàn bộ thao tác và bổ sung người ở ghép bị ngưng lại cho đến khi kháng cáo thành công hoặc thanh lý hợp đồng."}
              </p>
            </div>
          )}
          <p className="text-[13px] text-[#74817b]">
            Văn bản pháp lý điện tử có giá trị ràng buộc quyền và nghĩa vụ hai bên theo quy định pháp luật
          </p>
          <div className="mt-3 grid grid-cols-1 gap-2 text-[13px] text-[#203c37] sm:grid-cols-3">
            <div className="rounded-[8px] border border-[#d2e4d7] bg-[#eaf2ed] px-3 py-2">
              <span className="block text-[11px] text-[#74817b]">Nhà trọ / cơ sở</span>
              <strong>{property?.name ?? "Chưa cập nhật"}</strong>
            </div>
            <div className="rounded-[8px] border border-[#d2e4d7] bg-[#eaf2ed] px-3 py-2 flex items-center justify-between">
              <div>
                <span className="block text-[11px] text-[#74817b]">Số phòng</span>
                <strong>Phòng {room?.roomNumber ?? "Chưa cập nhật"}</strong>
              </div>
              {(room?.id ?? contract?.roomId) && (
                <Link
                  href={`/rooms/${room?.id ?? contract?.roomId}`}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#15594f] hover:underline"
                  target="_blank"
                >
                  Xem phòng <ExternalLink className="size-3" />
                </Link>
              )}
            </div>
            <div className="rounded-[8px] border border-[#d2e4d7] bg-[#eaf2ed] px-3 py-2 sm:col-span-1">
              <span className="block text-[11px] text-[#74817b]">Địa chỉ</span>
              <strong className="truncate block" title={property?.address}>{property?.address ?? "Chưa cập nhật"}</strong>
            </div>
          </div>
        </div>

        {/* Print / Download PDF Toolbar */}
        <div className="flex items-center gap-2.5 print:hidden">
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
            disabled={!contract || downloadingPdf}
            loading={downloadingPdf}
            onClick={() => void handleDownloadPdf()}
            leftIcon={<Download className="size-4 text-[#15594f]" />}
            className="font-medium bg-white"
          >
            Tải bản PDF
          </Button>
        </div>
      </div>

      {isRoommate && (
        <div className="rounded-[12px] border border-[#a2c8b8] bg-[#f0f8f4] p-4 flex items-start gap-3 shadow-xs">
          <Info className="size-5 text-[#15594f] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h4 className="text-[14px] font-bold text-[#15594f]">
              Bạn đang xem hợp đồng với tư cách Bạn ở ghép
            </h4>
            <p className="text-[13px] text-[#203c37] leading-relaxed">
              Hợp đồng này được xác lập giữa Bên thuê chính (người đầu tiên thuê phòng): <strong>{tenantName}</strong> và Chủ nhà: <strong>{landlordName}</strong>. Bạn đã được liên kết thông tin phòng trọ, danh sách thành viên cư trú, hợp đồng và hoá đơn liên quan.
            </p>
          </div>
        </div>
      )}

      {contract && (
        <ContractLifecyclePanel
          contract={contract}
          role="TENANT"
          currentUserId={currentUser?.id ?? ""}
          onChanged={reloadContract}
        />
      )}

      {/* =======================================================================
          2. TWO-COLUMN CONTRACT VIEWER (Figma Node 44:65148)
      ======================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* -------------------------------------------------------------------
            LEFT COLUMN: TABLE OF CONTENTS & CONTRACT METADATA (250px)
        -------------------------------------------------------------------- */}
        <aside className="lg:col-span-4 xl:col-span-3 space-y-5 print:hidden">
          {/* Table of Contents */}
          <div className="bg-white p-5 rounded-[14px] border border-[#e2e7e1] shadow-xs space-y-3">
            <h3 className="text-[14px] font-bold text-[#203c37] border-b border-[#e2e7e1] pb-2">
              Mục lục văn bản
            </h3>
            <nav className="space-y-1.5 text-[12px] text-[#74817b]">
              <a href="#parties" className="block hover:text-[#15594f] py-1">
                1. Thông tin các bên ký kết
              </a>
              <a href="#article1" className="block hover:text-[#15594f] py-1">
                2. Điều 1: Đối tượng thuê
              </a>
              <a href="#article2" className="block hover:text-[#15594f] py-1">
                3. Điều 2: Thời hạn & Tiền thuê
              </a>
              <a href="#article3" className="block hover:text-[#15594f] py-1">
                4. Điều 3: Tiền đặt cọc giữ phòng
              </a>
              <a href="#article4" className="block hover:text-[#15594f] py-1">
                5. Điều 4: Quyền & Nghĩa vụ Bên A
              </a>
              <a href="#article5" className="block hover:text-[#15594f] py-1">
                6. Điều 5: Quyền & Nghĩa vụ Bên B
              </a>
              <a href="#article6" className="block hover:text-[#15594f] py-1">
                7. Điều 6: Điều khoản chung
              </a>
              <a href="#signatures" className="block hover:text-[#15594f] py-1 font-semibold text-[#15594f]">
                8. Chữ ký số các bên ↗
              </a>
            </nav>
          </div>

          {/* Metadata Card */}
          <div className="bg-white p-5 rounded-[14px] border border-[#e2e7e1] shadow-xs space-y-3 text-[12px]">
            <h3 className="text-[13px] font-bold text-[#203c37] border-b border-[#e2e7e1] pb-2">
              Thông tin tóm tắt
            </h3>
            <div className="divide-y divide-[#e2e7e1] space-y-2">
              <div className="pt-2 flex justify-between">
                <span className="text-[#74817b]">Mã hợp đồng:</span>
                <span className="font-bold text-[#203c37]">{contract?.id ?? contractId}</span>
              </div>
              <div className="pt-2 flex justify-between">
                <span className="text-[#74817b]">Ngày bắt đầu:</span>
                <span className="font-semibold text-[#203c37]">{contract ? new Date(contract.startDate).toLocaleDateString("vi-VN") : "—"}</span>
              </div>
              <div className="pt-2 flex justify-between">
                <span className="text-[#74817b]">Ngày kết thúc:</span>
                <span className="font-semibold text-[#203c37]">{contract?.endDate ? new Date(contract.endDate).toLocaleDateString("vi-VN") : "—"}</span>
              </div>
              <div className="pt-2 flex justify-between">
                <span className="text-[#74817b]">Tiền thuê phòng:</span>
                <span className="font-bold text-[#15594f]">{contract ? `${formatCurrency(contract.monthlyRent, { showUnit: false })} đ/tháng` : "—"}</span>
              </div>
              <div className="pt-2 flex justify-between">
                <span className="text-[#74817b]">Tiền đặt cọc:</span>
                <span className="font-bold text-[#203c37]">{contract ? `${formatCurrency(contract.depositPaid, { showUnit: false })} đ` : "—"}</span>
              </div>
            </div>

            {!isSigned && isPrimaryTenant && (
              <Button
                variant={cannotSign ? "outline" : "primary"}
                size="md"
                disabled={cannotSign}
                onClick={cannotSign ? undefined : handleSignContract}
                loading={signing}
                className={`w-full font-bold shadow-md mt-3 ${
                  cannotSign
                    ? "opacity-60 cursor-not-allowed bg-gray-100 text-gray-500 border-gray-300 pointer-events-none"
                    : ""
                }`}
                leftIcon={<FileCheck className="size-4" />}
              >
                {isTerminated
                  ? "Hợp đồng đã chấm dứt (Không thể ký)"
                  : isAdminObserver
                    ? "Chế độ Quản trị viên (Chỉ xem)"
                    : "Ký số hợp đồng ngay"}
              </Button>
            )}

            {isRoommate && (
              <div className="p-3 rounded-[8px] bg-[#f7f6f2] border border-[#e2e7e1] text-[12px] text-[#74817b] text-center mt-3">
                Hợp đồng đứng tên người thuê chính: <strong className="text-[#203c37]">{tenantName}</strong>
              </div>
            )}
          </div>

          {/* Legal Compliance Badge */}
          <div className="p-3.5 rounded-[12px] bg-[#f2ede3]/70 border border-[#e2e7e1] flex items-start gap-2.5 text-[12px] text-[#203c37]">
            <ShieldCheck className="size-4.5 text-[#15594f] shrink-0 mt-0.5" />
            <span>
              <strong>Chứng thư số pháp lý:</strong> Bản điện tử được chứng thực bởi 5K-Rental Manager và tuân thủ Luật Giao dịch điện tử số 20/2023/QH15.
            </span>
          </div>
        </aside>

        {/* -------------------------------------------------------------------
            RIGHT COLUMN: FORMAL LEGAL DOCUMENT SHEET (858px) (Figma Node 44:65178)
        -------------------------------------------------------------------- */}
        <div className="lg:col-span-8 xl:col-span-9">
          <ContractDocumentSheet
            contract={contract}
            contractId={contractId}
            isSigned={isSigned}
            signatureTimestamp={signatureTimestamp}
            isPrimaryTenant={isPrimaryTenant}
            cannotSign={cannotSign}
            signing={signing}
            onSignContract={handleSignContract}
            isTerminated={isTerminated}
            isAdminObserver={isAdminObserver}
          />
        </div>
      </div>
    </div>
  );
}

export default function TenantContractDetailPage() {
  return (
    <React.Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center p-8 text-center text-[#74817b]">
          Đang tải thông tin hợp đồng...
        </div>
      }
    >
      <TenantContractDetailContent />
    </React.Suspense>
  );
}
