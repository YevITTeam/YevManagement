"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";

import { useRouter } from "@/navigation";
import { Badge } from "@/components/ui/Badge";
import { useFetchEffect } from "@/modules/common/hooks/useFetchEffect";
import { DirectoryApi } from "@/modules/file-access/api/file-access.api";
import PrincipalPicker from "@/modules/file-access/components/common/PrincipalPicker";
import type { UserAccessDto } from "@/modules/file-access/types/file-access.dto";
import AccessTable from "./AccessTable";
import GroupChips from "./GroupChips";

// The URL (?sam=) is the selection, so links from other screens and Back both work.
export default function UserAccessPage({ sam }: { sam: string }) {
    const t = useTranslations("FileAccessDirectory");
    const router = useRouter();
    const [loaded, setLoaded] = useState<{ sam: string; data: UserAccessDto } | null>(null);

    const { isLoading, error } = useFetchEffect(
        () => (sam ? DirectoryApi.getUserAccess(sam) : Promise.resolve(null)),
        [sam],
        (res) => setLoaded(res ? { sam, data: res } : null),
        t("loadError"),
    );
    const data = loaded?.sam === sam ? loaded.data : null;
    const user = data?.user;

    const pick = (next: string | null) =>
        router.replace(next ? { pathname: "/file-access/users", query: { sam: next } } : "/file-access/users");

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
                <h1 className="text-lg font-semibold text-fg">{t("usersTitle")}</h1>
                <div className="w-full sm:w-80">
                    <PrincipalPicker
                        kinds="users"
                        autoFocus={!sam}
                        value={sam ? { sam, label: user ? `${user.displayName} (${user.samAccountName})` : sam, isGroup: false } : null}
                        onChange={(p) => pick(p?.sam ?? null)}
                    />
                </div>
            </div>

            {data && user && (
                <div className="space-y-3 rounded-xl border border-line bg-card px-4 py-3 shadow-sm">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                        <span className="font-semibold text-fg">{user.displayName}</span>
                        <span className="text-fg-muted">{user.samAccountName}</span>
                        {user.department && <span className="text-fg-muted">{user.department}</span>}
                        {user.email && <span className="text-fg-subtle">{user.email}</span>}
                        {!user.isActive && (
                            <span title="Account disabled">
                                <Badge variant="neutral">{t("disabled")}</Badge>
                            </span>
                        )}
                    </div>
                    <GroupChips label={t("memberOf")} groups={data.groups} />
                </div>
            )}

            {sam && <AccessTable key={sam} rows={data?.access ?? []} loading={isLoading} error={error} principal={{ kind: "users", sam }} />}
        </div>
    );
}
