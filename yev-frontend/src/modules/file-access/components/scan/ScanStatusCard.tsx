"use client";

import { useState, type ReactNode } from "react";
import { AlertTriangle, Clock, FolderTree, Loader2, Square, User, Users, type LucideIcon } from "lucide-react";
import { toast } from "react-toastify";
import { useTranslations } from "next-intl";

import { ScanApi } from "@/modules/file-access/api/file-access.api";
import type { ScanStatusDto } from "@/modules/file-access/types/file-access.dto";
import { getApiErrorMessage } from "@/lib/apiError";
import { formatDateTime } from "@/modules/pc-management/components/usb-log/usb-log-format";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import { Skeleton } from "@/components/ui/Skeleton";
import { RunStatusBadge, formatDuration } from "./ScanRunList";

const PHASE_KEYS: Record<string, string> = {
    LoadingDirectory: "phaseLoadingDirectory",
    SavingDirectory: "phaseSavingDirectory",
    ScanningFolders: "phaseScanningFolders",
};

function Kpi({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: ReactNode }) {
    return (
        <div className="flex items-center gap-3 rounded-xl border border-line bg-card px-4 py-2.5 shadow-sm">
            <span className="shrink-0 rounded-md bg-brand-tint p-2 text-brand">
                <Icon className="h-4 w-4" />
            </span>
            <div className="min-w-0">
                <p className="text-xs text-fg-muted">{label}</p>
                {children}
            </div>
        </div>
    );
}

function Counter({ label, value, alert }: { label: string; value: number; alert?: boolean }) {
    return (
        <span className="whitespace-nowrap text-fg-muted">
            {label} <span className={`font-semibold tabular-nums ${alert && value > 0 ? "text-danger" : "text-fg"}`}>{value.toLocaleString()}</span>
        </span>
    );
}

export default function ScanStatusCard({ status, now, canScan, onCancelled }: { status: ScanStatusDto | null; now: number; canScan: boolean; onCancelled: () => void }) {
    const t = useTranslations("FileAccessScan");
    const tCommon = useTranslations("Common");
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [isCancelling, setIsCancelling] = useState(false);

    if (!status) {
        return (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {[0, 1, 2, 3].map((index) => (
                    <div key={index} className="space-y-1.5 rounded-xl border border-line bg-card px-4 py-2.5 shadow-sm">
                        <Skeleton className="h-3 w-20" />
                        <Skeleton className="h-5 w-28" />
                    </div>
                ))}
            </div>
        );
    }

    const { progress, lastRun } = status;

    const handleCancel = async () => {
        setIsCancelling(true);
        try {
            await ScanApi.cancel();
            toast.info(t("cancelRequested"));
            setConfirmOpen(false);
            onCancelled();
        } catch (err) {
            console.error(err);
            toast.error(getApiErrorMessage(err, t("cancelError")));
        } finally {
            setIsCancelling(false);
        }
    };

    return (
        <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <Kpi icon={FolderTree} label={t("kpiFolders")}>
                    <p className="text-lg font-semibold leading-tight tabular-nums text-fg">{status.totalFolders.toLocaleString()}</p>
                </Kpi>
                <Kpi icon={User} label={t("kpiUsers")}>
                    <p className="text-lg font-semibold leading-tight tabular-nums text-fg">{status.users.toLocaleString()}</p>
                </Kpi>
                <Kpi icon={Users} label={t("kpiGroups")}>
                    <p className="text-lg font-semibold leading-tight tabular-nums text-fg">{status.groups.toLocaleString()}</p>
                </Kpi>
                <Kpi icon={Clock} label={t("kpiLastRun")}>
                    {lastRun ? (
                        <div className="flex flex-wrap items-center gap-2" title={lastRun.message ?? undefined}>
                            <span className="text-lg font-semibold leading-tight tabular-nums text-fg">{formatDateTime(lastRun.startedAt)}</span>
                            <RunStatusBadge status={lastRun.status} errorCount={lastRun.errorCount} />
                        </div>
                    ) : (
                        <p className="text-lg font-semibold leading-tight text-fg-subtle">-</p>
                    )}
                </Kpi>
            </div>

            {progress.running && (
                <section className="space-y-2 rounded-xl border border-line bg-card px-4 py-3 shadow-sm">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                        <span className="inline-flex items-center gap-2 text-sm font-semibold text-fg">
                            <Loader2 className="h-4 w-4 animate-spin text-brand" />
                            {PHASE_KEYS[progress.phase] ? t(PHASE_KEYS[progress.phase]) : progress.phase}
                        </span>
                        <span className="text-sm tabular-nums text-fg-muted" title={t("elapsed")}>
                            {formatDuration(progress.startedAt, now)}
                        </span>
                        {progress.runAs && <span className="text-sm text-fg-muted">{t("runAsTitle", { account: progress.runAs })}</span>}
                        {canScan && (
                            <button
                                type="button"
                                onClick={() => setConfirmOpen(true)}
                                className="ml-auto inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border border-line bg-card px-3 text-xs font-semibold text-danger transition hover:bg-brand-tint"
                            >
                                <Square className="h-3.5 w-3.5" /> {t("cancelScan")}
                            </button>
                        )}
                    </div>
                    {progress.currentPath && (
                        <p className="truncate text-xs text-fg-muted" title={progress.currentPath}>
                            {progress.currentPath}
                        </p>
                    )}
                    <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
                        <Counter label={t("counterFolders")} value={progress.folders} />
                        <Counter label={t("counterChanged")} value={progress.changed} />
                        <Counter label={t("counterAccessDenied")} value={progress.accessDenied} alert />
                        <Counter label={t("counterErrors")} value={progress.errors} alert />
                    </div>
                    {progress.warnings.length > 0 && (
                        <details className="group text-sm">
                            <summary className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-warn">
                                <AlertTriangle className="h-4 w-4" />
                                {t("warnings")}
                                <span className="rounded-full bg-warn-tint px-1.5 text-xs font-semibold">{progress.warnings.length}</span>
                            </summary>
                            <ul className="mt-1.5 max-h-48 space-y-0.5 overflow-y-auto pl-6 text-xs text-fg-muted motion-safe:animate-pop-in">
                                {progress.warnings.map((warning, index) => (
                                    <li key={index}>{warning}</li>
                                ))}
                            </ul>
                        </details>
                    )}
                </section>
            )}

            <ConfirmDialog
                isOpen={confirmOpen}
                title={t("cancelScan")}
                message={t("cancelConfirm")}
                approveLabel={t("cancelScan")}
                deniedLabel={tCommon("close")}
                loading={isCancelling}
                onApprove={handleCancel}
                onDenied={() => setConfirmOpen(false)}
            />
        </div>
    );
}
