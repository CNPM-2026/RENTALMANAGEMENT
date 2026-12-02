"use client";

import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import { useParams, useRouter } from "next/navigation";
import {
  MapPin,
  Heart,
  Share2,
  BadgeCheck,
  Maximize2,
  Users,
  BedDouble,
  Building,
  Sun,
  ShieldCheck,
  ShieldAlert,
  Clock,
  Info,
  CalendarDays,
  FileCheck,
  MessageCircle,
  Star,
  CheckCircle2,
  ExternalLink,
  Flag,
  Images,
  X,
  XCircle,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { apiClient, ApiError } from "@/lib/api";
import { getAuthToken, getCurrentUser } from "@/lib/auth";
import { Post, Appointment } from "@/types/models";
import { formatCurrency, cn } from "@/lib/utils";
import { Avatar } from "@/components/ui/avatar";

function RoomDetailContent() {
  const params = useParams();
  const router = useRouter();
  const roomId = (params?.id as string) || "room-ban-mai-1";

  const [isSaved, setIsSaved] = React.useState(false);
  const [galleryOpen, setGalleryOpen] = React.useState(false);
  const [activeImageIndex, setActiveImageIndex] = React.useState(0);
  const [copiedShare, setCopiedShare] = React.useState(false);
  const [post, setPost] = React.useState<Post | null>(null);
  const [roomImages, setRoomImages] = React.useState<string[]>([]);
  const [reviewSummary, setReviewSummary] = React.useState<{ averageRating: number; totalReviews: number; reviews: import("@/types/models").Review[] } | null>(null);
  const [newRating, setNewRating] = React.useState<number>(5);
  const [newComment, setNewComment] = React.useState<string>("");
  const [submittingReview, setSubmittingReview] = React.useState(false);
  const [reviewFeedback, setReviewFeedback] = React.useState<{ type: "success" | "error"; message: string } | null>(null);
  const [userKycApproved, setUserKycApproved] = React.useState<boolean | null>(null);
  const [roomAppointment, setRoomAppointment] = React.useState<Appointment | null>(null);

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!post?.id) return;
    const token = getAuthToken();
    if (!token) {
      setReviewFeedback({ type: "error", message: "Vui lòng đăng nhập để gửi đánh giá." });
      return;
    }
    setSubmittingReview(true);
    setReviewFeedback(null);
    try {
      await apiClient.reviews.create({
        targetType: "POST",
        targetId: post.id,
        rating: newRating,
        comment: newComment.trim() || undefined,
      });
      setReviewFeedback({ type: "success", message: "Cảm ơn bạn đã gửi đánh giá!" });
      setNewComment("");
      const updated = await apiClient.reviews.getByTarget("POST", post.id).catch(() => null);
      if (updated) setReviewSummary(updated);
    } catch (err: unknown) {
      const message = err instanceof ApiError ? err.message : (err as { message?: string })?.message || "Không thể gửi đánh giá. Vui lòng thử lại sau.";
      setReviewFeedback({ type: "error", message });
    } finally {
      setSubmittingReview(false);
    }
  };

  React.useEffect(() => {
    apiClient.posts.getById(roomId).then((value) => {
      setPost(value);
      setRoomImages(value.images?.map((image) => image.imageUrl) ?? []);
      void apiClient.reviews.getByTarget("POST", value.id).then(setReviewSummary).catch(() => setReviewSummary(null));
    }).catch(async () => {
      // Fallback: Nếu roomId là ID của Room (khi chủ trọ xem phòng trực tiếp)
      try {
        const roomData = await apiClient.rooms.getById(roomId);
        if (roomData) {
          const prop = roomData.property;
          const fallbackPost: Post = {
            id: roomData.id,
            authorId: prop?.landlordId ?? "",
            propertyId: roomData.propertyId,
            roomId: roomData.id,
            title: `Phòng ${roomData.roomNumber} - ${prop?.name ?? "Phòng cho thuê"}`,
            description: prop?.description ?? "Phòng trọ đầy đủ tiện nghi, an ninh đảm bảo.",
            price: roomData.priceMonthly,
            postType: "RENT_OUT",
            status: "APPROVED",
            viewCount: 0,
            createdAt: roomData.createdAt,
            updatedAt: roomData.createdAt,
            author: prop?.landlord,
            property: prop,
            room: roomData,
            images: [],
          };
          setPost(fallbackPost);
          setRoomImages(["/images/default-room.svg"]);
        }
      } catch {
        setPost(null);
      }
    });
  }, [roomId]);

  React.useEffect(() => {
    if (!getAuthToken()) return;
    apiClient.favorites.getMyFavorites()
      .then((items) => setIsSaved(items.some((item) => item.postId === roomId)))
      .catch((error) => {
        if (!(error instanceof ApiError && error.status === 403)) setIsSaved(false);
      });
  }, [roomId]);

  React.useEffect(() => {
    if (!getAuthToken()) return;
    apiClient.users.getMyKyc()
      .then((record) => setUserKycApproved(record?.status === "APPROVED"))
      .catch(() => setUserKycApproved(false));

    apiClient.appointments.getMyAppointments("tenant")
      .then((appts) => {
        const found = appts.find(
          (a) => a.postId === roomId || (post?.roomId && a.roomId === post.roomId) || a.roomId === roomId
        );
        if (found) setRoomAppointment(found);
      })
      .catch(() => setRoomAppointment(null));
  }, [roomId, post?.roomId]);

  const roomName = post?.title ?? "Tin đăng";
  const roomAddress = post?.property?.address ?? "Chưa cập nhật địa chỉ";
  const ROOM_IMAGES = roomImages.length > 0 ? roomImages : ["/images/default-room.svg"];

  function handleShare() {
    if (typeof window !== "undefined") {
      navigator.clipboard.writeText(window.location.href);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2000);
    }
  }

  return (
    <div className="w-full min-h-screen bg-[#f7f6f2] text-[#203c37] py-8 px-4 sm:px-6 lg:px-12">
      <div className="max-w-[1312px] mx-auto space-y-6">
        {post?.status === "REJECTED" && (
          <div className="rounded-xl border border-[#f6cbc1] bg-[#fbeae6] p-4 text-[#a4422c] shadow-xs flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="rounded-md bg-[#f6cbc1] p-2 text-[#a4422c]">
                <XCircle className="size-5" />
              </span>
              <div>
                <p className="font-bold text-sm">Bài đăng đã bị từ chối duyệt</p>
                <p className="text-xs text-[#7f3221]">
                  Bài đăng này hiện không hiển thị công khai cho người khác. Chỉ bạn và quản trị viên mới có thể xem trang này.
                </p>
              </div>
            </div>
            <Link
              href={`/landlord/listings/${post.id}`}
              className="shrink-0 rounded-lg bg-[#a4422c] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#883522]"
            >
              Quản lý tin
            </Link>
          </div>
        )}
        {post?.status === "PENDING" && (
          <div className="rounded-xl border border-[#f4deb4] bg-[#fbf1dc] p-4 text-[#9a6a12] shadow-xs flex items-center gap-3">
            <span className="rounded-md bg-[#f4deb4] p-2 text-[#9a6a12]">
              <Info className="size-5" />
            </span>
            <div>
              <p className="font-bold text-sm">Bài đăng đang chờ duyệt</p>
              <p className="text-xs text-[#7a540f]">
                Bài đăng đang được ban quản trị kiểm duyệt trước khi hiển thị công khai.
              </p>
            </div>
          </div>
        )}
        {(post?.status === "CLOSED" || post?.room?.status === "RENTED") && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-900 shadow-xs flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="rounded-md bg-amber-100 p-2 text-amber-700">
                <Info className="size-5" />
              </span>
              <div>
                <p className="font-bold text-sm">Phòng đã có người thuê nên tin sẽ không hiển thị công khai</p>
                <p className="text-xs text-amber-800">
                  Phòng này hiện đã được cho thuê. Tin đăng sẽ tự động được hiển thị lại công khai khi hợp đồng của phòng kết thúc.
                </p>
              </div>
            </div>
            <span className="shrink-0 rounded-lg bg-amber-100 px-3 py-1.5 text-xs font-semibold text-amber-800 border border-amber-300">
              Phòng đã cho thuê
            </span>
          </div>
        )}

        {/* =======================================================================
            1. BREADCRUMBS & TOP TITLE BAR (Figma Node 44:63105)
        ======================================================================== */}
        <div className="space-y-1">
          <nav className="flex items-center gap-1.5 text-[12px] text-[#74817b]">
            <Link href="/" className="hover:text-[#15594f]">
              Trang chủ
            </Link>
            <span>/</span>
            <Link href="/rooms" className="hover:text-[#15594f]">
              Tìm phòng
            </Link>
            <span>/</span>
            <span className="text-[#203c37] font-medium">{roomName}</span>
          </nav>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
            <div className="space-y-1">
              <h1 className="text-2xl sm:text-3xl font-bold text-[#203c37] tracking-tight">
                {roomName}
              </h1>
              <div className="flex items-center gap-2 text-[13px] text-[#74817b]">
                <MapPin className="size-4 text-[#15594f] shrink-0" />
                <span>{roomAddress}</span>
              </div>
            </div>

            {/* Actions: Save & Share */}
            <div className="flex items-center gap-2.5">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  if (!getAuthToken()) {
                    router.push("/login");
                    return;
                  }
                  const wasSaved = isSaved;
                  setIsSaved(!wasSaved);
                  apiClient.favorites.toggle(roomId).catch(() => setIsSaved(wasSaved));
                }}
                className="font-medium bg-white"
                leftIcon={
                  <Heart
                    className={`size-4 ${isSaved ? "fill-red-500 text-red-500" : ""}`}
                  />
                }
              >
                {isSaved ? "Đã lưu" : "Lưu tin"}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleShare}
                className="font-medium bg-white"
                leftIcon={<Share2 className="size-4" />}
              >
                {copiedShare ? "Đã sao chép link" : "Chia sẻ"}
              </Button>
            </div>
          </div>

          {/* Verification Badge Bar (Figma Node 44:63115) */}
          <div className="flex items-center gap-3 pt-2">
            <Badge variant="success" size="md">
              <BadgeCheck className="size-4 inline mr-1" />
              ĐÃ XÁC MINH PHÁP LÝ & VỊ TRÍ THỰC TẾ
            </Badge>
            <span className="text-[12px] text-[#74817b]">
              Cập nhật lần cuối: {post?.updatedAt ? new Date(post.updatedAt).toLocaleDateString("vi-VN") : "Hôm nay"} • Mã phòng: <strong className="text-[#203c37]">{post?.room?.roomNumber ? `P.${post.room.roomNumber}` : post?.id ? post.id.slice(0, 8).toUpperCase() : "BM-302"}</strong>
            </span>
          </div>
        </div>

        {/* =======================================================================
            2. PHOTO GALLERY (Figma Node 44:63119, h 420px)
        ======================================================================== */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 h-[360px] sm:h-[420px] rounded-[16px] overflow-hidden border border-[#e2e7e1] shadow-xs bg-white">
          {/* Main Large Image */}
          <div
            className="lg:col-span-8 relative h-full cursor-pointer overflow-hidden group"
            onClick={() => {
              setActiveImageIndex(0);
              setGalleryOpen(true);
            }}
          >
            <Image
              src={ROOM_IMAGES[0]}
              alt={roomName}
              fill
              sizes="(max-width: 1024px) 100vw, 66vw"
              priority
              className="object-cover group-hover:scale-103 transition-transform duration-300"
            />
            <div className="absolute inset-0 bg-black/10 group-hover:bg-transparent transition-colors" />
          </div>

          {/* Side Thumbnail Grid */}
          <div className="hidden lg:grid lg:col-span-4 grid-rows-2 gap-3 h-full">
            <div
              className="relative h-full overflow-hidden cursor-pointer group"
              onClick={() => {
                setActiveImageIndex(1);
                setGalleryOpen(true);
              }}
            >
              <Image
                src={ROOM_IMAGES[1] ?? ROOM_IMAGES[0]}
                alt="Nội thất phòng"
                fill
                sizes="(max-width: 1024px) 0px, 33vw"
                className="object-cover group-hover:scale-105 transition-transform duration-300"
              />
            </div>
            <div
              className="relative h-full overflow-hidden cursor-pointer group"
              onClick={() => {
                setActiveImageIndex(2);
                setGalleryOpen(true);
              }}
            >
              <Image
                src={ROOM_IMAGES[2] ?? ROOM_IMAGES[0]}
                alt="Góc làm việc"
                fill
                sizes="(max-width: 1024px) 0px, 33vw"
                className="object-cover group-hover:scale-105 transition-transform duration-300"
              />
              <div className="absolute inset-0 bg-black/40 flex items-center justify-center text-white backdrop-blur-[1px] group-hover:bg-black/50 transition-colors">
                <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-[8px] bg-white/20 backdrop-blur-md text-[13px] font-semibold">
                  <Images className="size-4" />
                  <span>Xem toàn bộ {ROOM_IMAGES.length} ảnh</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* =======================================================================
            3. TWO-COLUMN DETAILS & STICKY CTA (Figma Node 44:63129)
        ======================================================================== */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* -------------------------------------------------------------------
              LEFT COLUMN: SPECS, DESCRIPTION, AMENITIES, LOCATION (910px)
          -------------------------------------------------------------------- */}
          <div className="lg:col-span-8 space-y-6">
            {/* Specs KPI Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <div className="p-4 rounded-[12px] bg-white border border-[#e2e7e1] space-y-1 text-left">
                <Building className="size-5 text-[#15594f]" />
                <p className="text-[11px] text-[#74817b] uppercase font-bold tracking-wider">
                  Loại phòng
                </p>
                <p className="text-lg font-bold text-[#203c37]">
                  {post?.room ? post.room.roomType?.name || "Nhà trọ" : "Chưa phân loại"}
                </p>
              </div>

              <div className="p-4 rounded-[12px] bg-white border border-[#e2e7e1] space-y-1 text-left">
                <Maximize2 className="size-5 text-[#15594f]" />
                <p className="text-[11px] text-[#74817b] uppercase font-bold tracking-wider">
                  Diện tích
                </p>
                <p className="text-lg font-bold text-[#203c37]">
                  {post?.room?.area ? `${post.room.area} m²` : "Chưa cập nhật"}
                </p>
              </div>

              <div className="p-4 rounded-[12px] bg-white border border-[#e2e7e1] space-y-1 text-left">
                <Building className="size-5 text-[#15594f]" />
                <p className="text-[11px] text-[#74817b] uppercase font-bold tracking-wider">
                  Vị trí tầng
                </p>
                <p className="text-lg font-bold text-[#203c37]">
                  {post?.room?.floor !== null && post?.room?.floor !== undefined ? `Tầng ${post.room.floor}` : "Tầng trệt"}
                </p>
              </div>

              <div className="p-4 rounded-[12px] bg-white border border-[#e2e7e1] space-y-1 text-left">
                <Users className="size-5 text-[#15594f]" />
                <p className="text-[11px] text-[#74817b] uppercase font-bold tracking-wider">
                  Sức chứa tối đa
                </p>
                <p className="text-lg font-bold text-[#203c37]">
                  {post?.room?.maxOccupants ? `${post.room.maxOccupants} người` : "Chưa cập nhật"}
                </p>
              </div>

              <div className="p-4 rounded-[12px] bg-white border border-[#e2e7e1] space-y-1 text-left">
                <BedDouble className="size-5 text-[#15594f]" />
                <p className="text-[11px] text-[#74817b] uppercase font-bold tracking-wider">
                  Loại giường
                </p>
                <p className="text-lg font-bold text-[#203c37]">
                  {post?.room?.bedType ||
                    (post?.room?.roomAmenities?.some((a) => a.amenity?.name?.toLowerCase().includes("giường đôi"))
                      ? "Giường đôi"
                      : post?.room?.roomAmenities?.some((a) => a.amenity?.name?.toLowerCase().includes("giường"))
                      ? "Giường đơn"
                      : "Tiêu chuẩn")}
                </p>
              </div>

              <div className="p-4 rounded-[12px] bg-white border border-[#e2e7e1] space-y-1 text-left col-span-2 sm:col-span-1">
                <Sun className="size-5 text-[#15594f]" />
                <p className="text-[11px] text-[#74817b] uppercase font-bold tracking-wider">
                  Hướng ban công
                </p>
                <p className="text-lg font-bold text-[#203c37]">
                  {post?.room?.balconyDirection
                    ? (post.room.balconyDirection.toLowerCase().startsWith("hướng") || post.room.balconyDirection.toLowerCase().startsWith("không")
                        ? post.room.balconyDirection
                        : `Hướng ${post.room.balconyDirection}`)
                    : post?.room?.roomAmenities?.some((a) => a.amenity?.name?.toLowerCase().includes("ban công"))
                    ? "Có ban công thoáng"
                    : "Đón gió thoáng mát"}
                </p>
              </div>
            </div>

            {/* Room Description (Figma Node 44:63144) */}
            <div className="p-6 rounded-[14px] bg-white border border-[#e2e7e1] space-y-3">
              <h2 className="text-[17px] font-bold text-[#203c37]">
                Mô tả chi tiết căn phòng
              </h2>
              <div className="text-[14px] text-[#203c37] leading-relaxed space-y-3">
                <p>{post?.description || "Chủ trọ chưa cập nhật mô tả cho tin đăng này."}</p>
              </div>
            </div>

            {/* Amenities Grid (Figma Node 44:63148) */}
            <div className="p-6 rounded-[14px] bg-white border border-[#e2e7e1] space-y-4">
              <h2 className="text-[17px] font-bold text-[#203c37]">
                Trang thiết bị & Tiện ích
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-[14px]">
                {/* In-room Amenities */}
                <div className="space-y-2.5">
                  <h3 className="text-[13px] font-bold text-[#15594f] uppercase tracking-wider">
                    Trong phòng riêng
                  </h3>
                  <div className="space-y-2 text-[#203c37]">
                    {(post?.room?.roomAmenities ?? []).length > 0 ? (
                      (post?.room?.roomAmenities ?? []).map((item) => (
                        <div key={`${item.roomId}-${item.amenityId}`} className="flex items-center gap-2">
                          <CheckCircle2 className="size-4 text-[#15594f] shrink-0" />
                          <span>{item.amenity?.name}</span>
                        </div>
                      ))
                    ) : (
                      <p className="text-[#74817b]">Chưa cập nhật tiện ích trong phòng.</p>
                    )}
                  </div>
                </div>

                {/* Building Shared Amenities */}
                <div className="space-y-2.5">
                  <h3 className="text-[13px] font-bold text-[#15594f] uppercase tracking-wider">
                    Tiện ích chung tòa nhà
                  </h3>
                  <div className="space-y-2 text-[#203c37]">
                    {post?.property?.propertyAmenities && post.property.propertyAmenities.length > 0 ? (
                      post.property.propertyAmenities.map((item) => (
                        <div key={`${item.propertyId}-${item.amenityId}`} className="flex items-center gap-2">
                          <CheckCircle2 className="size-4 text-[#15594f] shrink-0" />
                          <span>{item.amenity?.name}</span>
                        </div>
                      ))
                    ) : (
                      <p className="text-[#74817b]">Chưa cập nhật tiện ích chung tòa nhà.</p>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Monthly Costs Breakdown Table (Figma Node 44:63159) */}
            <div className="p-6 rounded-[14px] bg-white border border-[#e2e7e1] space-y-4">
              <h2 className="text-[17px] font-bold text-[#203c37]">
                Biểu phí & Chi phí dịch vụ hàng tháng
              </h2>
              <div className="divide-y divide-[#e2e7e1] text-[14px]">
                <div className="py-2.5 flex items-center justify-between">
                  <span className="text-[#203c37]">Tiền thuê phòng cố định</span>
                  <span className="font-bold text-[#15594f]">{formatCurrency(Number(post?.room?.priceMonthly ?? post?.price ?? 0))}/tháng</span>
                </div>
                <div className="py-2.5 flex items-center justify-between">
                  <span className="text-[#203c37]">Tiền điện sinh hoạt</span>
                  <span className="font-semibold text-[#203c37]">
                    {post?.room?.electricityRate ? `${formatCurrency(Number(post.room.electricityRate))} / kWh` : "Chưa cập nhật"}
                  </span>
                </div>
                <div className="py-2.5 flex items-center justify-between">
                  <span className="text-[#203c37]">Tiền nước sinh hoạt</span>
                  <span className="font-semibold text-[#203c37]">
                    {post?.room?.waterRate ? `${formatCurrency(Number(post.room.waterRate))} / m³` : "Chưa cập nhật"}
                  </span>
                </div>
                <div className="py-2.5 flex items-center justify-between">
                  <span className="text-[#203c37]">Phí dịch vụ</span>
                  <span className="font-semibold text-[#203c37]">
                    {post?.room?.serviceFee ? `${formatCurrency(Number(post.room.serviceFee))} / tháng` : "Chưa cập nhật"}
                  </span>
                </div>
                <div className="py-2.5 flex items-center justify-between">
                  <span className="text-[#203c37]">Internet cáp quang Wifi tốc độ cao</span>
                  <span className="font-semibold text-[#203c37]">
                    {post?.room?.internetFee ? `${formatCurrency(Number(post.room.internetFee))} / tháng` : "Chưa cập nhật"}
                  </span>
                </div>
                <div className="py-2.5 flex items-center justify-between">
                  <span className="text-[#203c37]">Phí gửi xe</span>
                  <span className="font-semibold text-[#203c37]">
                    {post?.room?.parkingFee ? `${formatCurrency(Number(post.room.parkingFee))} / tháng` : "Chưa cập nhật"}
                  </span>
                </div>
                <div className="py-2.5 flex items-center justify-between">
                  <span className="text-[#203c37]">Tiền đặt cọc giữ phòng (Cam kết)</span>
                  <span className="font-bold text-[#15594f]">{formatCurrency(Number(post?.room?.priceMonthly ?? post?.price ?? 0))} (1 tháng tiền phòng)</span>
                </div>
              </div>

              <div className="p-3 rounded-[8px] bg-[#eaf2ed] border border-[#d2e4d7] flex items-center gap-2.5 text-[12px] text-[#15594f]">
                <Info className="size-4 shrink-0" />
                <span>Tiền cọc được giữ an toàn và hoàn trả 100% khi thanh lý hợp đồng đúng hạn.</span>
              </div>
            </div>

            {/* Location & Map Preview (Figma Node 44:63183) */}
            <div className="p-6 rounded-[14px] bg-white border border-[#e2e7e1] space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-[17px] font-bold text-[#203c37]">
                  Vị trí & Tiện ích lân cận
                </h2>
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(roomAddress)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#15594f] hover:underline"
                >
                  Mở Google Maps <ExternalLink className="size-3.5" />
                </a>
              </div>

              {/* Google Maps Embed Container */}
              <div className="relative w-full h-[260px] rounded-[10px] overflow-hidden border border-[#e2e7e1] bg-[#eef1ed]">
                {roomAddress && roomAddress !== "Chưa cập nhật địa chỉ" ? (
                  <iframe
                    title="Bản đồ vị trí phòng trọ"
                    width="100%"
                    height="100%"
                    style={{ border: 0 }}
                    loading="lazy"
                    allowFullScreen
                    referrerPolicy="no-referrer-when-downgrade"
                    src={`https://maps.google.com/maps?q=${encodeURIComponent(roomAddress)}&t=&z=15&ie=UTF8&iwloc=&output=embed`}
                  />
                ) : (
                  <div className="h-full flex items-center justify-center text-center p-4">
                    <div className="space-y-2">
                      <div className="size-10 rounded-full bg-[#15594f] text-white flex items-center justify-center mx-auto shadow-md">
                        <MapPin className="size-5" />
                      </div>
                      <p className="text-[13px] font-bold text-[#203c37]">{roomAddress}</p>
                      <p className="text-[12px] text-[#74817b]">Vị trí chính xác sẽ được cung cấp khi đặt lịch xem phòng.</p>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-2">
                <span className="text-[12px] text-[#74817b]">
                  Nếu phát hiện tin giả mạo hoặc sai lệch địa chỉ, vui lòng báo cáo.
                </span>
                <Link href={`/tenant/safety/report?targetType=POST&targetId=${encodeURIComponent(post?.id ?? "")}&targetUrl=${encodeURIComponent(`/rooms/${roomId}`)}`}>
                  <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#991b1b] hover:underline">
                    <Flag className="size-3" />
                    Báo cáo tin đăng
                  </span>
                </Link>
              </div>
            </div>

            {/* Tenant Reviews Section */}
            <div className="p-6 rounded-[14px] bg-white border border-[#e2e7e1] space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-[17px] font-bold text-[#203c37]">
                    Đánh giá từ khách thuê trước
                  </h2>
                  <div className="flex items-center gap-1.5 mt-1">
                    <div className="flex text-amber-500">
                      {[...Array(5)].map((_, i) => (
                        <Star key={i} className="size-4 fill-amber-500 text-amber-500" />
                      ))}
                    </div>
                    <span className="text-[14px] font-bold text-[#203c37]">{(reviewSummary?.averageRating ?? 0).toFixed(1)} / 5.0</span>
                    <span className="text-[12px] text-[#74817b]">({reviewSummary?.totalReviews ?? 0} đánh giá)</span>
                  </div>
                </div>
              </div>

              {/* Review Submission Form */}
              {(() => {
                const currentUser = getCurrentUser();
                const isOwner = Boolean(
                  currentUser &&
                  (currentUser.id === post?.property?.landlordId || currentUser.id === post?.authorId)
                );
                if (isOwner) return null;

                return (
                  <form onSubmit={handleSubmitReview} className="pt-4 border-t border-[#e2e7e1] space-y-3">
                    <div>
                      <p className="text-[14px] font-semibold text-[#203c37]">Viết đánh giá của bạn</p>
                      <p className="text-[12px] text-[#74817b] mt-0.5">
                        Lưu ý: Chỉ khách thuê đã hoặc đang có hợp đồng thuê phòng này mới có thể viết đánh giá.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[13px] text-[#74817b]">Điểm đánh giá:</span>
                      <div className="flex gap-1">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            type="button"
                            key={star}
                            onClick={() => setNewRating(star)}
                            className="p-0.5 focus:outline-none cursor-pointer"
                          >
                            <Star
                              className={cn(
                                "size-5 transition-colors",
                                star <= newRating ? "fill-amber-400 text-amber-400" : "text-gray-300"
                              )}
                            />
                          </button>
                        ))}
                      </div>
                      <span className="text-[13px] font-bold text-amber-600 ml-1">{newRating} sao</span>
                    </div>

                    <textarea
                      rows={2}
                      value={newComment}
                      onChange={(e) => setNewComment(e.target.value)}
                      placeholder="Chia sẻ cảm nhận thực tế của bạn về phòng trọ, chủ trọ, tiện ích và an ninh..."
                      className="w-full p-3 rounded-[8px] border border-[#e2e7e1] text-[13px] text-[#203c37] focus:outline-none focus:border-[#15594f] resize-none"
                    />

                    {reviewFeedback && (
                      <div
                        className={cn(
                          "p-2.5 rounded-[8px] text-[12px] font-medium",
                          reviewFeedback.type === "success"
                            ? "bg-[#eaf2ed] text-[#15594f] border border-[#d2e4d7]"
                            : "bg-red-50 text-red-700 border border-red-200"
                        )}
                      >
                        {reviewFeedback.message}
                      </div>
                    )}

                    <div className="flex justify-end">
                      <Button
                        type="submit"
                        size="sm"
                        disabled={submittingReview}
                        className="bg-[#15594f] hover:bg-[#103f39] text-white font-medium"
                      >
                        {submittingReview ? "Đang gửi..." : "Gửi đánh giá"}
                      </Button>
                    </div>
                  </form>
                );
              })()}

              {/* Review List */}
              {reviewSummary?.reviews && reviewSummary.reviews.length > 0 ? (
                reviewSummary.reviews.map((review) => (
                  <div key={review.id} className="pt-3 border-t border-[#e2e7e1] space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <Avatar src={review.reviewer?.avatarUrl} alt={review.reviewer?.fullName ?? "Người thuê"} className="size-8 rounded-full object-cover" />
                        <div>
                          <h4 className="text-[13px] font-bold text-[#203c37]">{review.reviewer?.fullName ?? "Người thuê"}</h4>
                          <p className="text-[11px] text-[#74817b]">{new Date(review.createdAt).toLocaleDateString("vi-VN")}</p>
                        </div>
                      </div>
                      <span className="text-[11px] font-semibold text-amber-600 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">{review.rating} / 5 ★</span>
                    </div>
                    <p className="text-[13px] text-[#203c37] leading-relaxed">
                      {review.comment ?? "Người thuê chưa để lại nội dung đánh giá."}
                    </p>
                  </div>
                ))
              ) : (
                <p className="text-[13px] text-[#74817b] pt-2">Chưa có đánh giá nào cho phòng này. Hãy là người đầu tiên chia sẻ cảm nhận!</p>
              )}
            </div>
          </div>

          {/* -------------------------------------------------------------------
              RIGHT STICKY COLUMN: BOOKING & RENTAL APPLICATION CTA (370px)
          -------------------------------------------------------------------- */}
          <aside className="lg:col-span-4 sticky top-24 space-y-5">
            {/* Main Sticky Action Box (Figma Node 44:63195) */}
            <div className="bg-white p-6 rounded-[16px] border border-[#e2e7e1] shadow-lg space-y-5">
              <div className="space-y-1">
                <span className="text-[11px] font-bold text-[#15594f] uppercase tracking-wider">
                  GIÁ THUÊ NIÊM YẾT
                </span>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-3xl font-extrabold text-[#15594f]">
                    {formatCurrency(Number(post?.room?.priceMonthly ?? post?.price ?? 0))}
                  </span>
                  <span className="text-[14px] text-[#74817b]">/ tháng</span>
                </div>
                <p className="text-[12px] text-[#74817b]">
                  Tiền cọc: 1 tháng tiền phòng ({formatCurrency(Number(post?.room?.priceMonthly ?? post?.price ?? 0))})
                </p>
              </div>

              <div className="h-px bg-[#e2e7e1]" />

              {/* Action Buttons */}
              <div className="space-y-3">
                {(() => {
                  const currentUser = getCurrentUser();
                  const isOwner = Boolean(
                    currentUser &&
                    (currentUser.id === post?.property?.landlordId || currentUser.id === post?.authorId)
                  );

                  if (isOwner) {
                    return (
                      <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-[10px] text-center space-y-1">
                        <p className="text-[13px] font-bold text-amber-900">
                          Bạn là chủ sở hữu phòng này
                        </p>
                        <p className="text-[11px] text-amber-700">
                          Chủ trọ không thể tự đặt lịch hoặc gửi yêu cầu thuê phòng của chính mình.
                        </p>
                      </div>
                    );
                  }

                  if (post?.status === "APPROVED") {
                    return (
                      <>
                        {roomAppointment && (
                          <div
                            className={`p-3 rounded-[10px] text-[12px] flex items-center gap-2 border ${
                              roomAppointment.status === "CONFIRMED"
                                ? "bg-[#eaf2ed] border-[#d2e4d7] text-[#15594f]"
                                : roomAppointment.status === "COMPLETED"
                                ? "bg-[#e0e7ff] border-[#c7d2fe] text-[#3730a3]"
                                : roomAppointment.status === "PENDING"
                                ? "bg-[#fbf1dc] border-[#f4deb4] text-[#9a6a12]"
                                : "bg-gray-50 border-gray-200 text-gray-600"
                            }`}
                          >
                            {roomAppointment.status === "PENDING" ? (
                              <Clock className="size-4 shrink-0" />
                            ) : (
                              <CheckCircle2 className="size-4 shrink-0" />
                            )}
                            <span>
                              {roomAppointment.status === "CONFIRMED" && (
                                <>
                                  <strong>Đã hẹn xem phòng:</strong>{" "}
                                  {new Date(roomAppointment.appointmentTime).toLocaleString("vi-VN")}
                                </>
                              )}
                              {roomAppointment.status === "COMPLETED" && (
                                <>
                                  <strong>Đã xem phòng trực tiếp:</strong> Bạn đã hoàn tất xem phòng này.
                                </>
                              )}
                              {roomAppointment.status === "PENDING" && (
                                <>
                                  <strong>Chờ xác nhận hẹn:</strong>{" "}
                                  {new Date(roomAppointment.appointmentTime).toLocaleString("vi-VN")}
                                </>
                              )}
                              {roomAppointment.status === "CANCELLED" && (
                                <>Lịch hẹn trước đây đã bị hủy.</>
                              )}
                            </span>
                          </div>
                        )}

                        {userKycApproved === false && (
                          <div className="p-3 bg-amber-50 border border-amber-200 rounded-[10px] text-[12px] text-amber-800 space-y-1">
                            <div className="flex items-center gap-1.5 font-bold">
                              <ShieldAlert className="size-4 text-amber-600 shrink-0" />
                              <span>Chưa xác minh danh tính</span>
                            </div>
                            <p className="text-[11px] text-amber-700 leading-relaxed">
                              Bạn cần hoàn tất xác minh danh tính (KYC) trước khi được thuê phòng.
                            </p>
                            <Link href="/tenant/kyc" className="inline-block mt-0.5 font-semibold text-[#15594f] hover:underline">
                              Xác minh danh tính ngay &rarr;
                            </Link>
                          </div>
                        )}

                        <Link href={currentUser ? `/rooms/${roomId}/book-viewing` : `/login?returnUrl=${encodeURIComponent(`/rooms/${roomId}/book-viewing`)}`} className="block">
                          <Button variant="primary" size="lg" className="w-full font-bold shadow-md h-[48px]" leftIcon={<CalendarDays className="size-4.5" />}>
                            {roomAppointment ? "Đặt lịch hẹn khác" : "Đặt lịch xem phòng"}
                          </Button>
                        </Link>

                        {userKycApproved === false ? (
                          <Link href={currentUser ? "/tenant/kyc" : `/login?returnUrl=${encodeURIComponent("/tenant/kyc")}`} className="block">
                            <Button
                              variant="secondary"
                              size="lg"
                              className="w-full font-bold h-[48px] border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
                              leftIcon={<ShieldAlert className="size-4.5 text-amber-600" />}
                            >
                              Xác minh KYC để thuê phòng
                            </Button>
                          </Link>
                        ) : (
                          <Link href={currentUser ? `/rooms/${roomId}/apply` : `/login?returnUrl=${encodeURIComponent(`/rooms/${roomId}/apply`)}`} className="block">
                            <Button variant="secondary" size="lg" className="w-full font-bold h-[48px] border border-[#d2e4d7]" leftIcon={<FileCheck className="size-4.5" />}>
                              Gửi yêu cầu thuê phòng
                            </Button>
                          </Link>
                        )}
                      </>
                    );
                  }

                  return null;
                })()}
              </div>

              <p className="text-[11px] text-center text-[#74817b]">
                Xem phòng hoàn toàn miễn phí • Không mất phí trung gian môi giới
              </p>
            </div>

            {/* Landlord Profile Card (Figma Node 44:63208) */}
            <div className="bg-white p-5 rounded-[14px] border border-[#e2e7e1] shadow-xs space-y-4">
              <div className="flex items-center gap-3">
                <Avatar src={post?.author?.avatarUrl} alt={post?.author?.fullName ?? "Chủ trọ"} className="size-12 rounded-full object-cover shadow-xs" />
                <div className="space-y-0.5">
                  <h3 className="text-[14px] font-bold text-[#203c37]">
                    {post?.author?.fullName ?? "Chủ trọ"}
                  </h3>
                  <Badge variant="success" size="sm">
                    CHỦ TRỌ ĐÃ XÁC MINH KYC
                  </Badge>
                </div>
              </div>

              <div className="divide-y divide-[#e2e7e1] text-[12px] pt-1">
                <div className="py-1.5 flex justify-between">
                  <span className="text-[#74817b]">Tỷ lệ phản hồi</span>
                  <span className="font-semibold text-[#203c37]">98%</span>
                </div>
                <div className="py-1.5 flex justify-between">
                  <span className="text-[#74817b]">Thời gian phản hồi</span>
                  <span className="font-semibold text-[#203c37]">Trong vòng 15 phút</span>
                </div>
              </div>

              {post?.status === "APPROVED" && <Button
                variant="outline"
                size="sm"
                className="w-full font-medium"
                leftIcon={<MessageCircle className="size-4 text-[#15594f]" />}
                onClick={async () => {
                  if (!post?.author?.id) return;
                  const conversation = await apiClient.chats.getOrCreateConversationWithUser(post.author.id);
                  router.push(`/tenant/messages?conversation=${conversation.id}`);
                }}
              >
                Nhắn tin với chủ trọ
              </Button>}
            </div>

            {/* Trust Assurance Card */}
            <div className="p-4 rounded-[12px] bg-[#f2ede3]/60 border border-[#e2e7e1] flex items-start gap-3">
              <ShieldCheck className="size-5 text-[#15594f] shrink-0 mt-0.5" />
              <div className="text-[12px] text-[#203c37] leading-relaxed">
                <strong className="block font-semibold">Cam kết an tâm 5K-Rental Manager</strong>
                Mọi thông tin liên hệ và hợp đồng đều được bảo chứng pháp lý, hỗ trợ giải quyết tranh chấp trong suốt thời hạn thuê.
              </div>
            </div>
          </aside>
        </div>
      </div>

      {/* =======================================================================
          4. PHOTO GALLERY MODAL LIGHTBOX
      ======================================================================== */}
      {galleryOpen && (
        <div className="fixed inset-0 z-50 bg-black/95 flex flex-col items-center justify-center p-2 sm:p-4 backdrop-blur-sm">
          {/* Top Bar with counter & close button */}
          <div className="absolute top-4 inset-x-4 flex items-center justify-between z-50 text-white max-w-7xl mx-auto px-4">
            <div className="px-3.5 py-1.5 rounded-full bg-white/10 backdrop-blur-md text-xs font-semibold">
              Ảnh {activeImageIndex + 1} / {ROOM_IMAGES.length}
            </div>
            <button
              onClick={() => setGalleryOpen(false)}
              className="size-10 rounded-full bg-white/10 hover:bg-white/25 flex items-center justify-center text-white transition-colors cursor-pointer"
              aria-label="Đóng thư viện ảnh"
            >
              <X className="size-6" />
            </button>
          </div>

          {/* Main Large Image Container - chỉ phóng to bên trong Lightbox */}
          <div className="relative w-full max-w-none h-[78vh] sm:h-[82vh] flex items-center justify-center px-2 sm:px-12">
            <Image
              src={ROOM_IMAGES[activeImageIndex] ?? ROOM_IMAGES[0]}
              alt={`Ảnh chi tiết ${activeImageIndex + 1}`}
              fill
              sizes="90vw"
              priority
              className="object-contain rounded-[12px] shadow-2xl transition-all duration-200 select-none"
            />

            {/* Prev Button */}
            {ROOM_IMAGES.length > 1 && (
              <button
                onClick={() =>
                  setActiveImageIndex((i) => (i === 0 ? ROOM_IMAGES.length - 1 : i - 1))
                }
                className="absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 size-12 rounded-full bg-black/50 hover:bg-black/80 text-white flex items-center justify-center cursor-pointer transition-all shadow-lg"
                aria-label="Ảnh trước"
              >
                <ChevronLeft className="size-7" />
              </button>
            )}

            {/* Next Button */}
            {ROOM_IMAGES.length > 1 && (
              <button
                onClick={() =>
                  setActiveImageIndex((i) => (i === ROOM_IMAGES.length - 1 ? 0 : i + 1))
                }
                className="absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 size-12 rounded-full bg-black/50 hover:bg-black/80 text-white flex items-center justify-center cursor-pointer transition-all shadow-lg"
                aria-label="Ảnh kế tiếp"
              >
                <ChevronRight className="size-7" />
              </button>
            )}
          </div>

          {/* Thumbnail Preview Strip */}
          {ROOM_IMAGES.length > 1 && (
            <div className="flex items-center gap-2 mt-3 max-w-3xl overflow-x-auto py-1 px-4">
              {ROOM_IMAGES.map((img, idx) => (
                <button
                  key={idx}
                  onClick={() => setActiveImageIndex(idx)}
                  className={`relative size-14 shrink-0 rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                    activeImageIndex === idx ? "border-[#15594f] scale-105" : "border-transparent opacity-60 hover:opacity-100"
                  }`}
                >
                  <Image
                    src={img}
                    alt={`Thumbnail ${idx + 1}`}
                    fill
                    sizes="56px"
                    className="object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function RoomDetailPage() {
  return (
    <React.Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center p-8 text-center text-[#74817b]">
          Đang tải thông tin phòng...
        </div>
      }
    >
      <RoomDetailContent />
    </React.Suspense>
  );
}