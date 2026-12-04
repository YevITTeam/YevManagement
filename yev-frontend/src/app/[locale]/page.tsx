"use client";

import type { ReactNode } from "react";
import { ArrowRight, CalendarClock, ClockPlus, ExternalLink, FilePen, FolderLock, FolderOpen, Gavel, MessagesSquare, MonitorSmartphone, ShoppingCart, Workflow } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/navigation";
import { useAuth } from "@/modules/auth/context/AuthContext";
import { hasModuleAccess, hasPermission } from "@/modules/auth/lib/permissions";
import { FILE_ACCESS_PERMISSIONS } from "@/modules/file-access/lib/rights";

interface ModuleCard {
  title: string;
  desc: string;
  link: string;
  icon: ReactNode;
  visible: boolean;
  isExternal?: boolean;
}

export default function Home() {
  const t = useTranslations("Home");
  const { user, isLoading } = useAuth();
  const canManagePc = !isLoading && hasModuleAccess(user, "Asset");
  const canManageOt = !isLoading && hasModuleAccess(user, "Attendance");
  const canManageWorkflow = !isLoading && hasModuleAccess(user, "Workflow");
  // Every FileAccess screen needs View, so the other FileAccess codes alone would only lead to the guard's redirect.
  const canViewFileAccess = !isLoading && hasPermission(user, FILE_ACCESS_PERMISSIONS.view);

  const menuItems: ModuleCard[] = [
    {
      title: t("devicesTitle"),
      desc: t("devicesDesc"),
      link: "/pc",
      icon: <MonitorSmartphone className="h-6 w-6" />,
      visible: canManagePc,
    },
    {
      title: t("scheduleTitle"),
      desc: t("scheduleDesc"),
      link: "/schedule",
      icon: <CalendarClock className="h-6 w-6" />,
      visible: false,
    },
    {
      title: t("overtimeTitle"),
      desc: t("overtimeDesc"),
      link: "/ot",
      icon: <ClockPlus className="h-6 w-6" />,
      visible: canManageOt,
    },
    {
      title: t("workflowTitle"),
      desc: t("workflowDesc"),
      link: "/workflow/requests",
      icon: <Workflow className="h-6 w-6" />,
      visible: canManageWorkflow,
    },
    {
      title: t("fileAccessTitle"),
      desc: t("fileAccessDesc"),
      link: "/file-access",
      icon: <FolderLock className="h-6 w-6" />,
      visible: canViewFileAccess,
    },
    {
      title: t("contractsTitle"),
      desc: t("contractsDesc"),
      link: "https://ycms.yev.vn",
      icon: <FilePen className="h-6 w-6" />,
      visible: true,
      isExternal: true,
    },
    {
      title: t("purchaseOrderTitle"),
      desc: t("purchaseOrderDesc"),
      link: "https://ypms.yev.vn",
      icon: <ShoppingCart className="h-6 w-6" />,
      visible: true,
      isExternal: true,
    },
    {
      title: t("disciplineTitle"),
      desc: t("disciplineDesc"),
      link: "https://ydms.yev.vn",
      icon: <Gavel className="h-6 w-6" />,
      visible: true,
      isExternal: true,
    },
    {
      title: t("chatTitle"),
      desc: t("chatDesc"),
      link: "http://10.45.1.49:8090",
      icon: <MessagesSquare className="h-6 w-6" />,
      visible: true,
      isExternal: true,
    },
    {
      title: t("docsTitle"),
      desc: t("docsDesc"),
      link: "http://10.45.1.50:3000/yevdoc/",
      icon: <FolderOpen className="h-6 w-6" />,
      visible: true,
      isExternal: true,
    },
  ].filter((item) => item.visible);

  const internalItems = menuItems.filter((item) => !item.isExternal);
  const externalItems = menuItems.filter((item) => item.isExternal);

  const renderCard = (item: ModuleCard) => {
    const cardClasses =
      "group flex flex-col rounded-xl border border-line bg-card p-5 shadow-sm transition-all duration-200 motion-safe:hover:-translate-y-0.5 motion-safe:active:translate-y-0 motion-safe:active:scale-[0.98] hover:border-brand-line hover:shadow-md";

    const content = (
      <>
        <div className="mb-3 flex items-start justify-between">
          <div
            className={`flex h-11 w-11 items-center justify-center rounded-lg transition duration-200 motion-safe:group-hover:scale-110 ${
              item.isExternal
                ? "border border-line bg-sunken text-fg-muted group-hover:border-brand-line group-hover:text-brand"
                : "bg-fill text-brand group-hover:bg-brand-tint"
            }`}
          >
            {item.icon}
          </div>
          {item.isExternal && (
            <span className="inline-flex items-center gap-1 rounded-full border border-line bg-sunken px-2 py-0.5 text-[11px] font-semibold text-fg-muted">
              <ExternalLink className="h-3 w-3" />
              {t("externalBadge")}
            </span>
          )}
        </div>
        <h3 className="text-base font-semibold text-fg transition-colors group-hover:text-brand">{item.title}</h3>
        <p className="mt-1 flex-1 text-sm text-fg-muted">{item.desc}</p>
        <div className={`mt-4 flex items-center gap-1 text-xs font-semibold transition-colors ${item.isExternal ? "text-fg-subtle" : "text-fg-muted"} group-hover:text-brand`}>
          {item.isExternal ? t("openExternal") : t("open")}
          <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
        </div>
      </>
    );

    // Plain <a> in a new tab so next-intl doesn't add the locale prefix.
    if (item.isExternal) {
      return (
        <a key={item.link} href={item.link} target="_blank" rel="noopener noreferrer" className={cardClasses}>
          {content}
        </a>
      );
    }
    return (
      <Link
        key={item.link}
        href={item.link}
        // Prefetch off: with static export + [locale] routing the RSC prefetch URL always 404s.
        prefetch={false}
        className={cardClasses}
      >
        {content}
      </Link>
    );
  };

  return (
    <div className="min-h-[80vh] bg-sunken px-6 py-6">
      <div className="mx-auto flex max-w-6xl flex-col gap-6">
        <div className="rounded-xl border border-line bg-card px-6 py-5 shadow-sm">
          <p className="text-center text-xs font-semibold uppercase tracking-[0.2em] text-fg-muted">{t("eyebrow")}</p>
          <h1 className="mt-2 text-center text-3xl font-semibold text-fg">{t("title")}</h1>
          <p className="mt-2 text-center text-sm text-fg-muted">{t("subtitle")}</p>
        </div>

        {internalItems.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-[0.15em] text-fg-subtle">{t("sectionApps")}</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">{internalItems.map(renderCard)}</div>
          </section>
        )}

        {externalItems.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-[0.15em] text-fg-subtle">{t("sectionExternal")}</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">{externalItems.map(renderCard)}</div>
          </section>
        )}
      </div>
    </div>
  );
}
