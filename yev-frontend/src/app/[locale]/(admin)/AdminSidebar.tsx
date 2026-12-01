"use client";

import { Link, usePathname } from "@/navigation";
import { useTranslations } from "next-intl";
import { LayoutGrid, PanelLeftClose } from "lucide-react";
import { sidebarDrawerClass, useSidebarCollapse } from "@/modules/common/hooks/useSidebarCollapse";
import { useAuth } from "@/modules/auth/context/AuthContext";
import { hasPermission } from "@/modules/auth/lib/permissions";
import { adminNavItems } from "@/modules/auth/lib/adminNav";
import BrandLogo from "@/components/common/BrandLogo";

export default function AdminSidebar() {
  const t = useTranslations("Navigation");
  const pathname = usePathname() || "";
  const { user } = useAuth();
  const { collapsed, toggle, mobileOpen } = useSidebarCollapse();

  const items = [
    { key: "adminOverview" as const, href: "/admin", icon: LayoutGrid },
    ...adminNavItems.filter((item) => hasPermission(user, item.permission)),
  ];

  const linkClassName = (isActive: boolean) =>
    collapsed
      ? `flex min-w-0 items-center justify-center gap-3 border-l-4 py-3 text-sm font-medium transition group active:bg-fill-deep ${
          isActive
            ? "border-brand bg-fill-strong text-fg"
            : "border-transparent text-fg-muted hover:bg-fill-strong hover:text-fg"
        }`
      : `flex min-w-0 items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition group active:bg-fill-deep ${
          isActive ? "bg-fill-strong text-fg" : "text-fg-muted hover:bg-fill-strong hover:text-fg"
        }`;

  return (
    <aside
      className={`print:hidden fixed left-0 top-0 z-40 flex h-screen flex-col border-r border-line bg-page py-4 transition-[width,transform] duration-200 ${sidebarDrawerClass(mobileOpen)} ${
        collapsed ? "w-[4.5rem]" : "w-[13.75rem]"
      }`}
    >
      <div className={`flex items-center ${collapsed ? "justify-center px-2" : "justify-between px-5"}`}>
        {collapsed ? (
          <button
            type="button"
            onClick={toggle}
            title={t("expandSidebar")}
            aria-label={t("expandSidebar")}
            className="cursor-pointer flex h-8 w-8 shrink-0 items-center justify-center transition hover:opacity-90"
          >
            <BrandLogo />
          </button>
        ) : (
          <>
            <div className="flex items-center gap-3">
              <BrandLogo className="h-8 w-10" />
              <div>
                <div className="text-base font-semibold leading-tight text-fg">YEV IT</div>
                <div className="whitespace-nowrap text-[10px] font-medium uppercase tracking-[0.12em] text-fg-muted">
                  {t("adminManagerTagline")}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={toggle}
              title={t("collapseSidebar")}
              aria-label={t("collapseSidebar")}
              className="cursor-pointer flex h-8 w-8 shrink-0 items-center justify-center text-fg-muted transition hover:bg-fill-strong hover:text-fg"
            >
              <PanelLeftClose size={18} />
            </button>
          </>
        )}
      </div>

      <nav className={`mt-4 flex-1 space-y-0.5 overflow-y-auto overflow-x-clip ${collapsed ? "" : "px-3"}`}>
        {items.map((item) => {
          const isActive = item.href === "/admin" ? pathname === item.href : pathname === item.href || pathname.startsWith(item.href + "/");
          return (
            <Link key={item.key} href={item.href} prefetch={false} title={t(item.key)} className={linkClassName(isActive)}>
              <item.icon size={18} className={`shrink-0 transition-transform duration-200 motion-safe:group-hover:scale-110 ${isActive ? "text-brand" : "text-fg-subtle"}`} />
              {!collapsed && <span className="truncate">{t(item.key)}</span>}
            </Link>
          );
        })}
      </nav>

      <div className={`mt-auto border-t border-line pt-3 ${collapsed ? "px-2" : "px-5"}`}>
        {collapsed ? (
          <div className="flex justify-center">
            <div className="flex h-9 w-9 items-center justify-center bg-[#e3000f] text-sm font-semibold text-white" title="Quản trị viên">
              QT
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-3 rounded-none bg-card p-3">
            <div className="flex h-9 w-9 items-center justify-center bg-[#e3000f] text-sm font-semibold text-white">QT</div>
            <div>
              <div className="text-sm font-semibold text-fg">Quản trị viên</div>
              <div className="text-xs text-fg-muted">Phòng IT</div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
