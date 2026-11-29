"use client";

import * as React from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight } from "lucide-react";

const SHOWCASE_IMAGES = [
  { src: "/images/auth-showcase/showcase-01.webp", alt: "Không gian sống 5K-Rental 1" },
  { src: "/images/auth-showcase/showcase-02.jpg", alt: "Không gian sống 5K-Rental 2" },
  { src: "/images/auth-showcase/showcase-03.jpg", alt: "Không gian sống 5K-Rental 3" },
  { src: "/images/auth-showcase/showcase-04.jpg", alt: "Không gian sống 5K-Rental 4" },
  { src: "/images/auth-showcase/showcase-05.jpg", alt: "Không gian sống 5K-Rental 5" },
  { src: "/images/auth-showcase/showcase-06.jpg", alt: "Không gian sống 5K-Rental 6" },
  { src: "/images/auth-showcase/showcase-07.jpg", alt: "Không gian sống 5K-Rental 7" },
  { src: "/images/auth-showcase/showcase-08.jpg", alt: "Không gian sống 5K-Rental 8" },
  { src: "/images/auth-showcase/showcase-09.jpg", alt: "Không gian sống 5K-Rental 9" },
  { src: "/images/auth-showcase/showcase-10.jpg", alt: "Không gian sống 5K-Rental 10" },
];

export function AuthShowcaseSlider() {
  const [activeIndex, setActiveIndex] = React.useState(0);
  const [dragOffset, setDragOffset] = React.useState(0);
  const [isDragging, setIsDragging] = React.useState(false);
  const [isHovered, setIsHovered] = React.useState(false);
  const dragStartXRef = React.useRef<number | null>(null);
  const pointerIdRef = React.useRef<number | null>(null);
  const total = SHOWCASE_IMAGES.length;

  const goTo = React.useCallback(
    (nextIndex: number) => {
      setActiveIndex(((nextIndex % total) + total) % total);
    },
    [total]
  );

  // Tự động trượt mỗi 3.5 giây (tạm dừng khi đang kéo hoặc rê chuột xem ảnh)
  React.useEffect(() => {
    if (isDragging || isHovered) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % total);
    }, 3500);

    return () => window.clearInterval(timer);
  }, [activeIndex, isDragging, isHovered, total]);

  const preventContextAndDrag = (e: React.SyntheticEvent) => {
    e.preventDefault();
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Chỉ cho kéo bằng chuột trái hoặc cảm ứng, bỏ qua nếu bấm vào nút điều hướng
    if (e.button !== 0 && e.pointerType === "mouse") return;
    if ((e.target as HTMLElement).closest("button")) return;
    dragStartXRef.current = e.clientX;
    pointerIdRef.current = e.pointerId;
    setIsDragging(true);
    setDragOffset(0);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || dragStartXRef.current === null) return;
    setDragOffset(e.clientX - dragStartXRef.current);
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    if (pointerIdRef.current !== null && e.currentTarget.hasPointerCapture(pointerIdRef.current)) {
      e.currentTarget.releasePointerCapture(pointerIdRef.current);
    }
    const threshold = 45;
    if (dragOffset <= -threshold) {
      goTo(activeIndex + 1);
    } else if (dragOffset >= threshold) {
      goTo(activeIndex - 1);
    }
    dragStartXRef.current = null;
    pointerIdRef.current = null;
    setIsDragging(false);
    setDragOffset(0);
  };

  return (
    <div
      className="relative z-10 my-6 flex-1 min-h-[280px] w-full rounded-[20px] overflow-hidden border border-white/15 bg-[#0c2f2b]/50 shadow-xl group select-none cursor-grab active:cursor-grabbing touch-pan-y"
      onContextMenu={preventContextAndDrag}
      onDragStart={preventContextAndDrag}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
    >
      {/* Slide track */}
      <div
        className={`absolute inset-0 flex h-full w-full ${
          isDragging ? "transition-none" : "transition-transform duration-700 ease-in-out"
        }`}
        style={{
          transform: `translateX(calc(-${activeIndex * 100}% + ${dragOffset}px))`,
        }}
      >
        {SHOWCASE_IMAGES.map((item, idx) => (
          <div
            key={item.src}
            className="relative h-full w-full shrink-0 overflow-hidden"
            onContextMenu={preventContextAndDrag}
          >
            <Image
              src={item.src}
              alt={item.alt}
              fill
              sizes="(min-width: 1024px) 538px, 100vw"
              priority={idx === 0}
              unoptimized
              draggable={false}
              onContextMenu={preventContextAndDrag}
              onDragStart={preventContextAndDrag}
              className="object-cover select-none pointer-events-none transition-transform duration-700 ease-out group-hover:scale-110"
            />
          </div>
        ))}
      </div>

      {/* Subtle gradient overlay inside placeholder */}
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0c2f2b]/65 via-transparent to-[#15594f]/20"
        aria-hidden="true"
      />

      {/* Manual Prev / Next buttons */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          goTo(activeIndex - 1);
        }}
        aria-label="Ảnh trước"
        className="absolute left-3 top-1/2 -translate-y-1/2 z-20 size-9 rounded-full bg-black/35 hover:bg-black/60 text-white flex items-center justify-center backdrop-blur-xs transition-all opacity-80 group-hover:opacity-100 cursor-pointer"
      >
        <ChevronLeft className="size-5" />
      </button>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          goTo(activeIndex + 1);
        }}
        aria-label="Ảnh tiếp theo"
        className="absolute right-3 top-1/2 -translate-y-1/2 z-20 size-9 rounded-full bg-black/35 hover:bg-black/60 text-white flex items-center justify-center backdrop-blur-xs transition-all opacity-80 group-hover:opacity-100 cursor-pointer"
      >
        <ChevronRight className="size-5" />
      </button>

      {/* Slide indicators */}
      <div
        className="absolute bottom-3.5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-black/30 backdrop-blur-xs"
        onContextMenu={preventContextAndDrag}
      >
        {SHOWCASE_IMAGES.map((item, idx) => (
          <button
            key={item.src}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goTo(idx);
            }}
            aria-label={`Xem ảnh ${idx + 1}`}
            className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
              idx === activeIndex
                ? "w-5 bg-white"
                : "w-1.5 bg-white/45 hover:bg-white/75"
            }`}
          />
        ))}
      </div>
    </div>
  );
}
