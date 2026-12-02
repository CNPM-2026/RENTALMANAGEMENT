"use client";

import * as React from "react";
import Link from "next/link";
import { FileCheck, Mail, Phone, Users } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/utils";
import type { Contract } from "@/types/models";

interface ContractDocumentSheetProps {
  contract: Contract | null;
  contractId: string;
  isSigned: boolean;
  signatureTimestamp: string | null;
  isPrimaryTenant?: boolean;
  cannotSign?: boolean;
  signing?: boolean;
  onSignContract?: () => void;
  isTerminated?: boolean;
  isAdminObserver?: boolean;
}

/**
 * Văn bản hợp đồng thuê phòng điện tử đầy đủ dành cho cả hai bên (Bên A & Bên B).
 * Dùng chung cho trang chi tiết hợp đồng của Khách thuê và Chủ trọ.
 */
export function ContractDocumentSheet({
  contract,
  contractId,
  isSigned,
  signatureTimestamp,
  isPrimaryTenant = false,
  cannotSign = true,
  signing = false,
  onSignContract,
  isTerminated = false,
  isAdminObserver = false,
}: ContractDocumentSheetProps) {
  const landlord = contract?.room?.property?.landlord;
  const tenant = contract?.tenant;
  const property = contract?.room?.property;
  const room = contract?.room;
  const landlordName = landlord?.fullName ?? "Chủ trọ";
  const tenantName = tenant?.fullName ?? "Khách thuê";
  const contractTimestamp = contract?.createdAt
    ? new Date(contract.createdAt).toLocaleString("vi-VN")
    : "Chưa cập nhật";

  return (
    <main
      className="bg-white p-8 sm:p-12 rounded-[16px] border border-[#e2e7e1] shadow-lg space-y-8 leading-relaxed text-[#203c37]"
      style={{ fontFamily: '"Times New Roman", Times, serif' }}
    >
      {/* Document Legal Header */}
      <div className="text-center space-y-1">
        <p className="text-[13px] font-bold uppercase tracking-widest text-[#203c37]">
          CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
        </p>
        <p className="text-[12px] font-bold text-[#74817b]">
          Độc lập — Tự do — Hạnh phúc
        </p>
        <div className="w-24 h-0.5 bg-[#203c37] mx-auto mt-2" />
      </div>

      <div className="text-center space-y-1 pt-4">
        <h2 className="text-2xl sm:text-3xl font-extrabold uppercase tracking-tight text-[#15594f]">
          HỢP ĐỒNG THUÊ PHÒNG TRỌ & CĂN HỘ
        </h2>
        <p className="text-[12px] text-[#74817b] italic">
          Số: {contract?.id ?? "—"} • Lập ngày{" "}
          {contract ? new Date(contract.createdAt).toLocaleDateString("vi-VN") : "—"}
        </p>
      </div>

      {/* Parties Information */}
      <section
        id="parties"
        className="space-y-4 pt-4 border-t border-[#e2e7e1] text-[13px]"
      >
        <div className="space-y-1.5 p-4 rounded-[10px] bg-[#f7f6f2] border border-[#e2e7e1]">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-[#15594f] text-[14px]">
              BÊN A (BÊN CHO THUÊ - CHỦ TRỌ):
            </h3>
            <span className="text-[11px] font-semibold text-[#15594f] bg-[#eaf2ed] px-2 py-0.5 rounded">
              Chủ trọ / Đại diện
            </span>
          </div>
          <p>
            Họ và tên: <strong>{landlord?.fullName ?? "Chưa cập nhật"}</strong>
          </p>
          <p>
            Số điện thoại liên hệ:{" "}
            <strong>{landlord?.phone ?? "Chưa cập nhật"}</strong>
          </p>
          {landlord?.email && (
            <p>
              Email: <strong>{landlord.email}</strong>
            </p>
          )}
          <p>Địa chỉ: {property?.address ?? "Chưa cập nhật"}</p>
        </div>

        <div className="space-y-1.5 p-4 rounded-[10px] bg-[#f7f6f2] border border-[#e2e7e1]">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-[#15594f] text-[14px]">
              BÊN B (BÊN THUÊ CHÍNH - NGƯỜI ĐỨNG TÊN HỢP ĐỒNG):
            </h3>
            <span className="text-[11px] font-semibold text-[#15594f] bg-[#eaf2ed] px-2 py-0.5 rounded">
              Người thuê đầu tiên
            </span>
          </div>
          <p>
            Họ và tên: <strong>{tenant?.fullName ?? "Chưa cập nhật"}</strong>
          </p>
          <p>
            Số điện thoại liên hệ:{" "}
            <strong>{tenant?.phone ?? "Chưa cập nhật"}</strong>
          </p>
          {tenant?.email && (
            <p>
              Email: <strong>{tenant.email}</strong>
            </p>
          )}
          <p>
            Vai trò trong phòng:{" "}
            <strong>Người thuê chính (Chủ hợp đồng)</strong>
          </p>
        </div>
      </section>

      {/* Co-tenants / Roommates Section */}
      <section
        id="co-tenants"
        className="space-y-3 pt-4 border-t border-[#e2e7e1]"
      >
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-[15px] text-[#15594f] flex items-center gap-2">
            <Users className="size-4 text-[#15594f]" /> DANH SÁCH THÀNH VIÊN Ở CÙNG
            PHÒNG ({contract?.coTenants?.length ?? 1})
          </h3>
          {(room?.id ?? contract?.roomId) && (
            <Link
              href={`/rooms/${room?.id ?? contract?.roomId}`}
              className="text-[12px] font-semibold text-[#15594f] hover:underline inline-flex items-center gap-1 print:hidden"
            >
              Xem thông tin phòng &rarr;
            </Link>
          )}
        </div>
        <p className="text-[12px] text-[#74817b]">
          Các thành viên hiện đang cùng cư trú hợp pháp tại Phòng{" "}
          {room?.roomNumber ?? "—"} theo hợp đồng và khai báo cư trú:
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          {contract?.coTenants && contract.coTenants.length > 0 ? (
            contract.coTenants.map((member) => {
              const isBanned = member.isActive === false;
              return (
                <div
                  key={member.id}
                  className={`p-3.5 rounded-[10px] border flex items-start gap-3 transition-colors ${
                    isBanned
                      ? "bg-neutral-100/90 border-neutral-300 opacity-80"
                      : member.isPrimary
                        ? "bg-[#f4f8f5] border-[#b8dbc6]"
                        : "bg-white border-[#e2e7e1] hover:border-[#15594f]/40"
                  }`}
                >
                  <div className="size-11 rounded-full overflow-hidden bg-[#eaf2ed] shrink-0 border border-[#d2e4d7]">
                    <Avatar
                      src={member.avatarUrl ?? "/images/default-avatar.svg"}
                      alt={member.fullName}
                      className={`size-full object-cover ${isBanned ? "grayscale" : ""}`}
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`font-bold text-[14px] truncate ${
                          isBanned ? "text-neutral-500" : "text-[#203c37]"
                        }`}
                      >
                        {member.fullName}
                      </span>
                      {isBanned && (
                        <Badge variant="error" size="sm">
                          Bị ban
                        </Badge>
                      )}
                      {member.isOriginalPrimary ? (
                        <Badge variant="neutral" size="sm">
                          Chủ HĐ gốc
                        </Badge>
                      ) : member.isTemporaryPrimary ? (
                        <Badge variant="warning" size="sm">
                          Chủ HĐ tạm thời
                        </Badge>
                      ) : member.isPrimary ? (
                        <Badge
                          variant={isBanned ? "neutral" : "success"}
                          size="sm"
                        >
                          {isBanned ? "Chủ HĐ (Bị ban)" : "Người thuê chính"}
                        </Badge>
                      ) : (
                        <Badge variant="neutral" size="sm">
                          Bạn ở ghép
                        </Badge>
                      )}
                    </div>
                    <div className="text-[12px] text-[#74817b] space-y-0.5">
                      <p className="flex items-center gap-1.5 truncate">
                        <Phone className="size-3 text-[#15594f] shrink-0" />
                        <span>{member.phone || "Chưa có SĐT"}</span>
                      </p>
                      {member.email && (
                        <p className="flex items-center gap-1.5 truncate">
                          <Mail className="size-3 text-[#15594f] shrink-0" />
                          <span>{member.email}</span>
                        </p>
                      )}
                      {member.joinedAt && (
                        <p className="text-[11px] text-[#74817b]">
                          Vào ở từ:{" "}
                          {new Date(member.joinedAt).toLocaleDateString("vi-VN")}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="p-4 rounded-[10px] border border-[#e2e7e1] bg-[#f7f6f2] col-span-2 text-center text-[13px] text-[#74817b]">
              Chưa có bạn ở ghép nào được thêm vào phòng này.
            </div>
          )}
        </div>
      </section>

      {/* Terms Articles */}
      <div className="space-y-6 text-[13.5px] leading-relaxed text-[#203c37]">
        <section id="article1" className="space-y-2">
          <h3 className="font-bold text-[15px] text-[#15594f]">
            ĐIỀU 1: ĐỐI TƯỢNG VÀ MỤC ĐÍCH THUÊ
          </h3>
          <p>
            1.1. Bên A đồng ý cho Bên B thuê căn phòng số{" "}
            <strong>{room?.roomNumber ?? contract?.roomId ?? "Chưa cập nhật"}</strong>{" "}
            thuộc cơ sở <strong>{property?.name ?? "Chưa cập nhật"}</strong> tại địa
            chỉ: <strong>{property?.address ?? "Chưa cập nhật"}</strong>.
          </p>
          <p>
            1.2. Diện tích sử dụng riêng:{" "}
            <strong>{room?.area ?? "Chưa cập nhật"} m²</strong>. Hiện trạng bàn giao
            theo biên bản bàn giao thực tế.
          </p>
          <p>
            1.3. Mục đích thuê: Dùng làm nơi ở sinh hoạt văn minh, hợp pháp. Số lượng
            người ở tối đa là{" "}
            <strong>{String(room?.maxOccupants ?? 2).padStart(2, "0")} người</strong>.
          </p>
        </section>

        <section id="article2" className="space-y-2">
          <h3 className="font-bold text-[15px] text-[#15594f]">
            ĐIỀU 2: THỜI HẠN THUÊ VÀ GIÁ THUÊ
          </h3>
          <p>
            2.1. Thời hạn thuê bắt đầu từ ngày{" "}
            <strong>
              {contract ? new Date(contract.startDate).toLocaleDateString("vi-VN") : "—"}
            </strong>{" "}
            {contract?.endDate ? (
              <>
                đến hết ngày{" "}
                <strong>
                  {new Date(contract.endDate).toLocaleDateString("vi-VN")}
                </strong>
                .
              </>
            ) : (
              <>
                (Hợp đồng <strong>Vô thời hạn</strong>).
              </>
            )}
          </p>
          <p>
            2.2. Giá thuê phòng theo hợp đồng:{" "}
            <strong>
              {contract
                ? formatCurrency(contract.monthlyRent, { showUnit: false })
                : "—"}{" "}
              VNĐ / tháng
            </strong>
            .
          </p>
          <p>2.3. Chi phí dịch vụ sinh hoạt:</p>
          <ul className="list-disc pl-5 space-y-1">
            <li>
              Tiền điện:{" "}
              <strong>
                {room?.electricityRate != null
                  ? `${formatCurrency(Number(room.electricityRate), { showUnit: false })} VNĐ / kWh`
                  : "3.500 VNĐ / kWh (mặc định)"}
              </strong>{" "}
              (tính theo chỉ số công tơ riêng của phòng).
            </li>
            <li>
              Tiền nước:{" "}
              <strong>
                {room?.waterRate != null
                  ? `${formatCurrency(Number(room.waterRate), { showUnit: false })} VNĐ / ${room.waterBillingType === "BY_METER" ? "m³" : "người / tháng"}`
                  : `15.000 VNĐ / ${room?.waterBillingType === "BY_METER" ? "m³" : "người / tháng"} (mặc định)`}
              </strong>{" "}
              (
              {room?.waterBillingType === "BY_METER"
                ? "tính theo chỉ số đồng hồ nước riêng"
                : "tính theo số người ở đã xác minh"}
              ).
            </li>
            <li>
              Phí dịch vụ chung (Thang máy, rác, vệ sinh hành lang, chiếu sáng):{" "}
              <strong>
                {room?.serviceFee != null
                  ? `${formatCurrency(Number(room.serviceFee), { showUnit: false })} VNĐ / phòng / tháng`
                  : "0 VNĐ / phòng / tháng"}
              </strong>
              .
            </li>
            <li>
              Internet Wifi cáp quang:{" "}
              <strong>
                {room?.internetFee != null
                  ? `${formatCurrency(Number(room.internetFee), { showUnit: false })} VNĐ / phòng / tháng`
                  : "0 VNĐ / phòng / tháng"}
              </strong>
              .
            </li>
            <li>
              Phí giữ xe:{" "}
              <strong>
                {room?.parkingFee != null
                  ? `${formatCurrency(Number(room.parkingFee), { showUnit: false })} VNĐ / phòng / tháng`
                  : "0 VNĐ / phòng / tháng"}
              </strong>
              .
            </li>
          </ul>
          {contract?.terms && (
            <div className="mt-2 rounded-[8px] border border-[#e2e7e1] bg-[#f7f6f2] p-3 text-[13px]">
              <strong className="text-[#15594f] block mb-1">
                Thỏa thuận / Điều khoản bổ sung:
              </strong>
              <p className="whitespace-pre-line text-[#203c37]">{contract.terms}</p>
            </div>
          )}
          <p>
            2.4. Phương thức thanh toán: Thanh toán định kỳ hàng tháng từ ngày 01 đến
            ngày 05 qua mã QR VietQR hoặc chuyển khoản ngân hàng trên ứng dụng
            5K-Rental Manager.
          </p>
        </section>

        <section id="article3" className="space-y-2">
          <h3 className="font-bold text-[15px] text-[#15594f]">
            ĐIỀU 3: TIỀN ĐẶT CỌC GIỮ PHÒNG VÀ HOÀN CỌC
          </h3>
          <p>
            3.1. Bên B đặt cọc cho Bên A số tiền:{" "}
            <strong>
              {contract
                ? formatCurrency(contract.depositPaid, { showUnit: false })
                : "—"}{" "}
              VNĐ
            </strong>{" "}
            để bảo đảm thực hiện đúng các điều khoản hợp đồng.
          </p>
          <p>
            3.2. Tiền đặt cọc được giữ an toàn trên hệ thống đối soát của 5K-Rental
            Manager. Khi hợp đồng kết thúc đúng hạn, Bên A có trách nhiệm hoàn trả
            100% tiền cọc cho Bên B sau khi trừ các khoản chi phí điện, nước hoặc hư
            hại tài sản (nếu có do lỗi của Bên B).
          </p>
        </section>

        <section id="article4" className="space-y-2">
          <h3 className="font-bold text-[15px] text-[#15594f]">
            ĐIỀU 4: QUYỀN VÀ TRÁCH NHIỆM CỦA BÊN CHO THUÊ (BÊN A)
          </h3>
          <p>
            4.1. Bàn giao phòng và trang thiết bị theo hiện trạng cam kết vào ngày{" "}
            {contract ? new Date(contract.startDate).toLocaleDateString("vi-VN") : "—"}.
          </p>
          <p>
            4.2. Bảo đảm quyền sử dụng riêng tư, an toàn cho Bên B. Chịu trách nhiệm
            bảo trì, sửa chữa các hư hỏng kết cấu lớn và hệ thống cấp thoát nước,
            nguồn điện chung của tòa nhà.
          </p>
        </section>

        <section id="article5" className="space-y-2">
          <h3 className="font-bold text-[15px] text-[#15594f]">
            ĐIỀU 5: QUYỀN VÀ TRÁCH NHIỆM CỦA BÊN THUÊ (BÊN B)
          </h3>
          <p>
            5.1. Sử dụng phòng đúng mục đích cư trú văn minh; tuân thủ nghiêm ngặt các
            quy định về Phòng cháy chữa cháy (PCCC) và an ninh trật tự khu phố.
          </p>
          <p>
            5.2. Giữ gìn vệ sinh chung, không gây ồn ào sau 23h00 đêm; không tự ý thay
            đổi kết cấu xây dựng của căn phòng khi chưa có sự đồng ý bằng văn bản của
            Bên A.
          </p>
        </section>

        <section id="article6" className="space-y-2">
          <h3 className="font-bold text-[15px] text-[#15594f]">
            ĐIỀU 6: ĐIỀU KHOẢN CHUNG & HIỆU LỰC
          </h3>
          <p>
            6.1. Hợp đồng điện tử này có giá trị pháp lý ràng buộc kể từ thời điểm cả
            hai bên hoàn tất việc ký số xác thực.
          </p>
          <p>
            6.2. Mọi tranh chấp phát sinh trong quá trình thực hiện hợp đồng sẽ được ưu
            tiên hòa giải qua Trung tâm hỗ trợ 5K-Rental Manager. Nếu không hòa giải
            được, vụ việc sẽ được đưa ra Tòa án nhân dân có thẩm quyền tại TP. Hồ Chí
            Minh để giải quyết.
          </p>
        </section>
      </div>

      {/* Digital Signatures Block */}
      <section id="signatures" className="pt-8 border-t-2 border-[#e2e7e1]">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 text-center">
          {/* Landlord Signature */}
          <div className="space-y-3 p-4 rounded-[12px] bg-[#f7f6f2] border border-[#e2e7e1]">
            <p className="text-[13px] font-bold text-[#74817b] uppercase">
              ĐẠI DIỆN BÊN CHO THUÊ (BÊN A)
            </p>
            <div className="h-16 flex items-center justify-center">
              <div className="p-2 rounded-[8px] bg-white border border-[#15594f]/30 inline-block text-left shadow-xs">
                <p className="text-[12px] font-bold text-[#15594f]">
                  ✓ ĐÃ KÝ SỐ ĐIỆN TỬ
                </p>
                <p className="text-[10px] text-[#74817b]">
                  Chủ trọ: {landlordName}
                </p>
                <p className="text-[9px] text-[#74817b]">
                  Thời gian:{" "}
                  {contract?.landlordSignedAt
                    ? new Date(contract.landlordSignedAt).toLocaleString("vi-VN")
                    : contractTimestamp}
                </p>
              </div>
            </div>
            <p className="text-[14px] font-bold text-[#203c37]">
              {landlordName}
            </p>
          </div>

          {/* Tenant Signature */}
          <div className="space-y-3 p-4 rounded-[12px] bg-[#f7f6f2] border border-[#e2e7e1]">
            <p className="text-[13px] font-bold text-[#74817b] uppercase">
              ĐẠI DIỆN BÊN THUÊ (BÊN B)
            </p>
            <div className="h-16 flex items-center justify-center">
              {isSigned ? (
                <div className="p-2 rounded-[8px] bg-[#eaf2ed] border border-[#15594f] inline-block text-left shadow-xs animate-in zoom-in-95 duration-200">
                  <p className="text-[12px] font-bold text-[#15594f]">
                    ✓ ĐÃ KÝ SỐ ĐIỆN TỬ
                  </p>
                  <p className="text-[10px] text-[#74817b]">
                    Khách thuê: {tenantName}
                  </p>
                  <p className="text-[9px] text-[#74817b]">
                    Thời gian: {signatureTimestamp ?? contractTimestamp}
                  </p>
                </div>
              ) : isPrimaryTenant && !cannotSign && onSignContract ? (
                <Button
                  variant="primary"
                  size="sm"
                  disabled={signing}
                  onClick={onSignContract}
                  loading={signing}
                  className="font-bold shadow-xs"
                  leftIcon={<FileCheck className="size-4" />}
                >
                  Bấm để ký số điện tử
                </Button>
              ) : (
                <p className="text-[12px] text-[#74817b]">
                  {isTerminated
                    ? "Hợp đồng đã chấm dứt"
                    : isAdminObserver
                      ? "Chế độ chỉ xem"
                      : "Chờ người thuê chính ký số"}
                </p>
              )}
            </div>
            <p className="text-[14px] font-bold text-[#203c37]">{tenantName}</p>
          </div>
        </div>

        <p className="text-[11px] text-center text-[#74817b] italic pt-6">
          Văn bản được tạo và lưu trữ bảo mật trên hệ thống 5K-Rental Manager (Mã
          hợp đồng: {contract?.id ?? contractId})
        </p>
      </section>
    </main>
  );
}
