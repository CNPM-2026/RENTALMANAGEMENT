"use client";

import * as React from "react";
import { Menu, X } from "lucide-react";
import { cn } from "@/lib/utils";

interface ResponsivePortalContextValue {
  isOpen: boolean;
  setIsOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

const ResponsivePortalContext =
  React.createContext<ResponsivePortalContextValue | null>(null);

export function ResponsivePortalProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [isOpen, setIsOpen] = React.useState(false);

  React.useEffect(() => {
    if (!isOpen) return;

    const originalOverflow = document.body.style.overflow;
    const desktopBreakpoint = window.matchMedia("(min-width: 1280px)");
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsOpen(false);
    };
    const closeOnDesktop = () => {
      if (desktopBreakpoint.matches) setIsOpen(false);
    };

    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", closeOnEscape);
    desktopBreakpoint.addEventListener("change", closeOnDesktop);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", closeOnEscape);
      desktopBreakpoint.removeEventListener("change", closeOnDesktop);
    };
  }, [isOpen]);

  return (
    <ResponsivePortalContext.Provider value={{ isOpen, setIsOpen }}>
      {children}
    </ResponsivePortalContext.Provider>
  );
}

function useResponsivePortal() {
  const context = React.useContext(ResponsivePortalContext);
  if (!context) {
    throw new Error(
      "Responsive portal navigation must be used inside ResponsivePortalProvider."
    );
  }
  return context;
}

export function MobilePortalMenuButton() {
  const { setIsOpen } = useResponsivePortal();

  return (
    <button
      type="button"
      aria-label="Mở menu điều hướng"
      className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-[#203c37] hover:bg-[#f7f6f2] xl:hidden"
      onClick={() => setIsOpen(true)}
    >
      <Menu className="size-5" />
    </button>
  );
}

export function ResponsiveSidebar({
  children,
  className,
  title = "Điều hướng",
}: {
  children: React.ReactNode;
  className?: string;
  title?: string;
}) {
  const { isOpen, setIsOpen } = useResponsivePortal();

  return (
    <>
      <aside className={cn("hidden xl:flex", className)}>{children}</aside>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex xl:hidden" role="presentation">
          <button
            type="button"
            className="absolute inset-0 bg-black/40"
            aria-label="Đóng menu điều hướng"
            onClick={() => setIsOpen(false)}
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className="relative z-10 flex h-full max-h-[100dvh] w-[min(88vw,320px)] flex-col overflow-y-auto bg-white shadow-xl"
            onClick={(event) => {
              if (event.target instanceof Element && event.target.closest("a")) {
                setIsOpen(false);
              }
            }}
          >
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#e2e7e1] bg-white px-4 py-3">
              <span className="text-sm font-semibold text-[#203c37]">{title}</span>
              <button
                type="button"
                aria-label="Đóng menu điều hướng"
                className="inline-flex size-9 items-center justify-center rounded-lg text-[#74817b] hover:bg-[#f7f6f2]"
                onClick={() => setIsOpen(false)}
              >
                <X className="size-5" />
              </button>
            </div>
            <div className="min-h-0 flex-1">{children}</div>
          </aside>
        </div>
      )}
    </>
  );
}
