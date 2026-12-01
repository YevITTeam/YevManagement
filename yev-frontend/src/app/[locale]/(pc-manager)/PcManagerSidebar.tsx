"use client";

import { Link, usePathname } from "@/navigation";
import { useState } from "react";
import { useTranslations } from "next-intl";
import {
  Bot,
  Building2,
  Computer,
  HardDrive,
  Monitor,
  Package,
  ShieldCheck,
  Flag,
  Users,
  Layers,
  Settings,
  PanelLeftClose,
  History,
  QrCode,
  ClipboardCheck,
  Smartphone,
  ChevronDown,
  FolderTree,
  LayoutGrid,
  ScanLine,
  SlidersHorizontal,
  Usb,
} from "lucide-react";
import { sidebarDrawerClass, useSidebarCollapse } from "@/modules/common/hooks/useSidebarCollapse";
import { useAuth } from "@/modules/auth/context/AuthContext";
import { hasAnyPermission, hasPermission } from "@/modules/auth/lib/permissions";
import BrandLogo from "@/components/common/BrandLogo";

// PcAccessGuard only checks the module, so items are filtered by their screen's View permission to avoid 403 clicks.
// Screens combining two data types need either permission.
const navItems = [
  { key: "devices", href: "/pc", icon: Computer, group: "assets", permissions: ["Asset.Device.View"] },
  { key: "reports", href: "/pc/reports", icon: Flag, group: "assets", permissions: ["Asset.Report.View"] },
  { key: "usbLog", href: "/pc/usb-log", icon: Usb, group: "assets", permissions: ["Asset.UsbLog.View"] },
  { key: "ips", href: "/pc/ips", icon: Monitor, group: "assets", permissions: ["Asset.IpAddress.View", "Asset.IpPrefix.View"] },
  { key: "deviceTypes", href: "/pc/device-types", icon: HardDrive, group: "catalog", permissions: ["Asset.DeviceType.View"] },
  { key: "branches", href: "/pc/branches", icon: Building2, group: "catalog", permissions: ["Asset.Branch.View"] },
  { key: "deviceGroups", href: "/pc/device-groups", icon: Layers, group: "catalog", permissions: ["Asset.DeviceGroup.View"] },
  { key: "deviceDepartments", href: "/pc/device-departments", icon: Users, group: "catalog", permissions: ["Asset.DeviceDepartment.View"] },
  { key: "softwares", href: "/pc/softwares", icon: ShieldCheck, group: "assets", permissions: ["Asset.Software.View", "Asset.SoftwareGroup.View"] },
  { key: "suppliers", href: "/pc/suppliers", icon: Package, group: "catalog", permissions: ["Asset.Supplier.View"] },
  // Seeded for Admin only; other roles must be granted manually.
  { key: "auditTrail", href: "/pc/audit-trail", icon: History, group: "system", permissions: ["Asset.AuditTrail.View"] },
  { key: "serverCheck", href: "/pc/server-check", icon: QrCode, group: "checks", permissions: ["Asset.ServerCheck.View", "Asset.ServerCheck.Scan"] },
  { key: "inventory", href: "/pc/inventory", icon: ClipboardCheck, group: "checks", permissions: ["Asset.Inventory.View", "Asset.Inventory.Scan"] },
  { key: "appReleases", href: "/pc/app-releases", icon: Smartphone, group: "system", permissions: ["Asset.AppRelease.Manage"] },
  { key: "aiChat", href: "/pc/ai-chat", icon: Bot, group: "system", permissions: ["Asset.AiChat.Use"] },
  { key: "settings", href: "/pc/settings", icon: Settings, group: "system", permissions: ["Asset.Setting.View"] },
] as const;

// The group containing the current page is always open; "devices & software" is open by default.
const navGroups = [
  { id: "assets", labelKey: "pcGroupAssets", icon: LayoutGrid, defaultOpen: true },
  { id: "catalog", labelKey: "pcGroupCatalog", icon: FolderTree, defaultOpen: false },
  { id: "checks", labelKey: "pcGroupChecks", icon: ScanLine, defaultOpen: false },
  { id: "system", labelKey: "pcGroupSystem", icon: SlidersHorizontal, defaultOpen: false },
] as const;

export default function PcManagerSidebar() {
  const t = useTranslations("Navigation");
  const pathname = usePathname() || "";
  const { user } = useAuth();
  const { collapsed, toggle, mobileOpen } = useSidebarCollapse();
  // User toggles override the default open state.
  const [openOverride, setOpenOverride] = useState<Record<string, boolean>>({});

  return (
    <aside
      className={`print:hidden fixed left-0 top-0 z-40 flex h-screen flex-col border-r border-line bg-page py-4 transition-[width,transform] duration-200 ${sidebarDrawerClass(mobileOpen)} ${collapsed ? "w-[4.5rem]" : "w-[13.75rem]"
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
                <div className="whitespace-nowrap text-[10px] font-medium uppercase tracking-[0.12em] text-fg-muted">{t("pcManagerTagline")}</div>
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

      {/* overflow-x-clip, not hidden: hidden creates a scroll container that scrollIntoView() can shift sideways and get stuck. */}
      <nav className="mt-4 flex-1 overflow-y-auto overflow-x-clip">
        {navGroups.map((group, groupIndex) => {
          const items = navItems
            .filter((item) => item.group === group.id && hasAnyPermission(user, [...item.permissions]))
            .map((baseItem) => {
              // Scan-only roles lack View, so the report page would 403; send them straight to the scan page.
              const item =
                baseItem.key === "serverCheck" && !hasPermission(user, "Asset.ServerCheck.View")
                  ? { ...baseItem, href: "/pc/server-check/scan" }
                  : baseItem.key === "inventory" && !hasPermission(user, "Asset.Inventory.View")
                    ? { ...baseItem, href: "/pc/inventory/scan" }
                    : baseItem;
              // Root "/pc" handled separately so it doesn't match every child route.
              const isActive =
                item.href === "/pc" ? pathname === item.href : pathname === item.href || pathname.startsWith(item.href + "/");
              return { item, isActive };
            });
          if (items.length === 0) return null;

          const hasActive = items.some((entry) => entry.isActive);
          const isOpen = collapsed || (openOverride[group.id] ?? (hasActive || group.defaultOpen));

          const linkClassName = (isActive: boolean) =>
            collapsed
              ? `flex min-w-0 items-center justify-center gap-3 border-l-4 py-2 text-sm font-medium transition group active:bg-fill-deep ${
                  isActive
                    ? "border-brand bg-fill-strong text-fg"
                    : "border-transparent text-fg-muted hover:bg-fill-strong hover:text-fg"
                }`
              : `flex min-w-0 items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition group active:bg-fill-deep ${
                  isActive ? "bg-fill-strong text-fg" : "text-fg-muted hover:bg-fill-strong hover:text-fg"
                }`;

          const links = items.map(({ item, isActive }) => (
            <Link
              key={item.key}
              href={item.href}
              // Prefetch off: with static export + [locale] routing the RSC prefetch URLs 301 then 404 and
              // just clog the browser connection pool. Verify in the Network tab before re-enabling.
              prefetch={false}
              title={t(item.key)}
              className={linkClassName(isActive)}
            >
              <item.icon size={collapsed ? 18 : 16} className={`shrink-0 transition-transform duration-200 motion-safe:group-hover:scale-110 ${isActive ? "text-brand" : "text-fg-subtle"}`} />
              {!collapsed && <span className="truncate">{t(item.key)}</span>}
            </Link>
          ));

          // Collapsed: flat icon-only menu, groups separated by thin dividers.
          if (collapsed) {
            return (
              <div key={group.id} className={groupIndex > 0 ? "mt-1 border-t border-line pt-1" : ""}>
                {links}
              </div>
            );
          }

          return (
            <div key={group.id} className="px-3">
              <button
                type="button"
                onClick={() => setOpenOverride((current) => ({ ...current, [group.id]: !isOpen }))}
                aria-expanded={isOpen}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-semibold text-fg transition hover:bg-fill-strong"
              >
                <group.icon size={16} className="shrink-0 text-fg-muted" />
                <span className="flex-1 truncate text-left">{t(group.labelKey)}</span>
                {!isOpen && hasActive && <span className="h-1.5 w-1.5 rounded-full bg-[#e3000f]" />}
                <ChevronDown size={14} className={`shrink-0 text-fg-subtle transition-transform ${isOpen ? "" : "-rotate-90"}`} />
              </button>
              {isOpen && <div className="motion-safe:animate-pop-in ml-[1.15rem] space-y-0.5 border-l border-line pb-1 pl-2">{links}</div>}
            </div>
          );
        })}
      </nav>

      <div className={`mt-auto border-t border-line pt-3 ${collapsed ? "px-2" : "px-5"}`}>
        {collapsed ? (
          <div className="flex justify-center">
            <div
              className="flex h-9 w-9 items-center justify-center bg-[#e3000f] text-sm font-semibold text-white"
              title="Quản trị viên"
            >
              QT
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-3 rounded-none bg-card p-3">
            <div className="flex h-9 w-9 items-center justify-center bg-[#e3000f] text-sm font-semibold text-white">
              QT
            </div>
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