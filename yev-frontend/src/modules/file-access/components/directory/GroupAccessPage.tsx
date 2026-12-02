"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "react-toastify";
import { Plus, UserPlus } from "lucide-react";

import { useRouter } from "@/navigation";
import { Tabs } from "@/components/ui/Tabs";
import { useAuth } from "@/modules/auth/context/AuthContext";
import { hasPermission } from "@/modules/auth/lib/permissions";
import { useFetchEffect } from "@/modules/common/hooks/useFetchEffect";
import { DirectoryApi } from "@/modules/file-access/api/file-access.api";
import { announceJobStarted, onJobFinished } from "@/modules/file-access/lib/jobEvents";
import PrincipalPicker from "@/modules/file-access/components/common/PrincipalPicker";
import { FILE_ACCESS_PERMISSIONS } from "@/modules/file-access/lib/rights";
import { JobKind, type GroupAccessDto, type GroupMembersDto } from "@/modules/file-access/types/file-access.dto";
import AccessTable from "./AccessTable";
import GroupChangeDialog, { type GroupChange } from "./GroupChangeDialog";
import GroupChips from "./GroupChips";
import GroupMembersTable from "./GroupMembersTable";

// The URL (?sam=) is the selection, so links from other screens and Back both work.
export default function GroupAccessPage({ sam }: { sam: string }) {
    const t = useTranslations("FileAccessDirectory");
    const router = useRouter();
    const { user } = useAuth();
    const canEdit = hasPermission(user, FILE_ACCESS_PERMISSIONS.groupEdit);

    const [tab, setTab] = useState<"folders" | "members">("folders");
    const [reload, setReload] = useState(0);
    const [loaded, setLoaded] = useState<{ sam: string; access: GroupAccessDto; members: GroupMembersDto } | null>(null);
    const [change, setChange] = useState<GroupChange | null>(null);
    // A group created here opens once the job that creates it (and syncs AD) has finished.
    const pendingCreate = useRef<string | null>(null);

    const { isLoading, error } = useFetchEffect(
        () => (sam ? Promise.all([DirectoryApi.getGroupAccess(sam), DirectoryApi.getGroupMembers(sam)]) : Promise.resolve(null)),
        [sam, reload],
        (res) => setLoaded(res ? { sam, access: res[0], members: res[1] } : null),
        t("loadError"),
    );
    const data = loaded?.sam === sam ? loaded : null;
    const group = data?.access.group;

    const open = (next: string | null) =>
        router.replace(next ? { pathname: "/file-access/groups", query: { sam: next } } : "/file-access/groups");

    // AD changes reach the stored copy through a directory sync, which the job waits for; the tray reports the result.
    const onDone = (message: string, created?: string) => {
        setChange(null);
        toast.info(message);
        pendingCreate.current = created ?? null;
        announceJobStarted();
    };

    useEffect(
        () =>
            onJobFinished((job) => {
                if (job.kind !== JobKind.Group || !job.group) return;
                if (job.group === pendingCreate.current) {
                    pendingCreate.current = null;
                    router.replace({ pathname: "/file-access/groups", query: { sam: job.group } });
                } else if (job.group.toLowerCase() === sam.toLowerCase()) setReload((n) => n + 1);
            }),
        [sam, router]
    );

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
                <h1 className="text-lg font-semibold text-fg">{t("groupsTitle")}</h1>
                <div className="w-full sm:w-80">
                    <PrincipalPicker
                        kinds="groups"
                        autoFocus={!sam}
                        value={sam ? { sam, label: group?.samAccountName ?? sam, isGroup: true } : null}
                        onChange={(p) => open(p?.sam ?? null)}
                    />
                </div>
                {canEdit && (
                    <button
                        type="button"
                        onClick={() => setChange({ kind: "create" })}
                        title={t("createGroup")}
                        aria-label={t("createGroup")}
                        className="ml-auto inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#e3000f] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#b40009]"
                    >
                        <Plus className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">{t("createGroup")}</span>
                    </button>
                )}
            </div>

            {data && group && (
                <div className="space-y-2 rounded-xl border border-line bg-card px-4 py-3 shadow-sm">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                        <span className="font-semibold text-fg">{group.samAccountName}</span>
                        {group.description && <span className="text-fg-muted">{group.description}</span>}
                        <span className="text-fg-subtle">{t("memberCount", { count: data.access.memberCount })}</span>
                    </div>
                    <GroupChips label={t("memberOf")} groups={data.access.parents} />
                    <GroupChips label={t("childGroups")} groups={data.access.children} />
                </div>
            )}

            {sam && (
                <>
                    <Tabs
                        tabs={[
                            { key: "folders", label: t("tabFolders") },
                            { key: "members", label: t("tabMembers") },
                        ]}
                        activeKey={tab}
                        onChange={setTab}
                    />
                    <div key={tab} className="motion-safe:animate-page-in">
                        {tab === "folders" ? (
                            <AccessTable key={sam} rows={data?.access.access ?? []} loading={isLoading} error={error} principal={{ kind: "groups", sam }} />
                        ) : (
                            <GroupMembersTable
                                members={data?.members.members ?? []}
                                loading={isLoading}
                                error={error}
                                onRemove={canEdit ? (member) => setChange({ kind: "remove", group: sam, member }) : undefined}
                                actions={
                                    canEdit && (
                                        <button
                                            type="button"
                                            onClick={() => setChange({ kind: "add", group: sam })}
                                            disabled={!data}
                                            className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-line bg-card px-3 py-1.5 text-xs font-semibold text-fg transition hover:bg-fill disabled:cursor-not-allowed disabled:opacity-50"
                                        >
                                            <UserPlus className="h-3.5 w-3.5" />
                                            {t("addMember")}
                                        </button>
                                    )
                                }
                            />
                        )}
                    </div>
                </>
            )}

            {change && <GroupChangeDialog change={change} onClose={() => setChange(null)} onDone={onDone} />}
        </div>
    );
}
