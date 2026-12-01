"use client";

import type { CSSProperties, ReactNode } from "react";
import { ArrowRight, CalendarClock, Cpu, ExternalLink, FileText, FolderOpen, MessagesSquare, Network, Notebook, ShoppingCart } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/navigation";
import { useAuth } from "@/modules/auth/context/AuthContext";
import { hasModuleAccess } from "@/modules/auth/lib/permissions";

interface ModuleCard {
  title: string;
  desc: string;
  link: string;
  icon: ReactNode;
  visible: boolean;
  isExternal?: boolean;
  // Per-module accent colour so modules are distinguishable at a glance.
  accent: string;
  tint: string;
}

export default function Home() {
  const t = useTranslations("Home");
  const { user, isLoading } = useAuth();
  const canManagePc = !isLoading && hasModuleAccess(user, "Asset");
  const canManageOt = !isLoading && hasModuleAccess(user, "Attendance");
  const canManageWorkflow = !isLoading && hasModuleAccess(user, "Workflow");

  const menuItems: ModuleCard[] = [
    {
      title: t("devicesTitle"),
      desc: t("devicesDesc"),
      link: "/pc",
      icon: <Cpu className="h-6 w-6" />,
      visible: canManagePc,
      accent: "#0369a1",
      tint: "#e8f4fb",
    },
    {
      title: t("scheduleTitle"),
      desc: t("scheduleDesc"),
      link: "/schedule",
      icon: <CalendarClock className="h-6 w-6" />,
      visible: false,
      accent: "#9a5b00",
      tint: "#fff4e5",
    },
    {
      title: t("overtimeTitle"),
      desc: t("overtimeDesc"),
      link: "/ot",
      icon: <Notebook className="h-6 w-6" />,
      visible: canManageOt,
      accent: "#e3000f",
      tint: "#fff4f2",
    },
    {
      title: t("workflowTitle"),
      desc: t("workflowDesc"),
      link: "/workflow",
      icon: <Network className="h-6 w-6" />,
      visible: canManageWorkflow,
      accent: "#0f766e",
      tint: "#e6f5f2",
    },
    {
      title: t("contractsTitle"),
      desc: t("contractsDesc"),
      link: "https://ycms.yev.vn",
      icon: <FileText className="h-6 w-6" />,
      visible: true,
      isExternal: true,
      accent: "#b45309",
      tint: "#fff4e5",
    },
    {
      title: t("purchaseOrderTitle"),
      desc: t("purchaseOrderDesc"),
      link: "https://ypms.yev.vn",
      icon: <ShoppingCart className="h-6 w-6" />,
      visible: true,
      isExternal: true,
      accent: "#7c3aed",
      tint: "#f2edfe",
    },
    {
      title: t("chatTitle"),
      desc: t("chatDesc"),
      link: "http://10.45.1.49:8090",
      icon: <MessagesSquare className="h-6 w-6" />,
      visible: true,
      isExternal: true,
      accent: "#475569",
      tint: "#f1f5f9",
    },
    {
      title: t("docsTitle"),
      desc: t("docsDesc"),
      link: "http://10.45.1.50:3000/yevdoc/",
      icon: <FolderOpen className="h-6 w-6" />,
      visible: true,
      isExternal: true,
      accent: "#1d4ed8",
      tint: "#eaf0fd",
    },
  ].filter((item) => item.visible);

  const internalItems = menuItems.filter((item) => !item.isExternal);
  const externalItems = menuItems.filter((item) => item.isExternal);

  const renderCard = (item: ModuleCard) => {
    // Dark: accent text is lightened and the tint derived from the accent so both read on a dark card.
    const cardClasses =
      "group relative flex flex-col overflow-hidden rounded-xl border border-line bg-card p-5 shadow-sm transition-all duration-200 motion-safe:hover:-translate-y-0.5 motion-safe:active:translate-y-0 motion-safe:active:scale-[0.98] hover:border-[var(--accent)] hover:shadow-md [--accent-fg:var(--accent)] dark:[--accent-fg:color-mix(in_srgb,var(--accent),white_45%)] [--tint-bg:var(--tint)] dark:[--tint-bg:color-mix(in_srgb,var(--accent)_18%,transparent)]";
    const style = { "--accent": item.accent, "--tint": item.tint } as CSSProperties;

    const content = (
      <>
        <span className="absolute inset-x-0 top-0 h-1 bg-[var(--accent)]" aria-hidden />
        <div className="mb-3 flex items-start justify-between">
          <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-[var(--tint-bg)] text-[var(--accent-fg)] transition-transform duration-200 motion-safe:group-hover:scale-110">
            {item.icon}
          </div>
          {item.isExternal && (
            <span className="inline-flex items-center gap-1 rounded-full border border-line bg-sunken px-2 py-0.5 text-[11px] font-semibold text-fg-muted">
              <ExternalLink className="h-3 w-3" />
              {t("externalBadge")}
            </span>
          )}
        </div>
        <h3 className="text-base font-semibold text-fg transition-colors group-hover:text-[var(--accent-fg)]">{item.title}</h3>
        <p className="mt-1 flex-1 text-sm text-fg-muted">{item.desc}</p>
        <div className="mt-4 flex items-center gap-1 text-xs font-semibold text-[var(--accent-fg)]">
          {item.isExternal ? t("openExternal") : t("open")}
          <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
        </div>
      </>
    );

    // Plain <a> in a new tab so next-intl doesn't add the locale prefix.
    if (item.isExternal) {
      return (
        <a key={item.link} href={item.link} target="_blank" rel="noopener noreferrer" className={cardClasses} style={style}>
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
        style={style}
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
