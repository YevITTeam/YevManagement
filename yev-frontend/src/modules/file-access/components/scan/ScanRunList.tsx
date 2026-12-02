"use client";

import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { toast } from "react-toastify";
import { useTranslations } from "next-intl";

import { ScanApi } from "@/modules/file-access/api/file-access.api";
import { ScanRunStatus, type ScanRunDto } from "@/modules/file-access/types/file-access.dto";
import { useFetchEffect } from "@/modules/common/hooks/useFetchEffect";
import { usePersistedState } from "@/modules/common/hooks/usePersistedState";
import { Pagination } from "@/components/ui/Pagination";
import { TableScroll } from "@/components/ui/TableScroll";
import { formatDateTime } from "@/modules/pc-management/components/usb-log/usb-log-format";
import { Badge, type BadgeVariant } from "@/components/ui/Badge";
import { IconButton, ListToolbar, TableStatusRows, theadRowClassName, rowClassName } from "@/components/ui/ListToolbar";

const STATUS_META: Record<ScanRunStatus, { key: string; variant: BadgeVariant }> = {
    [ScanRunStatus.Running]: { key: "running", variant: "info" },
    [ScanRunStatus.Completed]: { key: "completed", variant: "success" },
    [ScanRunStatus.Cancelled]: { key: "cancelled", variant: "neutral" },
    [ScanRunStatus.Failed]: { key: "failed", variant: "danger" },
    [ScanRunStatus.Interrupted]: { key: "interrupted", variant: "warning" },
};

// A completed run that skipped a share still counts errors, and must not read as clean.
export function RunStatusBadge({ status, errorCount }: { status: ScanRunStatus; errorCount: number }) {
    const t = useTranslations("FileAccessScan");
    const meta = status === ScanRunStatus.Completed && errorCount > 0 ? { key: "completedWithErrors", variant: "warning" as const } : STATUS_META[status];
    return (
        <Badge variant={meta.variant} withDot>
            {t(`runStatus.${meta.key}`)}
        </Badge>
    );
}

const pad = (n: number) => String(n).padStart(2, "0");

// h:mm:ss, so a 3-hour scan and a 40-second one stay comparable in one column.
export function formatDuration(from: string | null, to: string | number | null) {
    if (!from || to === null) return "-";
    const seconds = Math.max(0, Math.round((new Date(to).getTime() - new Date(from).getTime()) / 1000));
    return `${Math.floor(seconds / 3600)}:${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}`;
}

const cellClassName = "whitespace-nowrap px-4 py-2.5";
const numberCellClassName = `${cellClassName} text-right tabular-nums text-fg-muted`;

export default function ScanRunList({ version }: { version: number }) {
    const t = useTranslations("FileAccessScan");
    const [runs, setRuns] = useState<ScanRunDto[]>([]);
    const [pageIndex, setPageIndex] = useState(1);
    const [pageSize, setPageSize] = usePersistedState("page-size:file-access/components/scan/ScanRunList", 20);
    const [totalCount, setTotalCount] = useState(0);
    const [totalPages, setTotalPages] = useState(1);
    const { isLoading, refetch } = useFetchEffect(
        () => ScanApi.getRuns({ pageIndex, pageSize }),
        [version, pageIndex, pageSize],
        (page) => {
            setRuns(page.data);
            setTotalCount(page.totalCount);
            setTotalPages(page.totalPages);
        },
        t("runsLoadError"),
        (message) => toast.error(message)
    );

    const rangeFrom = totalCount === 0 ? 0 : (pageIndex - 1) * pageSize + 1;

    const targetsCell = (run: ScanRunDto) => {
        if (run.directoryOnly) return <span className="text-fg-muted">{t("directoryOnlyTarget")}</span>;
        const targets = run.targets.split("\n").filter(Boolean);
        return (
            <span title={targets.join("\n")} className="inline-flex items-center gap-1.5">
                <span className="max-w-[20rem] truncate">{targets[0]}</span>
                {targets.length > 1 && <span className="shrink-0 rounded-full bg-fill px-1.5 text-xs font-semibold text-fg-muted">+{targets.length - 1}</span>}
            </span>
        );
    };

    return (
        <section className="rounded-xl border border-line bg-card shadow-sm">
            <ListToolbar actions={<IconButton icon={RefreshCw} label={t("refreshRuns")} onClick={() => refetch()} disabled={isLoading} />}>
                <h2 className="text-sm font-semibold text-fg">{t("runsTitle")}</h2>
            </ListToolbar>
            <TableScroll className="relative">
                <table className="min-w-full text-left text-sm">
                    <thead>
                        <tr className={theadRowClassName}>
                            <th className="px-4 py-2.5">{t("colStartedAt")}</th>
                            <th className="px-4 py-2.5">{t("colDuration")}</th>
                            <th className="px-4 py-2.5">{t("colStatus")}</th>
                            <th className="px-4 py-2.5">{t("colStartedBy")}</th>
                            <th className="px-4 py-2.5">{t("colTargets")}</th>
                            <th className="px-4 py-2.5 text-right">{t("colFolders")}</th>
                            <th className="px-4 py-2.5 text-right">{t("colChanged")}</th>
                            <th className="px-4 py-2.5 text-right" title={t("colRemovedHint")}>{t("colRemoved")}</th>
                            <th className="px-4 py-2.5 text-right">{t("colErrors")}</th>
                            <th className="px-4 py-2.5">{t("colMessage")}</th>
                        </tr>
                    </thead>
                    <tbody>
                        <TableStatusRows loading={isLoading} empty={runs.length === 0} columns={10} emptyText={t("noRuns")} />
                        {runs.map((run) => {
                            const problems = run.errorCount + run.accessDeniedCount;
                            return (
                                <tr key={run.id} className={rowClassName}>
                                    <td className={`${cellClassName} tabular-nums text-fg`}>{formatDateTime(run.startedAt)}</td>
                                    <td className={`${cellClassName} tabular-nums text-fg-muted`}>{formatDuration(run.startedAt, run.finishedAt)}</td>
                                    <td className={cellClassName}>
                                        <RunStatusBadge status={run.status} errorCount={run.errorCount} />
                                    </td>
                                    <td className={`${cellClassName} text-fg-muted`} title={run.runAs ? t("runAsTitle", { account: run.runAs }) : undefined}>
                                        {run.startedBy ?? t("bySchedule")}
                                    </td>
                                    <td className={`${cellClassName} text-fg`}>{targetsCell(run)}</td>
                                    <td className={numberCellClassName}>{run.folderCount.toLocaleString()}</td>
                                    <td className={numberCellClassName}>{run.changedCount.toLocaleString()}</td>
                                    <td className={numberCellClassName}>{run.removedCount.toLocaleString()}</td>
                                    <td
                                        className={`${numberCellClassName} ${problems > 0 ? "font-semibold text-danger" : ""}`}
                                        title={[t("errorsTitle", { errors: run.errorCount, denied: run.accessDeniedCount }), run.warnings].filter(Boolean).join("\n")}
                                    >
                                        {problems.toLocaleString()}
                                    </td>
                                    <td className="px-4 py-2.5 text-fg-muted">
                                        <span className="block max-w-[28rem] truncate" title={run.message ?? undefined}>
                                            {run.message ?? ""}
                                        </span>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </TableScroll>
            <Pagination
                pageIndex={pageIndex}
                totalPages={totalPages}
                onPageChange={setPageIndex}
                disabled={isLoading}
                pageSize={pageSize}
                onPageSizeChange={setPageSize}
                summary={t("rangeLabel", { from: rangeFrom, to: rangeFrom + Math.max(runs.length - 1, 0), total: totalCount })}
                compactSummary={totalCount.toLocaleString()}
            />
        </section>
    );
}
