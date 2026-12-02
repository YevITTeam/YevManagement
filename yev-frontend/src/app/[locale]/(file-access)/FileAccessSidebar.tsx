"use client";

import { Link, usePathname } from "@/navigation";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronDown, FolderTree, Lightbulb, PanelLeftClose, ScanSearch, Search, Server, SlidersHorizontal, User, Users } from "lucide-react";
import { sidebarDrawerClass, useSidebarCollapse } from "@/modules/common/hooks/useSidebarCollapse";
import BrandLogo from "@/components/common/BrandLogo";

// Every item needs only FileAccess.Folder.View, which the layout guard already checked.
const navItems = [
  { key: "fileAccessFolders", href: "/file-access", icon: FolderTree, group: "lookup" },
  { key: "fileAccessUsers", href: "/file-access/users", icon: User, group: "lookup" },
  { key: "fileAccessGroups", href: "/file-access/groups", icon: Users, group: "lookup" },
  { key: "fileAccessAdvisor", href: "/file-access/advisor", icon: Lightbulb, group: "lookup" },
  { key: "fileAccessScan", href: "/file-access/scan", icon: ScanSearch, group: "system" },
  { key: "fileAccessServers", href: "/file-access/servers", icon: Server, group: "system" },
] as const;

// The group containing the current page is always open.
const navGroups = [
  { id: "lookup", labelKey: "fileAccessGroupLookup", icon: Search, defaultOpen: true },
  { id: "system", labelKey: "fileAccessGroupSystem", icon: SlidersHorizontal, defaultOpen: false },
] as const;

export default function FileAccessSidebar() {
  const t = useTranslations("Navigation");
  const pathname = usePathname() || "";
  const { collapsed, toggle, mobileOpen } = useSidebarCollapse();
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
            <div className="flex min-w-0 items-center gap-3">
              <BrandLogo className="h-8 w-10 shrink-0" />
              <div className="min-w-0">
                <div className="text-base font-semibold leading-tight text-fg">YEV IT</div>
                <div className="truncate text-[10px] font-medium uppercase tracking-[0.12em] text-fg-muted">{t("fileAccessManagerTagline")}</div>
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
            .filter((item) => item.group === group.id)
            .map((item) => ({
              item,
              // Root handled separately so it doesn't match every child route.
              isActive: item.href === "/file-access" ? pathname === item.href : pathname === item.href || pathname.startsWith(item.href + "/"),
            }));

          const hasActive = items.some((entry) => entry.isActive);
          const isOpen = collapsed || (openOverride[group.id] ?? (hasActive || group.defaultOpen));

          const links = items.map(({ item, isActive }) => (
            <Link
              key={item.key}
              href={item.href}
              prefetch={false}
              title={t(item.key)}
              aria-current={isActive ? "page" : undefined}
              className={
                collapsed
                  ? `flex min-w-0 items-center justify-center gap-3 border-l-4 py-2 text-sm font-medium transition group active:bg-fill-deep ${isActive ? "border-brand bg-fill-strong text-fg" : "border-transparent text-fg-muted hover:bg-fill-strong hover:text-fg"
                  }`
                  : `flex min-w-0 items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition group active:bg-fill-deep ${isActive ? "bg-fill-strong text-fg" : "text-fg-muted hover:bg-fill-strong hover:text-fg"
                  }`
              }
            >
              <item.icon size={collapsed ? 18 : 16} className={`shrink-0 transition-transform duration-200 motion-safe:group-hover:scale-110 ${isActive ? "text-brand" : "text-fg-subtle"}`} />
              {!collapsed && <span className="truncate">{t(item.key)}</span>}
            </Link>
          ));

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
    </aside>
  );
}
