"use client";

import { useEffect, useState } from "react";
import { Link, useRouter, usePathname } from "@/navigation";
import { useTranslations } from "next-intl";
import { ChevronDown, ChevronUp, KeyRound, LogIn, LogOut, Menu, RefreshCw, Settings } from "lucide-react";
import { toast } from "react-toastify";
import { useAuth } from "@/modules/auth/context/AuthContext";
import { hasAnyPermission, IDENTITY_ADMIN_PERMISSIONS } from "@/modules/auth/lib/permissions";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import ThemeToggle from "@/components/ThemeToggle";
import BrandLogo from "@/components/common/BrandLogo";
import { useHeaderCollapse } from "@/modules/common/hooks/useHeaderCollapse";
import { setSidebarMobileOpen, useSidebarCollapse } from "@/modules/common/hooks/useSidebarCollapse";

export default function Header() {
  const t = useTranslations("Header");
  const pathname = usePathname() || "";
  // Scan pages use a kiosk layout without Sidebar ((pc-scan)/layout.tsx); excluding them avoids a phantom left gap.
  const hasSidebar =
    (pathname.startsWith("/pc") &&
      !pathname.startsWith("/pc/server-check/scan") &&
      !pathname.startsWith("/pc/inventory/scan")) ||
    pathname.startsWith("/ot") ||
    pathname.startsWith("/workflow") ||
    pathname.startsWith("/file-access") ||
    pathname.startsWith("/admin");
  const { mobileOpen } = useSidebarCollapse();
  const { user, isLoading, refreshUser, logout } = useAuth();
  const { collapsed, toggle } = useHeaderCollapse();
  const [isRefreshing, setIsRefreshing] = useState(false);
  const router = useRouter();

  const canSeeAdmin = hasAnyPermission(user, IDENTITY_ADMIN_PERMISSIONS);

  // Navigating from the drawer should land on the page, not leave the drawer over it.
  useEffect(() => {
    setSidebarMobileOpen(false);
  }, [pathname]);

  const handleLogout = () => {
    logout();
    router.push("/login");
  };

  // Lets an admin see newly granted role permissions immediately without reopening the tab.
  const handleRefreshPermissions = async () => {
    setIsRefreshing(true);
    try {
      await refreshUser();
      toast.success("Đã làm mới quyền — vui lòng thử lại thao tác vừa rồi.");
    } catch {
      toast.error("Không thể làm mới quyền. Vui lòng thử lại.");
    } finally {
      setIsRefreshing(false);
    }
  };

  return (
    <>
      {/* Collapsed: only a small top-right tab remains so content gets the full height. */}
      {collapsed && (
        <button
          type="button"
          onClick={toggle}
          title={t("showHeader")}
          aria-label={t("showHeader")}
          className="motion-safe:animate-page-in print:hidden fixed right-4 top-0 z-40 flex h-5 w-10 cursor-pointer items-center justify-center rounded-b-md border border-t-0 border-line bg-card text-fg-muted shadow-sm transition hover:text-brand"
        >
          <ChevronDown className="h-3.5 w-3.5" />
        </button>
      )}
      {hasSidebar && mobileOpen && (
        <div className="print:hidden fixed inset-0 z-[35] bg-black/40 md:hidden" onClick={() => setSidebarMobileOpen(false)} aria-hidden />
      )}
    <header
      className={`print:hidden sticky top-0 z-30 overflow-hidden bg-page/95 backdrop-blur transition-all duration-300 ${collapsed ? "h-0 border-b-0" : "h-12 border-b border-line"} ${hasSidebar ? "ml-auto w-[calc(100%-var(--sidebar-w))]" : "w-full"
        }`}
      aria-hidden={collapsed}
    >
      <div className="mx-auto flex h-12 max-w-7xl items-center justify-between gap-2 px-3 sm:px-6 lg:px-8">
        <div className="flex items-center gap-1">
          {hasSidebar && (
            <button
              type="button"
              onClick={() => setSidebarMobileOpen(true)}
              title={t("openMenu")}
              aria-label={t("openMenu")}
              className="cursor-pointer rounded-md p-2 text-fg-muted transition hover:bg-fill md:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
          )}
          {/* The only way back to the home page: the sidebar logo is just its expand button.
              No prefetch: with static export + [locale], RSC payload URLs don't match the files in out/ and 404. */}
          <Link href="/" prefetch={false} title={t("productName")} className="flex items-center gap-3">
            <BrandLogo className="h-8 w-10" />
            <div className={`leading-tight ${hasSidebar ? "hidden lg:block" : ""}`}>
              <div className="whitespace-nowrap text-sm font-semibold text-fg">{t("productName")}</div>
              <div className="hidden whitespace-nowrap text-[10px] font-medium uppercase tracking-[0.2em] text-fg-muted lg:block">
                {t("tagline")}
              </div>
            </div>
          </Link>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <ThemeToggle />
          <LanguageSwitcher />

          {isLoading ? (
            <div className="h-9 w-40 animate-pulse rounded-md bg-fill-strong" />
          ) : user ? (
            <>
              <button
                type="button"
                onClick={handleRefreshPermissions}
                disabled={isRefreshing}
                title={t("refreshPermissionsTitle")}
                className="cursor-pointer flex items-center gap-2 rounded-lg border border-line bg-card px-2.5 py-1.5 text-xs font-semibold text-fg-muted transition hover:border-brand/30 hover:text-brand disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RefreshCw className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`} />
                <span className="hidden whitespace-nowrap xl:inline">{t("refreshPermissions")}</span>
              </button>

              {canSeeAdmin && (
                <Link
                  href="/admin"
                  // No prefetch: with static export + [locale], RSC payload URLs don't match the files in out/ and 404.
                  prefetch={false}
                  className="hidden items-center gap-2 rounded-lg border border-brand/15 bg-[#fff5f5] px-2.5 py-1.5 text-xs font-semibold text-brand transition hover:border-brand/30 hover:bg-[#ffe8e8] sm:flex dark:bg-brand-tint dark:hover:bg-brand-ring"
                >
                  <Settings className="h-4 w-4" />
                  <span>{t("admin")}</span>
                </Link>
              )}

              <div className="flex items-center gap-2 border-l border-line pl-2 sm:gap-3 sm:pl-3">
                <div className="hidden whitespace-nowrap text-right lg:block">
                  <p className="text-xs font-semibold leading-tight text-fg">{user.fullName}</p>
                  <p className="text-[11px] leading-tight text-fg-muted">{user.userName}</p>
                </div>

                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#191c1e] text-xs font-semibold text-white dark:bg-fill-deep">
                  {user.fullName?.charAt(0)?.toUpperCase() ?? "U"}
                </div>

                {user.isLocalAccount && (
                  <Link
                    href="/doi-mat-khau"
                    prefetch={false}
                    title={t("changePassword")}
                    aria-label={t("changePassword")}
                    className="flex items-center rounded-lg border border-transparent p-2 text-fg-muted transition hover:border-line hover:text-brand"
                  >
                    <KeyRound className="h-4 w-4" />
                  </Link>
                )}

                <button
                  type="button"
                  onClick={handleLogout}
                  title={t("logout")}
                  className="cursor-pointer flex items-center gap-1.5 rounded-lg border border-transparent p-2 text-fg-muted transition hover:border-line hover:text-brand"
                >
                  <LogOut className="h-4 w-4" />
                  <span className="sr-only">{t("logout")}</span>
                </button>

                <button
                  type="button"
                  onClick={toggle}
                  title={t("hideHeader")}
                  aria-label={t("hideHeader")}
                  className="cursor-pointer flex items-center rounded-lg border border-transparent p-2 text-fg-muted transition hover:border-line hover:text-fg"
                >
                  <ChevronUp className="h-4 w-4" />
                </button>
              </div>
            </>
          ) : (
            !pathname.startsWith("/login") && (
              <Link
                href="/login"
                prefetch={false}
                className="flex items-center gap-1.5 rounded-lg border border-line bg-card px-2.5 py-1.5 text-xs font-semibold text-fg transition hover:border-brand/30 hover:text-brand"
              >
                <LogIn className="h-4 w-4" />
                <span className="whitespace-nowrap">{t("login")}</span>
              </Link>
            )
          )}
        </div>
      </div>
    </header>
    </>
  );
}