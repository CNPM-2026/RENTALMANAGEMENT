"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  CalendarDays,
  Clock,
  User,
  Phone,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiClient, resolveMediaUrl } from "@/lib/api";
import { getCurrentUser } from "@/lib/auth";
import { Post } from "@/types/models";

const TIME_SLOTS = [
  "09:00 - 10:00",
  "10:30 - 11:30",
  "14:00 - 15:00",
  "16:00 - 17:00",
  "18:00 - 19:00",
];

function BookViewingContent() {
  const params = useParams();
  const router = useRouter();
  const roomId = (params?.id as string) || "room-ban-mai-1";

  // Selected Date & Time Slot
  const [today] = React.useState(() => new Date());
  const [viewMonth, setViewMonth] = React.useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1)
  );
  const [selectedDate, setSelectedDate] = React.useState<number>(() => new Date().getDate());
  const [selectedSlot, setSelectedSlot] = React.useState<string>("16:00 - 17:00");

  // Contact Info
  const [fullName, setFullName] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [note, setNote] = React.useState("");
  const [agreeTerms, setAgreeTerms] = React.useState(true);

  // Status
  const [loading, setLoading] = React.useState(false);
  const [success, setSuccess] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [roomPrice, setRoomPrice] = React.useState(0);
  const [post, setPost] = React.useState<Post | null>(null);

  React.useEffect(() => {
    // Điền sẵn thông tin người xem đã khai trong hồ sơ; vẫn cho sửa.
    const user = getCurrentUser();
    if (user) {
      queueMicrotask(() => {
        setFullName(user.fullName ?? "");
        setPhone(user.phone ?? "");
      });
    }

    void apiClient.posts.getById(roomId)
      .then((loadedPost) => {
        setPost(loadedPost);
        setRoomPrice(Number(loadedPost.room?.priceMonthly ?? loadedPost.price ?? 0));
      })
      .catch(() => {
        setPost(null);
        setRoomPrice(0);
      });
  }, [roomId]);

  const isCurrentMonth =
    viewMonth.getFullYear() === today.getFullYear() &&
    viewMonth.getMonth() === today.getMonth();

  const currentMonthName = viewMonth.toLocaleDateString("vi-VN", { month: "long", year: "numeric" });
  const firstDayOfWeek = new Date(viewMonth.getFullYear(), viewMonth.getMonth(), 1).getDay();
  const leadingEmptyDays = Array.from({ length: firstDayOfWeek }, (_, i) => i);
  const daysInMonth = Array.from(
    { length: new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 0).getDate() },
    (_, i) => i + 1
  );

  const handlePrevMonth = () => {
    if (isCurrentMonth) return;
    const prev = new Date(viewMonth.getFullYear(), viewMonth.getMonth() - 1, 1);
    setViewMonth(prev);
    if (prev.getFullYear() === today.getFullYear() && prev.getMonth() === today.getMonth()) {
      setSelectedDate((d) => Math.max(d, today.getDate()));
    } else {
      setSelectedDate(1);
    }
  };

  const handleNextMonth = () => {
    const next = new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 1);
    setViewMonth(next);
    setSelectedDate(1);
  };

  const isSlotAllowed = React.useCallback((slot: string, day = selectedDate) => {
    const [start] = slot.split(" - ");
    const [hours, minutes] = start.split(":").map(Number);
    const appointmentStart = new Date(viewMonth.getFullYear(), viewMonth.getMonth(), day, hours, minutes);
    return appointmentStart.getTime() >= today.getTime() + 60 * 60 * 1000;
  }, [today, viewMonth, selectedDate]);
  const availableSlots = TIME_SLOTS.filter((slot) => isSlotAllowed(slot));
  const activeSlot = isSlotAllowed(selectedSlot) ? selectedSlot : (availableSlots[0] ?? "");

  async function handleConfirmBooking(e: React.FormEvent) {
    e.preventDefault();
    if (!agreeTerms) {
      setErrorMsg("Vui lòng xác nhận cam kết đến đúng giờ hẹn.");
      return;
    }
    setErrorMsg(null);
    setLoading(true);

    try {
      if (!activeSlot || !isSlotAllowed(activeSlot)) {
        setErrorMsg("Vui lòng chọn khung giờ cách thời điểm hiện tại ít nhất 1 tiếng.");
        setLoading(false);
        return;
      }
      const formattedDate = `${viewMonth.getFullYear()}-${String(viewMonth.getMonth() + 1).padStart(2, "0")}-${String(selectedDate).padStart(2, "0")}T${activeSlot.split(" - ")[0]}:00`;

      const resolvedRoomId = post?.roomId || post?.room?.id;
      await apiClient.appointments.create({
        roomId: resolvedRoomId || roomId,
        postId: post?.id || roomId,
        appointmentTime: formattedDate,
        note: `Liên hệ: ${fullName} (${phone}) - ${note || "Xem phòng trực tiếp"}`,
      });

      setSuccess(true);
      setTimeout(() => {
        router.push("/tenant/appointments");
      }, 1500);
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : "Không thể tạo lịch hẹn. Vui lòng thử lại.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="w-full min-h-screen bg-[#f7f6f2] text-[#203c37] py-8 px-4 sm:px-6 lg:px-12">
      <div className="max-w-[1132px] mx-auto space-y-6">
        {/* =======================================================================
            1. BREADCRUMBS & PAGE HEADER (Figma Node 44:64350)
        ======================================================================== */}
        <div className="space-y-1">
          <nav className="flex items-center gap-1.5 text-[12px] text-[#74817b]">
            <Link href="/" className="hover:text-[#15594f]">
              Trang chủ
            </Link>
            <span>/</span>
            <Link href={`/rooms/${roomId}`} className="hover:text-[#15594f]">
              {post?.title ?? "Phòng thuê"}
            </Link>
            <span>/</span>
            <span className="text-[#203c37] font-medium">Đặt lịch xem phòng</span>
          </nav>

          <h1 className="text-2xl sm:text-3xl font-bold text-[#203c37] tracking-tight pt-1">
            Đặt lịch xem phòng trực tiếp
          </h1>
          <p className="text-[14px] text-[#74817b]">
            Chọn ngày và khung giờ thuận tiện nhất để chủ nhà sắp xếp đón tiếp bạn chu đáo
          </p>
        </div>

        {/* Success Alert */}
        {success && (
          <div className="p-4 rounded-[12px] bg-[#eaf2ed] border border-[#d2e4d7] flex items-center gap-3 text-[#15594f]">
            <CheckCircle2 className="size-5 shrink-0" />
            <div className="text-[13px]">
              <strong className="font-semibold block">Đặt lịch xem phòng thành công!</strong>
              Thông tin cuộc hẹn đã được chuyển đến chủ trọ. Đang chuyển hướng đến trang Quản lý lịch hẹn...
            </div>
          </div>
        )}

        {/* =======================================================================
            2. TWO-COLUMN BOOKING FORM (Figma Node 44:64357)
        ======================================================================== */}
        <form onSubmit={handleConfirmBooking} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* -------------------------------------------------------------------
              LEFT COLUMN: DATE & TIME PICKER, CONTACT INFO (758px)
          -------------------------------------------------------------------- */}
          <div className="lg:col-span-8 space-y-6">
            {/* Step 1: Select Date & Time Slots (Figma Node 44:64359) */}
            <div className="bg-white p-6 rounded-[14px] border border-[#e2e7e1] shadow-xs space-y-5">
              <div className="flex items-center justify-between border-b border-[#e2e7e1] pb-3">
                <div className="flex items-center gap-2">
                  <CalendarDays className="size-5 text-[#15594f]" />
                  <h2 className="text-[16px] font-bold text-[#203c37]">
                    1. Chọn ngày xem phòng
                  </h2>
                </div>
                <span className="text-[12px] font-semibold text-[#15594f]">
                  {currentMonthName}
                </span>
              </div>

              {/* Month Navigator */}
              <div className="flex items-center justify-between px-2">
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  disabled={isCurrentMonth}
                  aria-label="Tháng trước"
                  className={`size-8 rounded-[6px] flex items-center justify-center transition-colors ${
                    isCurrentMonth
                      ? "text-[#74817b]/35 cursor-not-allowed"
                      : "hover:bg-[#f7f6f2] text-[#74817b] hover:text-[#203c37] cursor-pointer"
                  }`}
                >
                  <ChevronLeft className="size-4" />
                </button>
                <span className="text-[14px] font-bold text-[#203c37] capitalize">
                  {currentMonthName}
                </span>
                <button
                  type="button"
                  onClick={handleNextMonth}
                  aria-label="Tháng sau"
                  className="size-8 rounded-[6px] hover:bg-[#f7f6f2] flex items-center justify-center text-[#74817b] hover:text-[#203c37] cursor-pointer transition-colors"
                >
                  <ChevronRight className="size-4" />
                </button>
              </div>

              {/* Day of Week Headers */}
              <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-[#74817b] uppercase">
                <span>CN</span>
                <span>T2</span>
                <span>T3</span>
                <span>T4</span>
                <span>T5</span>
                <span>T6</span>
                <span>T7</span>
              </div>

              {/* Day Cells Grid */}
              <div className="grid grid-cols-7 gap-1 text-center text-[13px]">
                {leadingEmptyDays.map((emptyIdx) => (
                  <div key={`empty-${emptyIdx}`} className="h-10" aria-hidden="true" />
                ))}
                {daysInMonth.map((day) => {
                  const isPast = isCurrentMonth && day < today.getDate();
                  const isSelected = day === selectedDate;
                  return (
                    <button
                      key={day}
                      type="button"
                      disabled={isPast}
                      onClick={() => setSelectedDate(day)}
                      className={`h-10 rounded-[8px] font-medium transition-colors cursor-pointer flex items-center justify-center ${
                        isSelected
                          ? "bg-[#15594f] text-white font-bold shadow-xs"
                          : isPast
                          ? "text-[#74817b]/40 cursor-not-allowed"
                          : "hover:bg-[#eaf2ed] text-[#203c37]"
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>

              {/* Step 2: Time Slot Selector (Figma Node 44:64469) */}
              <div className="pt-4 border-t border-[#e2e7e1] space-y-3">
                <div className="flex items-center gap-2">
                  <Clock className="size-4.5 text-[#15594f]" />
                  <h3 className="text-[14px] font-bold text-[#203c37]">
                    2. Chọn khung giờ hẹn
                  </h3>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {TIME_SLOTS.map((slot) => {
                    const isSelected = slot === activeSlot;
                    const isAllowed = isSlotAllowed(slot);
                    return (
                      <button
                        key={slot}
                        type="button"
                        disabled={!isAllowed}
                        onClick={() => setSelectedSlot(slot)}
                        className={`h-[42px] px-3 rounded-[8px] text-[13px] font-semibold border transition-all flex items-center justify-center ${
                          isSelected
                            ? "bg-[#15594f] text-white border-[#15594f] shadow-xs"
                            : isAllowed
                              ? "bg-[#f7f6f2] text-[#203c37] border-[#e2e7e1] hover:border-[#15594f]/50 cursor-pointer"
                              : "bg-[#f1f2ef] text-[#9aa59f] border-[#e2e7e1] cursor-not-allowed line-through"
                        }`}
                      >
                        {slot}
                      </button>
                    );
                  })}
                </div>
                <p className="text-[12px] text-[#74817b]">
                  Chỉ có thể đặt lịch trước tối thiểu 1 tiếng so với thời điểm hiện tại.
                </p>
              </div>
            </div>

            {/* Step 3: Contact Info & Notes (Figma Node 44:64478) */}
            <div className="bg-white p-6 rounded-[14px] border border-[#e2e7e1] shadow-xs space-y-4">
              <h2 className="text-[16px] font-bold text-[#203c37] border-b border-[#e2e7e1] pb-3">
                3. Thông tin người xem phòng
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Họ và tên người xem"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  leftIcon={<User className="size-4" />}
                />
                <Input
                  label="Số điện thoại liên hệ"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                  leftIcon={<Phone className="size-4" />}
                />
              </div>

              <div className="space-y-1.5 text-left">
                <label className="block text-[13px] font-medium text-[#203c37]">
                  Ghi chú cho chủ trọ (Tùy chọn)
                </label>
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  rows={3}
                  placeholder="VD: Tôi muốn xem thêm chỗ sạc xe điện và khu vực giặt phơi trên sân thượng..."
                  className="w-full p-3 bg-white border border-[#e2e7e1] rounded-[8px] text-[14px] text-[#203c37] placeholder:text-[#74817b] outline-none focus:border-[#15594f]"
                />
              </div>

              {/* Commitment Checkbox (Figma Node 44:64493) */}
              <div className="pt-2">
                <label className="flex items-start gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={agreeTerms}
                    onChange={(e) => setAgreeTerms(e.target.checked)}
                    className="size-4 accent-[#15594f] rounded-[4px] mt-0.5"
                  />
                  <span className="text-[13px] text-[#203c37] leading-relaxed">
                    Tôi cam kết sẽ đến đúng giờ hẹn. Trong trường hợp có việc bận đột xuất, tôi sẽ thông báo đổi lịch hoặc hủy hẹn trước ít nhất 2 tiếng.
                  </span>
                </label>
              </div>

              {errorMsg && (
                <p className="text-[13px] text-[#991b1b] font-medium">{errorMsg}</p>
              )}
            </div>
          </div>

          {/* -------------------------------------------------------------------
              RIGHT COLUMN: BOOKING SUMMARY CARD (350px) (Figma Node 44:64497)
          -------------------------------------------------------------------- */}
          <aside className="lg:col-span-4 sticky top-24 space-y-4">
            <div className="bg-white p-5 rounded-[16px] border border-[#e2e7e1] shadow-lg space-y-4">
              <h3 className="text-[15px] font-bold text-[#203c37] border-b border-[#e2e7e1] pb-2.5">
                Tóm tắt lịch xem phòng
              </h3>

              {/* Room Card Mini */}
              <div className="flex gap-3 items-center">
                <img
                  src={resolveMediaUrl(post?.images?.[0]?.imageUrl) ?? "/images/default-room.svg"}
                  alt={post?.title ?? "Phòng thuê"}
                  className="size-16 rounded-[8px] object-cover shrink-0"
                />
                <div className="min-w-0">
                  <h4 className="text-[13px] font-bold text-[#203c37] truncate">
                    {post?.title ?? "Phòng thuê"}
                  </h4>
                  <p className="text-[11px] text-[#74817b] truncate">
                    {post?.property?.address ?? "Chưa cập nhật địa chỉ"}
                  </p>
                  <p className="text-[12px] font-bold text-[#15594f] mt-0.5">
                    {new Intl.NumberFormat("vi-VN").format(roomPrice)} đ/tháng
                  </p>
                </div>
              </div>

              <div className="divide-y divide-[#e2e7e1] text-[13px]">
                <div className="py-2 flex justify-between">
                  <span className="text-[#74817b]">Ngày hẹn</span>
                  <span className="font-bold text-[#203c37]">
                    {new Date(viewMonth.getFullYear(), viewMonth.getMonth(), selectedDate).toLocaleDateString("vi-VN", {
                      weekday: "long",
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    })}
                  </span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="text-[#74817b]">Khung giờ</span>
                  <span className="font-bold text-[#15594f]">{activeSlot}</span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="text-[#74817b]">Người đón tiếp</span>
                  <span className="font-semibold text-[#203c37]">
                    {post?.author?.fullName
                      ? `${post.author.fullName} (Chủ trọ)`
                      : "Chủ trọ"}
                  </span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="text-[#74817b]">Hotline liên hệ</span>
                  <span className="font-semibold text-[#203c37]">
                    {post?.author?.phone ?? "Xem trong mục liên hệ"}
                  </span>
                </div>
              </div>

              {/* Submit Button */}
              <Button
                type="submit"
                variant="primary"
                size="lg"
                loading={loading}
                className="w-full font-bold h-[48px] shadow-md"
              >
                Xác nhận đặt lịch xem phòng
              </Button>

              <p className="text-[11px] text-center text-[#74817b]">
                Không thu bất kỳ khoản phí nào khi xem phòng
              </p>
            </div>

            {/* Safety Notice */}
            <div className="p-3.5 rounded-[12px] bg-[#f2ede3]/70 border border-[#e2e7e1] flex items-start gap-2.5 text-[12px] text-[#203c37]">
              <ShieldCheck className="size-4.5 text-[#15594f] shrink-0 mt-0.5" />
              <span>
                <strong>5K-Rental Manager bảo chứng:</strong> Địa chỉ phòng và số điện thoại chủ nhà đã qua thẩm định thực tế.
              </span>
            </div>
          </aside>
        </form>
      </div>
    </div>
  );
}

export default function BookViewingPage() {
  return (
    <React.Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center p-8 text-center text-[#74817b]">
          Đang tải thông tin đặt lịch...
        </div>
      }
    >
      <BookViewingContent />
    </React.Suspense>
  );
}
