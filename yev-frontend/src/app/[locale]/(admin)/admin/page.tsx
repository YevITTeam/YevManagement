"use client";

import { useTranslations } from "next-intl";
import { ArrowUpRight, LayoutGrid } from "lucide-react";
import { Link } from "@/navigation";
import { useAuth } from "@/modules/auth/context/AuthContext";
import { hasPermission } from "@/modules/auth/lib/permissions";
import { adminNavItems } from "@/modules/auth/lib/adminNav";

export default function AdminDashboard() {
  const t = useTranslations("Navigation");
  const { user } = useAuth();
  const visibleItems = adminNavItems.filter((item) => hasPermission(user, item.permission));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-semibold text-fg">
          <LayoutGrid className="h-6 w-6 text-brand" />
          {t("adminOverview")}
        </h1>
        <p className="mt-1 text-sm text-fg-muted">Xin chào, {user?.fullName ?? "Quản trị viên"}!</p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {visibleItems.map((item) => (
          <Link
            key={item.key}
            href={item.href}
            prefetch={false}
            className="group flex items-center gap-3.5 rounded-xl border border-line bg-card p-4 text-left shadow-sm transition motion-safe:hover:-translate-y-0.5 motion-safe:active:translate-y-0 motion-safe:active:scale-[0.98] hover:border-brand-line hover:shadow-md"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-tint text-brand transition-transform duration-200 motion-safe:group-hover:scale-110">
              <item.icon className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-fg">{t(item.key)}</span>
              <span className="block text-xs text-fg-muted">{t(`${item.key}Desc`)}</span>
            </span>
            <ArrowUpRight className="h-4 w-4 shrink-0 text-fg-subtle transition group-hover:text-brand" />
          </Link>
        ))}
      </div>
    </div>
  );
}
