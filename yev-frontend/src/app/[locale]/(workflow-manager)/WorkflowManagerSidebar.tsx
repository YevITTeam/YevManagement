"use client";

import { Link, usePathname } from "@/navigation";
import { useState } from "react";
import { useTranslations } from "next-intl";
import {
  Network,
  Layers,
  Users,
  FolderCog,
  Database,
  FileStack,
  PanelLeftClose,
  ClipboardList,
  Repeat,
  PenTool,
  Settings,
  ChevronDown,
  Inbox,
  Building2,
  FolderTree,
  SlidersHorizontal,
} from "lucide-react";
import { sidebarDrawerClass, useSidebarCollapse } from "@/modules/common/hooks/useSidebarCollapse";
import { useAuth } from "@/modules/auth/context/AuthContext";
import { hasAnyPermission } from "@/modules/auth/lib/permissions";
import BrandLogo from "@/components/common/BrandLogo";

// Sidebar groups, ordered by how often each is used: own requests first, then org data, forms, system.
// An item shows when the user holds any of its permissions; groups with no visible item are hidden.
// The group containing the current page is always open; "requests" is open by default.
const navGroups = [
  {
    id: "requests",
    labelKey: "workflowGroupRequests",
    icon: Inbox,
    defaultOpen: true,
    items: [
      { key: "workflowRequests", href: "/workflow/requests", icon: ClipboardList, permissions: ["Workflow.Request.Create"] },
      { key: "workflowDelegations", href: "/workflow/delegations", icon: Repeat, permissions: ["Workflow.Request.Create"] },
      { key: "workflowSignature", href: "/workflow/signature", icon: PenTool, permissions: ["Workflow.Signature.Update"] },
    ],
  },
  {
    id: "organization",
    labelKey: "workflowGroupOrganization",
    icon: Building2,
    defaultOpen: false,
    items: [
      { key: "workflowEmployees", href: "/workflow/employees", icon: Users, permissions: ["Workflow.Organization.View"] },
      { key: "workflowOrgUnits", href: "/workflow", icon: Network, permissions: ["Workflow.Organization.View"] },
      { key: "workflowOrgSettings", href: "/workflow/org-settings", icon: Layers, permissions: ["Workflow.Organization.View"] },
    ],
  },
  {
    id: "forms",
    labelKey: "workflowGroupForms",
    icon: FolderTree,
    defaultOpen: false,
    items: [
      { key: "workflowFormDefinitions", href: "/workflow/form-definitions", icon: FileStack, permissions: ["Workflow.FormDesign.View"] },
      { key: "workflowFormCategories", href: "/workflow/form-categories", icon: FolderCog, permissions: ["Workflow.FormDesign.View"] },
      { key: "workflowFormDataSources", href: "/workflow/form-data-sources", icon: Database, permissions: ["Workflow.Setting.Manage"] },
    ],
  },
  {
    id: "system",
    labelKey: "workflowGroupSystem",
    icon: SlidersHorizontal,
    defaultOpen: false,
    items: [{ key: "workflowSettings", href: "/workflow/settings", icon: Settings, permissions: ["Workflow.Setting.Manage"] }],
  },
] as const;

export default function WorkflowManagerSidebar() {
  const t = useTranslations("Navigation");
  const pathname = usePathname() || "";
  const { user } = useAuth();
  const { collapsed, toggle, mobileOpen } = useSidebarCollapse();
  // User toggles override the default open state.
  const [openOverride, setOpenOverride] = useState<Record<string, boolean>>({});

  // Groups with no item the user may see are dropped, so their header never shows up empty.
  const visibleGroups = navGroups
    .map((group) => ({ ...group, items: group.items.filter((item) => hasAnyPermission(user, [...item.permissions])) }))
    .filter((group) => group.items.length > 0);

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
                <div className="whitespace-nowrap text-[10px] font-medium uppercase tracking-[0.12em] text-fg-muted">{t("workflowManagerTagline")}</div>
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

      <nav className="mt-4 flex-1 overflow-y-auto overflow-x-clip">
        {visibleGroups.map((group, groupIndex) => {
          // Root "/workflow" handled separately so it doesn't match every child route.
          const isActiveHref = (href: string) =>
            href === "/workflow" ? pathname === href : pathname === href || pathname.startsWith(href + "/");
          const hasActive = group.items.some((item) => isActiveHref(item.href));
          const isOpen = collapsed || (openOverride[group.id] ?? (hasActive || group.defaultOpen));

          const links = group.items.map((item) => {
            const isActive = isActiveHref(item.href);
            return (
              <Link
                key={item.key}
                href={item.href}
                prefetch={false}
                title={t(item.key)}
                aria-current={isActive ? "page" : undefined}
                className={
                  collapsed
                    ? `flex min-w-0 items-center justify-center gap-3 border-l-4 py-2 text-sm font-medium transition group active:bg-fill-deep ${
                        isActive
                          ? "border-brand bg-fill-strong text-fg"
                          : "border-transparent text-fg-muted hover:bg-fill-strong hover:text-fg"
                      }`
                    : `flex min-w-0 items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition group active:bg-fill-deep ${
                        isActive ? "bg-fill-strong text-fg" : "text-fg-muted hover:bg-fill-strong hover:text-fg"
                      }`
                }
              >
                <item.icon
                  size={collapsed ? 18 : 16}
                  className={`shrink-0 transition-transform duration-200 motion-safe:group-hover:scale-110 ${isActive ? "text-brand" : "text-fg-subtle"}`}
                />
                {!collapsed && <span className="truncate">{t(item.key)}</span>}
              </Link>
            );
          });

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
    </aside>
  );
}
