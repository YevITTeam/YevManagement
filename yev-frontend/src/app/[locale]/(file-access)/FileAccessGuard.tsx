"use client";

import { useEffect, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/navigation";
import { useAuth } from "@/modules/auth/context/AuthContext";
import { hasPermission } from "@/modules/auth/lib/permissions";
import { FILE_ACCESS_PERMISSIONS } from "@/modules/file-access/lib/rights";

// Every screen of the area needs View; the other FileAccess permissions only unlock actions on these screens.
export default function FileAccessGuard({ children }: { children: ReactNode }) {
  const t = useTranslations("FileAccessCommon");
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const canAccess = hasPermission(user, FILE_ACCESS_PERMISSIONS.view);

  useEffect(() => {
    if (!isLoading && !canAccess) {
      router.replace("/");
    }
  }, [isLoading, canAccess, router]);

  if (isLoading || !canAccess) {
    return (
      <div className="flex min-h-full items-center justify-center bg-sunken text-sm text-fg-muted">
        {isLoading ? t("loading") : t("noAccess")}
      </div>
    );
  }

  return <>{children}</>;
}
