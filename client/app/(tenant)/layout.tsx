"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { PublicNavbar } from "@/components/tenant/public-navbar";
import { Footer } from "@/components/tenant/footer";
import { PortalSidebar } from "@/components/tenant/portal-sidebar";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { AUTH_CHANGE_EVENT, getCurrentUser, logout } from "@/lib/auth";
import { ResponsivePortalProvider } from "@/components/ui/responsive-portal-navigation";

function TenantLayoutContent({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [logoutModalOpen, setLogoutModalOpen] = React.useState(false);

  const currentPath = pathname ?? "";

  // Check if current route is part of tenant personal portal (/tenant/*)
  const isPortalRoute = currentPath.startsWith("/tenant");

  // User session state
  const [currentUser, setCurrentUser] = React.useState<{
    id: string;
    fullName: string;
    email: string;
    role: string;
    avatar?: string;
  } | null>(null);

  React.useEffect(() => {
    const syncUser = () => {
      try {
        const user = getCurrentUser();
        if (user) {
          setCurrentUser({
            id: user.id,
            fullName: user.fullName,
            email: user.email,
            role: user.role,
            avatar: user.avatarUrl ?? undefined,
          });
        } else {
          setCurrentUser(null);
        }
      } catch {
        // LocalStorage access failure fallback
      }
    };

    const handle = requestAnimationFrame(syncUser);
    window.addEventListener(AUTH_CHANGE_EVENT, syncUser);
    window.addEventListener("storage", syncUser);

    return () => {
      cancelAnimationFrame(handle);
      window.removeEventListener(AUTH_CHANGE_EVENT, syncUser);
      window.removeEventListener("storage", syncUser);
    };
  }, [isPortalRoute]);

  function handleConfirmLogout() {
    setCurrentUser(null);
    setLogoutModalOpen(false);
    // Xoá mọi dữ liệu tài khoản trên thiết bị và tải lại trang đăng nhập.
    void logout();
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#f7f6f2] text-[#203c37]">
      {/* 1. Global Public / Portal Top Navbar (h-[88px]) */}
      <PublicNavbar
        currentUser={currentUser}
        onLogout={() => setLogoutModalOpen(true)}
        isPortalRoute={isPortalRoute}
      />

      {/* 2. Main Body Shell */}
      {isPortalRoute ? (
        // Two-column layout for Tenant Portal (/tenant/*)
        <div className="flex-1 flex max-w-[1440px] w-full mx-auto">
          {/* 236px Fixed Portal Sidebar */}
          <PortalSidebar onLogout={() => setLogoutModalOpen(true)} />

          {/* Portal Workspace Content Area */}
          <main className="flex-1 min-w-0 p-3 sm:p-4 md:p-6 lg:p-8 bg-[#f7f6f2] overflow-y-auto">
            {children}
          </main>
        </div>
      ) : (
        // Full-width layout for public pages (/, /rooms, /roommates, /about, /privacy, /terms)
        <main className="flex-1 min-w-0 w-full">{children}</main>
      )}

      {/* 3. Global Footer (Rendered on public pages) */}
      {!isPortalRoute && <Footer />}

      {/* 4. Logout Confirmation Dialog (Frame 44:62558) */}
      <Modal
        isOpen={logoutModalOpen}
        onClose={() => setLogoutModalOpen(false)}
        title="Xác nhận đăng xuất"
        description="Bạn có chắc chắn muốn đăng xuất khỏi tài khoản 5K-Rental Manager hiện tại?"
        size="sm"
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setLogoutModalOpen(false)}
            >
              Hủy bỏ
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={handleConfirmLogout}
            >
              Đăng xuất
            </Button>
          </>
        }
      >
        <p className="text-[13px] text-[#74817b]">
          Phiên làm việc hiện tại của bạn sẽ kết thúc. Bạn sẽ cần nhập lại email
          và mật khẩu để truy cập tiếp các dữ liệu cá nhân.
        </p>
      </Modal>
    </div>
  );
}

export default function TenantLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <React.Suspense fallback={<div className="min-h-screen bg-[#f7f6f2]">{children}</div>}>
      <ResponsivePortalProvider>
        <TenantLayoutContent>{children}</TenantLayoutContent>
      </ResponsivePortalProvider>
    </React.Suspense>
  );
}
