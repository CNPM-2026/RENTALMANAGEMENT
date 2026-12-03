"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Search,
  MapPin,
  Map,
  SlidersHorizontal,
  Heart,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatCurrency } from "@/lib/utils";
import { apiClient } from "@/lib/api";
import { getAuthToken } from "@/lib/auth";
import { Amenity, RoomType } from "@/types/models";
import administrativeData from "@/data/vietnam-administrative-hierarchy.json";

type RoomCard = {
  id: string;
  title: string;
  roomTypeName?: string;
  area: number;
  floor: number;
  hasBalcony: boolean;
  petFriendly: boolean;
  address: string;
  price: number;
  deposit: number;
  image: string;
  verified: boolean;
  amenities: string[];
};

const QUICK_AMENITY_FILTERS: Record<string, { label: string; terms: string[] }> = {
  "near-university": {
    label: "Gần trường ĐH",
    terms: ["gan truong", "dai hoc", "university"],
  },
  mezzanine: {
    label: "Phòng có gác lửng",
    terms: ["gac lung", "mezzanine"],
  },
  "pet-friendly": {
    label: "Nuôi thú cưng",
    terms: ["thu cung", "pet friendly"],
  },
  "free-time": {
    label: "Giờ giấc tự do",
    terms: ["gio giac tu do", "tu do"],
  },
  furnished: {
    label: "Full nội thất",
    terms: ["noi that", "furnished"],
  },
};

function normalizeAmenityName(value: string) {
  return value
    .normalize("NFD")
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");
}

function RoomsDiscoveryContent() {
  const searchParams = useSearchParams();
  const router = useRouter();

  // Search and Filter States
  const initialKeyword = searchParams.get("location") || searchParams.get("district") || "";
  const [keywordInput, setKeywordInput] = React.useState(initialKeyword);
  const [keyword, setKeyword] = React.useState(initialKeyword);
  const [province, setProvince] = React.useState(searchParams.get("province") || "");
  const [ward, setWard] = React.useState(searchParams.get("ward") || "");
  const [roomTypeId, setRoomTypeId] = React.useState(searchParams.get("roomTypeId") || "");
  const initialPrice = searchParams.get("price")?.split("-");
  const [minPrice, setMinPrice] = React.useState(initialPrice && initialPrice.length === 2 ? Number(initialPrice[0]) || 0 : 0);
  const [maxPrice, setMaxPrice] = React.useState(initialPrice && initialPrice.length === 2 ? Number(initialPrice[1]) || 0 : 0);
  const [minArea, setMinArea] = React.useState(0);
  const [maxArea, setMaxArea] = React.useState(500);
  const [selectedAmenities, setSelectedAmenities] = React.useState<string[]>([]);
  const [amenities, setAmenities] = React.useState<Amenity[]>([]);
  const [roomTypes, setRoomTypes] = React.useState<RoomType[]>([]);
  const [petFriendly, setPetFriendly] = React.useState(false);
  const [sortBy, setSortBy] = React.useState("NEWEST");
  const [savedFavorites, setSavedFavorites] = React.useState<string[]>([]);
  const [currentPage, setCurrentPage] = React.useState(1);
  const [totalPages, setTotalPages] = React.useState(1);
  const [rooms, setRooms] = React.useState<RoomCard[]>([]);
  const [completedSearchKey, setCompletedSearchKey] = React.useState<string | null>(null);
  const [searchFailure, setSearchFailure] = React.useState<{ key: string; message: string } | null>(null);
  const selectedProvince = administrativeData.data.find((item) => item.name.local === province);
  const requestedQuickFilterQuery = searchParams.get("amenities") ?? "";
  const requestedQuickFilters = React.useMemo(
    () => requestedQuickFilterQuery.split(",").filter(Boolean),
    [requestedQuickFilterQuery],
  );
  const requestedQuickFilterLabels = React.useMemo(
    () => requestedQuickFilters.map((key) => QUICK_AMENITY_FILTERS[key]?.label ?? key),
    [requestedQuickFilters],
  );

  React.useEffect(() => {
    let active = true;
    apiClient.rooms.getAllAmenities()
      .then((items) => {
        if (!active) return;
        setAmenities(items);
      })
      .catch(() => {
        if (!active) return;
        setAmenities([]);
      });

    return () => {
      active = false;
    };
  }, []);

  React.useEffect(() => {
    if (!getAuthToken()) return;
    apiClient.favorites.getMyFavorites()
      .then((items) => setSavedFavorites(items.map((item) => item.postId)))
      .catch(() => undefined);
  }, []);

  React.useEffect(() => {
    let active = true;
    apiClient.rooms.getAllRoomTypes()
      .then((items) => {
        if (active) setRoomTypes(items);
      })
      .catch(() => {
        if (active) setRoomTypes([]);
      });
    return () => {
      active = false;
    };
  }, []);

  const searchQuery = React.useMemo(() => ({
    keyword: keyword.trim() || undefined,
    minPrice: minPrice || undefined,
    maxPrice: maxPrice || undefined,
    minArea: minArea || undefined,
    maxArea: maxArea || undefined,
    roomTypeId: roomTypeId || undefined,
    amenityIds: selectedAmenities.length > 0 ? selectedAmenities : undefined,
    quickFilters: requestedQuickFilters.length > 0 ? requestedQuickFilters : undefined,
    province: province || undefined,
    ward: ward || undefined,
    page: currentPage,
    limit: 10,
  }), [keyword, minPrice, maxPrice, minArea, maxArea, roomTypeId, selectedAmenities, requestedQuickFilters, province, ward, currentPage]);
  const searchKey = JSON.stringify(searchQuery);
  const isSearching = completedSearchKey !== searchKey;
  const searchError = searchFailure?.key === searchKey ? searchFailure.message : null;

  React.useEffect(() => {
    let active = true;
    apiClient.posts.search(searchQuery).then((response) => {
      if (!active) return;
      setTotalPages(Math.max(1, response.meta.totalPages));
      if (searchQuery.page > response.meta.totalPages) {
        setCurrentPage(Math.max(1, response.meta.totalPages));
      }
      setRooms(response.data.map((post) => {
        const roomAmenities = post.room?.roomAmenities
          ?.map((item) => item.amenity?.name ?? "")
          .filter(Boolean) ?? [];
        return {
          id: post.id,
          title: post.title,
          roomTypeName: post.room ? post.room.roomType?.name || "Nhà trọ" : undefined,
          area: post.room?.area ?? 0,
          floor: 0,
          hasBalcony: false,
          petFriendly: roomAmenities.some((name) =>
            QUICK_AMENITY_FILTERS["pet-friendly"].terms.some((term) => {
              const normalizedName = normalizeAmenityName(name);
              const normalizedTerm = normalizeAmenityName(term);
              return normalizedName.includes(normalizedTerm);
            },
            ),
          ),
          address: [post.property?.address, post.property?.ward, post.property?.province]
            .filter(Boolean)
            .join(", ") || "Chưa cập nhật địa chỉ",
          price: post.room?.priceMonthly ?? post.price ?? 0,
          deposit: post.room?.priceMonthly ?? 0,
          image: post.images?.[0]?.imageUrl ?? "/images/default-room.svg",
          verified: post.status === "APPROVED",
          amenities: roomAmenities,
        };
      }));
    }).catch(() => {
      if (!active) return;
      setRooms([]);
      setTotalPages(1);
      setSearchFailure({
        key: searchKey,
        message: "Không thể tải kết quả tìm kiếm. Vui lòng thử lại.",
      });
    }).finally(() => {
      if (active) setCompletedSearchKey(searchKey);
    });
    return () => {
      active = false;
    };
  }, [searchQuery, searchKey]);

  function handleKeywordSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setKeyword(keywordInput.trim());
    setCurrentPage(1);
  }

  function handleAmenityToggle(amenity: string) {
    setSelectedAmenities((prev) =>
      prev.includes(amenity)
        ? prev.filter((a) => a !== amenity)
        : [...prev, amenity]
    );
  }

  function handleResetFilters() {
    setKeyword("");
    setKeywordInput("");
    setProvince("");
    setWard("");
    setRoomTypeId("");
    setMinPrice(0);
    setMaxPrice(0);
    setMinArea(0);
    setMaxArea(500);
    setSelectedAmenities([]);
    setPetFriendly(false);
    setSortBy("NEWEST");
    setCurrentPage(1);
    router.replace("/rooms", { scroll: false });
  }

  function handleFavoriteToggle(id: string, e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (!getAuthToken()) {
      router.push("/login");
      return;
    }
    const wasSaved = savedFavorites.includes(id);
    setSavedFavorites((prev) => wasSaved ? prev.filter((item) => item !== id) : [...prev, id]);
    apiClient.favorites.toggle(id).catch(() => {
      setSavedFavorites((prev) => wasSaved ? [...prev, id] : prev.filter((item) => item !== id));
    });
  }

  // Filter computation
  const filteredRooms = React.useMemo(() => {
    return rooms.filter((room) => {
      // Price range match
      if (room.price < minPrice || (maxPrice > 0 && room.price > maxPrice)) {
        return false;
      }

      // Area range match
      if (room.area < minArea || room.area > maxArea) {
        return false;
      }

      // Pet Friendly match
      if (petFriendly && !room.petFriendly) {
        return false;
      }

      // Amenities match (all selected must be present)
      if (selectedAmenities.length > 0) {
        const hasAll = selectedAmenities.every((a) =>
          room.amenities.includes(amenities.find((item) => item.id === a)?.name ?? "")
        );
        if (!hasAll) return false;
      }

      return true;
    }).sort((a, b) => {
      if (sortBy === "PRICE_ASC") return a.price - b.price;
      if (sortBy === "PRICE_DESC") return b.price - a.price;
      if (sortBy === "AREA_DESC") return b.area - a.area;
      return 0; // Default NEWEST
    });
  }, [rooms, minPrice, maxPrice, minArea, maxArea, petFriendly, selectedAmenities, amenities, sortBy]);
  const selectedRoomType = roomTypes.find((type) => type.id === roomTypeId);

  return (
    <div className="w-full min-h-screen bg-[#f7f6f2] text-[#203c37] py-8 px-4 sm:px-6 lg:px-12">
      <div className="max-w-[1312px] mx-auto space-y-6">
        {/* =======================================================================
            1. BREADCRUMBS & PAGE TITLE (Figma Node 44:62677)
        ======================================================================== */}
        <div className="space-y-1">
          <nav className="flex items-center gap-1.5 text-[12px] text-[#74817b]">
            <Link href="/" className="hover:text-[#15594f]">
              Trang chủ
            </Link>
            <span>/</span>
            <span className="text-[#203c37] font-medium">Tìm phòng trọ & căn hộ</span>
          </nav>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold text-[#203c37] tracking-tight">
                Khám phá phòng trọ & căn hộ
              </h1>
              <p className="text-[14px] text-[#74817b] mt-0.5">
                Tìm kiếm và lọc phòng theo nhu cầu thực tế của bạn tại TP.HCM & Hà Nội
              </p>
            </div>

            {/* Switch to Map View Button */}
            <Link href="/rooms/map">
              <Button
                variant="outline"
                size="md"
                className="bg-white hover:bg-[#eaf2ed] text-[#15594f] border-[#e2e7e1] font-semibold"
                leftIcon={<Map className="size-4" />}
              >
                Xem trên bản đồ
              </Button>
            </Link>
          </div>
        </div>

        {/* =======================================================================
            2. TOP KEYWORD SEARCH BAR (Figma Node 44:62684)
        ======================================================================== */}
        <form
          onSubmit={handleKeywordSearch}
          className="bg-white p-3.5 rounded-[12px] border border-[#e2e7e1] shadow-xs flex flex-col sm:flex-row gap-3"
        >
          <div className="flex-1 flex items-center gap-3 px-3.5 py-2.5 bg-[#f7f6f2] rounded-[8px] border border-[#e2e7e1]">
            <MapPin className="size-5 text-[#15594f] shrink-0" />
            <input
              type="text"
              value={keywordInput}
              onChange={(e) => setKeywordInput(e.target.value)}
              placeholder="Tìm tên phòng, địa chỉ, phường/xã, tỉnh/thành hoặc trường..."
              className="w-full bg-transparent text-[14px] text-[#203c37] placeholder:text-[#74817b] outline-none"
            />
          </div>
          <Button
            type="submit"
            variant="primary"
            size="md"
            className="sm:w-36 font-semibold"
            leftIcon={<Search className="size-4" />}
          >
            Tìm kiếm
          </Button>
        </form>

        {searchError && (
          <div role="alert" className="rounded-[8px] border border-[#f1c9bf] bg-[#fbeae6] px-4 py-3 text-[14px] text-[#a4422c]">
            {searchError}
          </div>
        )}

        {/* =======================================================================
            3. MAIN CONTENT: 2-COLUMN LAYOUT (Figma Node 44:62695)
        ======================================================================== */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* -------------------------------------------------------------------
              LEFT COLUMN: MULTI-CRITERIA FILTER SIDEBAR (270px on desktop)
          -------------------------------------------------------------------- */}
          <aside className="lg:col-span-4 xl:col-span-3 bg-white p-5 rounded-[14px] border border-[#e2e7e1] shadow-xs space-y-6">
            <div className="flex items-center justify-between border-b border-[#e2e7e1] pb-3">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="size-4.5 text-[#15594f]" />
                <h2 className="text-[16px] font-bold text-[#203c37]">Bộ lọc nâng cao</h2>
              </div>
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1 text-[12px] text-[#74817b] hover:text-[#15594f] cursor-pointer"
              >
                <RotateCcw className="size-3" />
                <span>Đặt lại</span>
              </button>
            </div>

            <div className="space-y-2">
              <label htmlFor="search-province" className="text-[12px] font-bold text-[#74817b] uppercase tracking-wider block">
                Tỉnh / thành phố mới
              </label>
              <select
                id="search-province"
                value={province}
                onChange={(event) => {
                  setProvince(event.target.value);
                  setWard("");
                  setCurrentPage(1);
                }}
                className="w-full h-[42px] px-3 bg-[#f7f6f2] border border-[#e2e7e1] rounded-[8px] text-[13px] text-[#203c37] outline-none cursor-pointer"
              >
                <option value="">Tất cả tỉnh / thành phố</option>
                {administrativeData.data.map((item) => (
                  <option key={item.id} value={item.name.local}>{item.name.local}</option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <label htmlFor="search-ward" className="text-[12px] font-bold text-[#74817b] uppercase tracking-wider block">
                Phường / xã mới
              </label>
              <select
                id="search-ward"
                value={ward}
                disabled={!selectedProvince}
                onChange={(event) => {
                  setWard(event.target.value);
                  setCurrentPage(1);
                }}
                className="w-full h-[42px] px-3 bg-[#f7f6f2] border border-[#e2e7e1] rounded-[8px] text-[13px] text-[#203c37] outline-none cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
              >
                <option value="">Tất cả phường / xã</option>
                {selectedProvince?.ward.map((item) => (
                  <option key={item.id} value={item.name.local}>{item.name.local}</option>
                ))}
              </select>
            </div>

            {/* Filter 2: Room Type */}
            <div className="space-y-2">
              <label className="text-[12px] font-bold text-[#74817b] uppercase tracking-wider block">
                Loại hình phòng
              </label>
              <select
                value={roomTypeId}
                onChange={(e) => {
                  setRoomTypeId(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full h-[42px] px-3 bg-[#f7f6f2] border border-[#e2e7e1] rounded-[8px] text-[13px] text-[#203c37] outline-none cursor-pointer"
              >
                <option value="">Tất cả loại phòng</option>
                {roomTypes.map((type) => (
                  <option key={type.id} value={type.id}>{type.name}</option>
                ))}
              </select>
            </div>

            {/* Filter 3: Price Range Dual Slider & Chips */}
            <div className="space-y-3 pt-2 border-t border-[#e2e7e1]">
              <div className="flex items-center justify-between">
                <label className="text-[12px] font-bold text-[#74817b] uppercase tracking-wider">
                  Khoảng giá thuê
                </label>
                <span className="text-[12px] font-bold text-[#15594f]">
                  {(minPrice / 1000000).toFixed(1)} tr — {maxPrice > 0 ? `${(maxPrice / 1000000).toFixed(1)} tr` : "Không giới hạn"}
                </span>
              </div>

              {/* Slider */}
              <input
                type="range"
                min="0"
                max="100000000"
                step="500000"
                value={maxPrice || 100000000}
                disabled={maxPrice === 0}
                onChange={(e) => {
                  setMaxPrice(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="w-full accent-[#15594f] cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
              />

              <label className="flex items-center gap-2 text-[12px] text-[#203c37] cursor-pointer">
                <input
                  type="checkbox"
                  checked={maxPrice === 0}
                  onChange={(event) => {
                    setMaxPrice(event.target.checked ? 0 : 100000000);
                    setCurrentPage(1);
                  }}
                  className="size-4 accent-[#15594f]"
                />
                Không giới hạn giá tối đa
              </label>

              {/* Quick Price Buttons */}
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setMinPrice(0);
                    setMaxPrice(3500000);
                    setCurrentPage(1);
                  }}
                  className="px-2 py-1.5 rounded-[6px] bg-[#f7f6f2] text-[#203c37] hover:bg-[#eaf2ed] text-center border border-[#e2e7e1]"
                >
                  Dưới 3.5 triệu
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMinPrice(3500000);
                    setMaxPrice(6000000);
                    setCurrentPage(1);
                  }}
                  className="px-2 py-1.5 rounded-[6px] bg-[#f7f6f2] text-[#203c37] hover:bg-[#eaf2ed] text-center border border-[#e2e7e1]"
                >
                  3.5 - 6 triệu
                </button>
              </div>
            </div>

            {/* Filter 4: Area Range */}
            <div className="space-y-3 pt-2 border-t border-[#e2e7e1]">
              <div className="flex items-center justify-between">
                <label className="text-[12px] font-bold text-[#74817b] uppercase tracking-wider">
                  Diện tích phòng
                </label>
                <span className="text-[12px] font-bold text-[#15594f]">
                  {minArea === 0 && maxArea >= 500
                    ? "Tất cả"
                    : maxArea >= 500
                    ? `Từ ${minArea} m² trở lên`
                    : minArea === 0
                    ? `Dưới ${maxArea} m²`
                    : `${minArea} - ${maxArea} m²`}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="relative flex items-center">
                  <span className="absolute left-2.5 text-[12px] text-[#74817b] font-medium pointer-events-none">Từ</span>
                  <input
                    type="number"
                    min="0"
                    max="500"
                    value={minArea > 0 ? minArea : ""}
                    onChange={(e) => {
                      const val = e.target.value === "" ? 0 : Math.max(0, Number(e.target.value));
                      setMinArea(val);
                    }}
                    placeholder="0"
                    aria-label="Diện tích tối thiểu"
                    className="w-full h-[40px] pl-8 pr-7 bg-[#f7f6f2] border border-[#e2e7e1] rounded-[8px] text-[13px] text-[#203c37] outline-none focus:border-[#15594f] focus:bg-white transition-colors"
                  />
                  <span className="absolute right-2.5 text-[12px] text-[#74817b] pointer-events-none">m²</span>
                </div>
                <div className="relative flex items-center">
                  <span className="absolute left-2.5 text-[12px] text-[#74817b] font-medium pointer-events-none">Đến</span>
                  <input
                    type="number"
                    min="0"
                    max="500"
                    value={maxArea < 500 ? maxArea : ""}
                    onChange={(e) => {
                      const val = e.target.value === "" ? 500 : Math.max(0, Number(e.target.value));
                      setMaxArea(val);
                    }}
                    placeholder="Tối đa"
                    aria-label="Diện tích tối đa"
                    className="w-full h-[40px] pl-10 pr-7 bg-[#f7f6f2] border border-[#e2e7e1] rounded-[8px] text-[13px] text-[#203c37] outline-none focus:border-[#15594f] focus:bg-white transition-colors"
                  />
                  <span className="absolute right-2.5 text-[12px] text-[#74817b] pointer-events-none">m²</span>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 text-[11px]">
                {[
                  { label: "Dưới 20 m²", min: 0, max: 20 },
                  { label: "20 - 40 m²", min: 20, max: 40 },
                  { label: "Trên 40 m²", min: 40, max: 500 },
                ].map((preset) => {
                  const isActive = minArea === preset.min && maxArea === preset.max;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        if (isActive) {
                          setMinArea(0);
                          setMaxArea(500);
                        } else {
                          setMinArea(preset.min);
                          setMaxArea(preset.max);
                        }
                      }}
                      className={`px-2 py-1.5 rounded-[6px] text-center border text-[11px] font-medium transition-all ${
                        isActive
                          ? "bg-[#15594f] text-white border-[#15594f] shadow-xs"
                          : "bg-[#f7f6f2] text-[#203c37] hover:bg-[#eaf2ed] border-[#e2e7e1]"
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Filter 4: Pet Friendly Toggle */}
            <div className="pt-2 border-t border-[#e2e7e1]">
              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={petFriendly}
                  onChange={(e) => setPetFriendly(e.target.checked)}
                  className="size-4 accent-[#15594f] rounded-[4px]"
                />
                <span className="text-[13px] font-semibold text-[#203c37]">
                  Cho phép nuôi thú cưng
                </span>
              </label>
            </div>

            {/* Filter 5: Amenities Checklist */}
            <div className="space-y-2.5 pt-2 border-t border-[#e2e7e1]">
              <label className="text-[12px] font-bold text-[#74817b] uppercase tracking-wider block">
                Tiện ích phòng
              </label>
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {amenities.map((amenity) => {
                  const isChecked = selectedAmenities.includes(amenity.id);
                  return (
                    <label
                      key={amenity.id}
                      className="flex items-center gap-2.5 text-[13px] text-[#203c37] cursor-pointer select-none"
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => handleAmenityToggle(amenity.id)}
                        className="size-4 accent-[#15594f] rounded-[4px]"
                      />
                      <span>{amenity.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <Button
              type="button"
              variant="primary"
              size="md"
              className="w-full font-semibold"
            >
              Áp dụng bộ lọc ({filteredRooms.length})
            </Button>
          </aside>

          {/* -------------------------------------------------------------------
              RIGHT COLUMN: ROOM CARDS GRID & SORT TABS (Figma Node 44:62756)
          -------------------------------------------------------------------- */}
          <main className="lg:col-span-8 xl:col-span-9 space-y-6">
            {/* Results Header Strip */}
            <div className="bg-white p-4 rounded-[12px] border border-[#e2e7e1] flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
              <div>
                <p className="text-[14px] text-[#203c37]">
                  {isSearching ? (
                    "Đang tìm phòng phù hợp..."
                  ) : (
                    <>
                      Tìm thấy{" "}
                      <strong className="text-[#15594f] font-bold">
                        {filteredRooms.length}
                      </strong>{" "}
                      căn phòng phù hợp
                    </>
                  )}
                </p>
              </div>

              {/* Sort Tabs */}
              <div className="flex items-center gap-2 text-[13px]">
                <span className="text-[#74817b] text-[12px]">Sắp xếp theo:</span>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="h-[36px] px-3 bg-[#f7f6f2] border border-[#e2e7e1] rounded-[6px] text-[13px] text-[#203c37] outline-none cursor-pointer font-medium"
                >
                  <option value="NEWEST">Mới nhất</option>
                  <option value="PRICE_ASC">Giá tăng dần</option>
                  <option value="PRICE_DESC">Giá giảm dần</option>
                  <option value="AREA_DESC">Diện tích lớn nhất</option>
                </select>
              </div>
            </div>

            {/* Active Filter Chips */}
            {(keyword || province || ward || roomTypeId || minArea > 0 || maxArea < 500 || petFriendly || selectedAmenities.length > 0 || requestedQuickFilterLabels.length > 0) && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[12px] text-[#74817b]">Đang lọc:</span>
                {keyword && (
                  <Badge variant="neutral" size="sm">
                    Từ khóa: {keyword}
                  </Badge>
                )}
                {province && (
                  <Badge variant="neutral" size="sm">
                    Tỉnh / thành: {province}
                  </Badge>
                )}
                {ward && (
                  <Badge variant="neutral" size="sm">
                    Phường / xã: {ward}
                  </Badge>
                )}
                {roomTypeId && (
                  <Badge variant="neutral" size="sm">
                    Loại: {selectedRoomType?.name ?? "Loại phòng"}
                  </Badge>
                )}
                {(minArea > 0 || maxArea < 500) && (
                  <Badge variant="neutral" size="sm">
                    Diện tích: {minArea > 0 && maxArea < 500 ? `${minArea}–${maxArea} m²` : maxArea < 500 ? `Dưới ${maxArea} m²` : `Trên ${minArea} m²`}
                  </Badge>
                )}
                {petFriendly && (
                  <Badge variant="neutral" size="sm">
                    Nuôi thú cưng
                  </Badge>
                )}
                {selectedAmenities.map((id) => (
                  <Badge key={id} variant="neutral" size="sm">
                    {amenities.find((amenity) => amenity.id === id)?.name ?? id}
                  </Badge>
                ))}
                {requestedQuickFilterLabels.map((label) => (
                  <Badge key={label} variant="neutral" size="sm">
                    Gợi ý: {label}
                  </Badge>
                ))}
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="text-[12px] text-[#15594f] font-medium underline ml-2 cursor-pointer"
                >
                  Xóa tất cả bộ lọc
                </button>
              </div>
            )}

            {/* Room Cards Grid */}
            {isSearching ? (
              <div role="status" className="bg-white p-12 rounded-[14px] border border-[#e2e7e1] text-center text-[14px] text-[#74817b] shadow-xs">
                Đang tải danh sách phòng...
              </div>
            ) : filteredRooms.length === 0 ? (
              <div className="bg-white p-12 rounded-[14px] border border-[#e2e7e1] text-center space-y-4 shadow-xs">
                <div className="size-14 rounded-full bg-[#f7f6f2] text-[#74817b] flex items-center justify-center mx-auto">
                  <Search className="size-6" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-lg font-bold text-[#203c37]">
                    Không tìm thấy phòng phù hợp
                  </h3>
                  <p className="text-[13px] text-[#74817b] max-w-md mx-auto">
                    Thử thay đổi từ khóa, tỉnh/thành phố, phường/xã hoặc xóa bớt các tiêu chí lọc.
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleResetFilters}
                >
                  Đặt lại tất cả bộ lọc
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                {filteredRooms.map((room) => {
                  const isFav = savedFavorites.includes(room.id);
                  return (
                    <div
                      key={room.id}
                      className="bg-white border border-[#e2e7e1] rounded-[12px] overflow-hidden shadow-xs hover:shadow-md hover:border-[#15594f]/40 transition-all flex flex-col group"
                    >
                      {/* Thumbnail */}
                      <div className="relative w-full h-[200px] overflow-hidden bg-gray-100">
                        <Image
                          src={room.image}
                          alt={room.title}
                          fill
                          sizes="(max-width: 768px) 100vw, (max-width: 1280px) 50vw, 33vw"
                          className="object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        <div className="absolute top-3 left-3">
                          {room.verified ? (
                            <Badge variant="success" size="sm">
                              XÁC THỰC
                            </Badge>
                          ) : (
                            <Badge variant="neutral" size="sm">
                              TIÊU CHUẨN
                            </Badge>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={(e) => handleFavoriteToggle(room.id, e)}
                          aria-label="Lưu yêu thích"
                          className="absolute top-3 right-3 size-8 rounded-full bg-white/90 backdrop-blur-xs flex items-center justify-center text-[#74817b] hover:text-red-500 transition-colors shadow-xs"
                        >
                          <Heart
                            className={`size-4 ${isFav ? "fill-red-500 text-red-500" : ""}`}
                          />
                        </button>
                      </div>

                      {/* Content */}
                      <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                        <div className="space-y-1">
                          <h3 className="text-[15px] font-semibold text-[#203c37] line-clamp-1 group-hover:text-[#15594f] transition-colors">
                            {room.title}
                          </h3>
                          {room.roomTypeName && (
                            <span className="inline-flex rounded-[5px] bg-[#eaf2ed] px-2 py-0.5 text-[11px] font-medium text-[#15594f]">
                              {room.roomTypeName}
                            </span>
                          )}
                          <div className="flex items-center gap-1.5 text-[12px] text-[#74817b] line-clamp-1">
                            <MapPin className="size-3.5 shrink-0 text-[#15594f]" />
                            <span>{room.address}</span>
                          </div>
                        </div>

                        {/* Specs */}
                        <div className="flex items-center gap-2 text-[11px] text-[#203c37]">
                          <span className="px-2 py-0.5 rounded-[4px] bg-[#f7f6f2] border border-[#e2e7e1]">
                            {room.area} m²
                          </span>
                          <span className="px-2 py-0.5 rounded-[4px] bg-[#f7f6f2] border border-[#e2e7e1]">
                            Tầng {room.floor}
                          </span>
                          {room.hasBalcony && (
                            <span className="px-2 py-0.5 rounded-[4px] bg-[#eaf2ed] text-[#15594f] font-medium border border-[#d2e4d7]">
                              Ban công
                            </span>
                          )}
                        </div>

                        <div className="pt-2 border-t border-[#e2e7e1] flex items-center justify-between">
                          <div>
                            <span className="text-base font-bold text-[#15594f]">
                              {formatCurrency(room.price, { showUnit: false })} đ
                            </span>
                            <span className="text-[11px] text-[#74817b]">/tháng</span>
                          </div>
                          <Link href={`/rooms/${room.id}`}>
                            <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#15594f] hover:underline">
                              Xem phòng <ArrowUpRight className="size-4" />
                            </span>
                          </Link>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Pagination Controls */}
            {filteredRooms.length > 0 && totalPages > 1 && (
              <div className="pt-6 border-t border-[#e2e7e1] flex items-center justify-between">
                <span className="text-[13px] text-[#74817b]">
                  Trang {currentPage} / {totalPages}
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={currentPage === 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    leftIcon={<ChevronLeft className="size-4" />}
                  >
                    Trước
                  </Button>
                  {Array.from({ length: totalPages }, (_, index) => index + 1).map((page) => (
                    <Button
                      key={page}
                      variant={currentPage === page ? "primary" : "outline"}
                      size="sm"
                      className="w-9 px-0"
                      onClick={() => setCurrentPage(page)}
                    >
                      {page}
                    </Button>
                  ))}
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={currentPage === totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    rightIcon={<ChevronRight className="size-4" />}
                  >
                    Sau
                  </Button>
                </div>
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}

export default function RoomsDiscoveryPage() {
  return (
    <React.Suspense
      fallback={
        <div className="min-h-screen bg-[#f7f6f2] flex items-center justify-center p-8 text-center text-[#74817b]">
          Đang tải danh sách phòng...
        </div>
      }
    >
      <RoomsDiscoveryContent />
    </React.Suspense>
  );
}