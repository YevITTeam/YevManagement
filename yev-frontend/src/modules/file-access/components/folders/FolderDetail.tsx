"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "react-toastify";
import { AlertTriangle, FolderLock, FolderMinus, Lock, LockOpen, Pencil, RefreshCw, ShieldPlus, Trash2, User, Users, UserRound } from "lucide-react";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import { Skeleton } from "@/components/ui/Skeleton";
import { TableScroll } from "@/components/ui/TableScroll";
import { IconButton, IconFlag, TableStatusRows, theadRowClassName } from "@/components/ui/ListToolbar";
import { Link } from "@/navigation";
import { getApiErrorMessage } from "@/lib/apiError";
import { useAuth } from "@/modules/auth/context/AuthContext";
import { hasPermission } from "@/modules/auth/lib/permissions";
import { useFetchEffect } from "@/modules/common/hooks/useFetchEffect";
import { FolderApi } from "@/modules/file-access/api/file-access.api";
import RightsCell from "@/modules/file-access/components/common/RightsCell";
import { FILE_ACCESS_PERMISSIONS } from "@/modules/file-access/lib/rights";
import { announceJobStarted, onJobFinished } from "@/modules/file-access/lib/jobEvents";
import { IdentityType, JobKind, ScanStatus, type EffectiveRuleDto, type FolderPermissionsDto } from "@/modules/file-access/types/file-access.dto";
import PermissionDialog, { type PermissionDialogMode } from "./PermissionDialog";
import ConfirmChangeDialog, { type ConfirmChangeKind } from "./ConfirmChangeDialog";

const buttonClass = "inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-line bg-card px-3 py-1.5 text-xs font-semibold text-fg transition hover:bg-fill disabled:cursor-not-allowed disabled:opacity-50";

export default function FolderDetail({ folderId }: { folderId: number }) {
    const t = useTranslations("FileAccessFolders");
    const tc = useTranslations("Common");
    const { user } = useAuth();
    const canEdit = hasPermission(user, FILE_ACCESS_PERMISSIONS.folderEdit);
    const canScan = hasPermission(user, FILE_ACCESS_PERMISSIONS.scan);
    const canManage = hasPermission(user, FILE_ACCESS_PERMISSIONS.settings);

    const [data, setData] = useState<FolderPermissionsDto | null>(null);
    const [reloadKey, setReloadKey] = useState(0);
    const [dialog, setDialog] = useState<{ mode: PermissionDialogMode; entry?: EffectiveRuleDto } | null>(null);
    const [confirm, setConfirm] = useState<ConfirmChangeKind | null>(null);
    const [removeOpen, setRemoveOpen] = useState(false);
    const [busy, setBusy] = useState(false);

    const { isLoading, error } = useFetchEffect(
        () => FolderApi.getPermissions(folderId),
        [folderId, reloadKey],
        setData,
        t("loadPermissionsFailed")
    );

    // The change keeps running on the server; the job tray reports the result and this folder reloads when it lands.
    const done = (message: string) => {
        toast.info(message);
        setDialog(null);
        setConfirm(null);
        announceJobStarted();
    };

    useEffect(
        () =>
            onJobFinished((job) => {
                if (job.folderId === folderId && job.kind !== JobKind.Remove) setReloadKey((k) => k + 1);
            }),
        [folderId]
    );

    const rescan = async () => {
        setBusy(true);
        try {
            const res = await FolderApi.rescan(folderId);
            toast.info(res.message);
            announceJobStarted();
        } catch (err) {
            console.error(err);
            toast.error(getApiErrorMessage(err, t("rescanFailed")));
        } finally {
            setBusy(false);
        }
    };

    const remove = async () => {
        setBusy(true);
        try {
            const res = await FolderApi.remove(folderId);
            toast.info(res.message);
            setRemoveOpen(false);
            announceJobStarted();
        } catch (err) {
            console.error(err);
            toast.error(getApiErrorMessage(err, t("removeFailed")));
        } finally {
            setBusy(false);
        }
    };

    const folder = data?.folder.id === folderId ? data.folder : null;
    const rules = folder ? data!.rules : [];

    return (
        <div className="flex min-w-0 flex-col">
            <div className="space-y-2 border-b border-line px-4 py-3">
                {folder ? (
                    <>
                        <div className="flex flex-wrap items-start justify-between gap-2">
                            <h2 className="min-w-0 break-all font-mono text-sm font-semibold text-fg">{folder.fullPath}</h2>
                            <div className="flex flex-wrap items-center gap-1.5">
                                {canEdit && (
                                    <>
                                        <button type="button" onClick={() => setDialog({ mode: "grant" })} className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#e3000f] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#b40009]">
                                            <ShieldPlus className="h-3.5 w-3.5" />
                                            {t("grant")}
                                        </button>
                                        <button type="button" onClick={() => setDialog({ mode: "restrict" })} className={buttonClass} title={t("restrictHint")}>
                                            <Lock className="h-3.5 w-3.5" />
                                            {t("restrict")}
                                        </button>
                                        <button type="button" onClick={() => setConfirm({ kind: "inheritance", currentlyDisabled: folder.inheritanceDisabled })} className={buttonClass}>
                                            {folder.inheritanceDisabled ? <LockOpen className="h-3.5 w-3.5" /> : <FolderLock className="h-3.5 w-3.5" />}
                                            {folder.inheritanceDisabled ? t("enableInheritance") : t("disableInheritance")}
                                        </button>
                                    </>
                                )}
                                {canScan && <IconButton icon={RefreshCw} label={t("rescan")} title={t("rescanHint")} onClick={rescan} disabled={busy} />}
                                {canManage && <IconButton icon={FolderMinus} label={t("removeFromData")} onClick={() => setRemoveOpen(true)} disabled={busy} variant="danger" />}
                            </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-muted">
                            <span title={folder.viaAgent ? t("viaAgentHint") : t("viaSmbHint")}>{folder.viaAgent ? t("viaAgent") : t("viaSmb")}</span>
                            {folder.inheritanceDisabled && <span className="font-semibold text-warn">Inheritance disabled</span>}
                            {folder.scanStatus !== ScanStatus.Success && (
                                <span className="inline-flex items-center gap-1 text-danger" title={folder.errorMessage ?? ""}>
                                    <AlertTriangle className="h-3.5 w-3.5" />
                                    {folder.scanStatus === ScanStatus.AccessDenied ? "Access denied" : t("scanError")}
                                </span>
                            )}
                            <span>{t("changedAt", { time: new Date(folder.lastChangedAt).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" }) })}</span>
                        </div>
                    </>
                ) : (
                    <Skeleton className="h-6 w-2/3" />
                )}
            </div>

            {error && <div className="border-b border-brand-line bg-brand-tint px-4 py-2.5 text-sm text-danger">{error}</div>}

            <TableScroll className="relative">
                <table className="min-w-full text-left text-sm">
                    <thead>
                        <tr className={theadRowClassName}>
                            <th className="px-4 py-2.5">Principal</th>
                            <th className="px-4 py-2.5">{t("rights")}</th>
                            <th className="px-4 py-2.5">{t("inheritedFrom")}</th>
                            {canEdit && <th className="w-20 px-2 py-2.5"><span className="sr-only">{tc("actions")}</span></th>}
                        </tr>
                    </thead>
                    <tbody>
                        <TableStatusRows loading={isLoading} empty={rules.length === 0} columns={canEdit ? 4 : 3} emptyText={t("noRules")} />
                        {rules.map((r) => {
                            const group = data!.groups[r.accountName];
                            const isGroup = r.identityType === IdentityType.Group;
                            const isDirectUser = r.identityType === IdentityType.User && r.accessType === "Allow";
                            const Icon = isGroup ? Users : User;
                            return (
                                <tr key={`${r.id}-${r.inheritedFrom ?? ""}-${r.accountName}`} className="border-b border-line-soft bg-card even:bg-fill-alt hover:bg-hover">
                                    <td className="px-4 py-2.5">
                                        <div className="flex items-center gap-2">
                                            <Icon className="h-4 w-4 shrink-0 text-fg-muted" />
                                            {isGroup ? (
                                                <Link href={`/file-access/groups?sam=${encodeURIComponent(r.accountName)}`} prefetch={false} className="font-semibold text-fg hover:text-brand">{r.accountName}</Link>
                                            ) : r.identityType === IdentityType.User ? (
                                                <Link href={`/file-access/users?sam=${encodeURIComponent(r.accountName)}`} prefetch={false} className="font-semibold text-fg hover:text-brand">{r.accountName}</Link>
                                            ) : (
                                                <span className="font-semibold text-fg" title={r.identityReference}>{r.accountName}</span>
                                            )}
                                            {isDirectUser && <IconFlag icon={UserRound} label={t("directUserFlag")} tone="warning" />}
                                            {group && <span className="whitespace-nowrap text-xs text-fg-subtle" title={group.description ?? ""}>{t("members", { count: group.memberCount })}</span>}
                                        </div>
                                        {group?.description && <div className="ml-6 text-xs text-fg-subtle">{group.description}</div>}
                                    </td>
                                    <td className="px-4 py-2.5">
                                        <RightsCell level={r.level} rightsMask={r.rightsMask} rights={r.rights} appliesTo={r.appliesTo} accessType={r.accessType} />
                                    </td>
                                    <td className="px-4 py-2.5 text-fg-muted">
                                        {r.isInherited ? <span className="break-all font-mono text-xs" title={r.inheritedFrom ?? ""}>{r.inheritedFrom ?? t("inheritedUnknown")}</span> : <span className="text-xs font-semibold text-fg">{t("explicit")}</span>}
                                    </td>
                                    {canEdit && (
                                        <td className="px-2 py-2.5">
                                            {!r.isInherited && (
                                                <div className="flex justify-end gap-1">
                                                    {r.accessType === "Allow" && <IconButton icon={Pencil} label={t("change")} size="sm" onClick={() => setDialog({ mode: "change", entry: r })} />}
                                                    <IconButton icon={Trash2} label={t("revoke")} size="sm" variant="danger" onClick={() => setConfirm({ kind: "revoke", entry: r })} />
                                                </div>
                                            )}
                                        </td>
                                    )}
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </TableScroll>

            {dialog && (
                <PermissionDialog mode={dialog.mode} folderId={folderId} entry={dialog.entry} onClose={() => setDialog(null)} onDone={done} />
            )}
            {confirm && <ConfirmChangeDialog folderId={folderId} action={confirm} onClose={() => setConfirm(null)} onDone={done} />}
            <ConfirmDialog
                isOpen={removeOpen}
                title={t("removeFromData")}
                message={t("removeConfirm", { path: folder?.fullPath ?? "" })}
                onApprove={remove}
                onDenied={() => setRemoveOpen(false)}
                approveLabel={t("remove")}
                deniedLabel={tc("cancel")}
                loading={busy}
            />
        </div>
    );
}
