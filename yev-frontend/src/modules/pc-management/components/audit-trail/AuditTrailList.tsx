"use client";

import { Pagination } from "@/components/ui/Pagination";
import { Fragment, useState, type ReactNode } from "react";
import { FilterX, RefreshCw, Search } from "lucide-react";
import { toast } from "react-toastify";
import { useTranslations } from "next-intl";

import { AuditTrailApi, type GetAuditTrailPageNationParams } from "@/modules/pc-management/api/audit-trail.api";
import type { AuditTrailDto } from "@/modules/pc-management/types/audit-trail.dto";
import { auditActionClasses, auditActionLabel, auditActions } from "./audit-trail-format";
import AuditTrailDiffView from "./AuditTrailDiffView";
import { useFetchEffect } from "@/modules/common/hooks/useFetchEffect";
import { StyledSelect } from "@/components/ui/StyledSelect";
import type { ApiResponseWithPageNation } from "@/types/api";
import { usePersistedState } from "@/modules/common/hooks/usePersistedState";
import { TableScroll } from "@/components/ui/TableScroll";

const PAGE_SIZE = 20;

const fieldLabelClassName = "mb-1 block text-xs font-semibold text-fg-muted";
const fieldClassName =
    "h-9 w-full rounded-md border border-line bg-card px-3 text-sm text-fg outline-none transition focus:border-brand focus:ring-2 focus:ring-brand-ring";

function formatDateTime(value: string) {
    if (!value) return "-";
    return new Date(value).toLocaleString("vi-VN");
}

interface AuditTrailListProps {
    // Attendance has its own audit table with the same row shape; defaults to Asset's.
    fetchPage?: (params: GetAuditTrailPageNationParams) => Promise<ApiResponseWithPageNation<AuditTrailDto>["data"]>;
    cacheKey?: string;
    // Replaces the page title, e.g. with a tab bar.
    header?: ReactNode;
    tablePlaceholder?: string;
    recordPlaceholder?: string;
}

// BE-recorded Create/Update/Delete/Restore history; needs Asset.AuditTrail.View (or Attendance.AuditTrail.View via fetchPage).
export default function AuditTrailList({
    fetchPage = AuditTrailApi.getAuditTrailPageNation,
    cacheKey = "audit-trail",
    header,
    tablePlaceholder = "Device, Branch...",
    recordPlaceholder,
}: AuditTrailListProps = {}) {
    const t = useTranslations("Asset.AuditTrail");
    const tCommon = useTranslations("Common");
    const [rows, setRows] = useState<AuditTrailDto[]>([]);
    const [expandedId, setExpandedId] = useState<number | null>(null);

    const [tableName, setTableName] = useState("");
    const [recordId, setRecordId] = useState("");
    const [recordName, setRecordName] = useState("");
    const [action, setAction] = useState("");
    const [changedBy, setChangedBy] = useState("");
    const [fromDate, setFromDate] = useState("");
    const [toDate, setToDate] = useState("");

    const [appliedFilters, setAppliedFilters] = useState({
        tableName: "",
        recordId: "",
        recordName: "",
        action: "",
        changedBy: "",
        fromDate: "",
        toDate: "",
    });

    const [pageIndex, setPageIndex] = useState(1);
    const [pageSize, setPageSize] = usePersistedState("page-size:pc-management/components/audit-trail/AuditTrailList", PAGE_SIZE);
    const [totalCount, setTotalCount] = useState(0);
    const [totalPages, setTotalPages] = useState(1);

    const { isLoading, error, refetch: fetchRows } = useFetchEffect(
        () =>
            fetchPage({
                pageIndex,
                pageSize,
                tableName: appliedFilters.tableName || undefined,
                recordId: appliedFilters.recordId ? Number(appliedFilters.recordId) : undefined,
                recordName: appliedFilters.recordName || undefined,
                action: appliedFilters.action || undefined,
                changedBy: appliedFilters.changedBy || undefined,
                fromDate: appliedFilters.fromDate || undefined,
                toDate: appliedFilters.toDate || undefined,
            }),
        [pageIndex, pageSize, appliedFilters],
        (result) => {
            setRows(result.data);
            setTotalCount(result.totalCount);
            setTotalPages(result.totalPages);
        },
        t("loadError"),
        (message) => toast.error(message),
        cacheKey
    );

    const handleSearch = () => {
        setPageIndex(1);
        setAppliedFilters({
            tableName: tableName.trim(),
            recordId: recordId.trim(),
            recordName: recordName.trim(),
            action,
            changedBy: changedBy.trim(),
            fromDate,
            toDate,
        });
    };

    const handleReset = () => {
        setTableName("");
        setRecordId("");
        setRecordName("");
        setAction("");
        setChangedBy("");
        setFromDate("");
        setToDate("");
        setPageIndex(1);
        setAppliedFilters({ tableName: "", recordId: "", recordName: "", action: "", changedBy: "", fromDate: "", toDate: "" });
    };

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
                {header ?? <h1 className="text-lg font-semibold text-fg">{t("title")}</h1>}
                <button
                    onClick={() => fetchRows()}
                    disabled={isLoading}
                    title={tCommon("refresh")}
                    aria-label={tCommon("refresh")}
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-line bg-card text-fg transition hover:bg-fill disabled:cursor-not-allowed disabled:opacity-50"
                >
                    <RefreshCw className="h-3.5 w-3.5" />
                </button>
            </div>

            <section className="rounded-lg border border-line bg-card p-2.5 shadow-sm">
                <div className="flex flex-wrap items-end gap-x-2 gap-y-2 [&>label]:w-[calc(50%-0.25rem)] sm:[&>label]:w-36">
                    <label className="block">
                        <span className={fieldLabelClassName}>{t("fieldTable")}</span>
                        <input
                            value={tableName}
                            onChange={(event) => setTableName(event.target.value)}
                            onKeyDown={(event) => event.key === "Enter" && handleSearch()}
                            placeholder={tablePlaceholder}
                            className={fieldClassName}
                        />
                    </label>
                    <label className="block">
                        <span className={fieldLabelClassName}>{t("fieldRecord")}</span>
                        <input
                            value={recordName}
                            onChange={(event) => setRecordName(event.target.value)}
                            onKeyDown={(event) => event.key === "Enter" && handleSearch()}
                            placeholder={recordPlaceholder ?? t("recordPlaceholder")}
                            className={fieldClassName}
                        />
                    </label>
                    <label className="block sm:w-28!">
                        <span className={fieldLabelClassName}>{t("fieldRecordId")}</span>
                        <input
                            value={recordId}
                            onChange={(event) => setRecordId(event.target.value.replace(/[^0-9]/g, ""))}
                            onKeyDown={(event) => event.key === "Enter" && handleSearch()}
                            placeholder={t("recordIdPlaceholder")}
                            className={fieldClassName}
                        />
                    </label>
                    <label className="block sm:w-32!">
                        <span className={fieldLabelClassName}>{t("fieldAction")}</span>
                        <StyledSelect
                            value={action}
                            onChange={setAction}
                            triggerClassName={`${fieldClassName} pr-8`}
                            options={[{ value: "", label: t("allActions") }, ...auditActions.map((value) => ({ value, label: auditActionLabel(t, value) }))]}
                        />
                    </label>
                    <label className="block">
                        <span className={fieldLabelClassName}>{t("fieldChangedBy")}</span>
                        <input
                            value={changedBy}
                            onChange={(event) => setChangedBy(event.target.value)}
                            onKeyDown={(event) => event.key === "Enter" && handleSearch()}
                            placeholder="YEV\..."
                            className={fieldClassName}
                        />
                    </label>
                    <label className="block sm:w-40!">
                        <span className={fieldLabelClassName}>{tCommon("fromDate")}</span>
                        <input type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} className={fieldClassName} />
                    </label>
                    <label className="block sm:w-40!">
                        <span className={fieldLabelClassName}>{tCommon("toDate")}</span>
                        <input type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} className={fieldClassName} />
                    </label>

                    <div className="flex items-center gap-1.5">
                        <button
                            onClick={handleSearch}
                            disabled={isLoading}
                            title={tCommon("search")}
                            aria-label={tCommon("search")}
                            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-md bg-[#e3000f] text-white transition hover:bg-[#b40009] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            <Search className="h-4 w-4" />
                        </button>
                        <button
                            onClick={handleReset}
                            disabled={isLoading}
                            title={tCommon("clearFilter")}
                            aria-label={tCommon("clearFilter")}
                            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-md border border-line bg-card text-fg-muted transition hover:bg-fill disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            <FilterX className="h-4 w-4" />
                        </button>
                    </div>
                </div>
            </section>

            <section className="overflow-hidden rounded-xl border border-line bg-card shadow-sm">

                {error && <div className="border-b border-brand-line bg-brand-tint px-4 py-3 text-sm text-danger">{error}</div>}

                <TableScroll>
                    <table className="min-w-full border-collapse text-left">
                        <thead>
                            <tr className="border-b border-line bg-sunken text-xs font-semibold uppercase tracking-[0.2em] text-fg-muted">
                                <th className="hidden lg:table-cell px-3 py-2">{t("colTable")}</th>
                                <th className="px-3 py-2">{t("fieldRecord")}</th>
                                <th className="px-3 py-2">{t("fieldAction")}</th>
                                <th className="px-3 py-2">{t("fieldChangedBy")}</th>
                                <th className="px-3 py-2">{t("colTime")}</th>
                                <th className="px-3 py-2 text-right">{t("colDetail")}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {!isLoading && rows.length === 0 && (
                                <tr>
                                    <td colSpan={6} className="px-6 py-8 text-center text-sm text-fg-muted">
                                        {tCommon("noData")}
                                    </td>
                                </tr>
                            )}
                            {rows.map((row) => (
                                <Fragment key={row.id}>
                                    <tr className="border-b border-line-soft">
                                        <td className="hidden lg:table-cell px-3 py-2 text-sm font-semibold text-fg">{row.tableName}</td>
                                        <td className="px-3 py-2 text-sm text-fg">
                                            <div className="flex items-center gap-2">
                                                <span>{row.recordName || "-"}</span>
                                                {row.affectedCount > 1 && (
                                                    <span className="shrink-0 rounded-full border border-[#cfe0fb] dark:border-line bg-[#eef4ff] dark:bg-fill px-2 py-0.5 text-[10px] font-semibold text-[#1d4ed8] dark:text-blue-300">
                                                        ×{row.affectedCount}
                                                    </span>
                                                )}
                                            </div>
                                            <div className="text-xs text-fg-muted">#{row.recordId}</div>
                                        </td>
                                        <td className="px-3 py-2">
                                            <span
                                                className={`inline-flex items-center whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold ${auditActionClasses[row.action] ?? "border border-line bg-sunken text-fg-muted"}`}
                                            >
                                                {auditActionLabel(t, row.action)}
                                            </span>
                                        </td>
                                        <td className="px-3 py-2 text-sm text-fg-muted">{row.changedBy}</td>
                                        <td className="px-3 py-2 text-sm text-fg-muted">{formatDateTime(row.changedAt)}</td>
                                        <td className="px-3 py-2 text-right">
                                            <button
                                                onClick={() => setExpandedId((current) => (current === row.id ? null : row.id))}
                                                className="cursor-pointer font-semibold text-fg-muted transition hover:text-fg"
                                            >
                                                {expandedId === row.id ? t("hide") : t("view")}
                                            </button>
                                        </td>
                                    </tr>
                                    {expandedId === row.id && (
                                        <tr className="border-b border-line-soft bg-sunken">
                                            <td colSpan={6} className="px-3 py-2">
                                                <AuditTrailDiffView
                                                    oldValues={row.oldValues}
                                                    newValues={row.newValues}
                                                    affectedCount={row.affectedCount}
                                                    tableName={row.tableName}
                                                />
                                            </td>
                                        </tr>
                                    )}
                                </Fragment>
                            ))}
                        </tbody>
                    </table>
                </TableScroll>

                <Pagination
                    pageSize={pageSize}
                    onPageSizeChange={setPageSize}
                    pageIndex={pageIndex}
                    totalPages={totalPages}
                    onPageChange={setPageIndex}
                    disabled={isLoading}
                    summary={isLoading ? tCommon("loading") : tCommon("showingRecords", { shown: rows.length, total: totalCount })}
                    compactSummary={isLoading ? tCommon("loading") : tCommon("showingRecords", { shown: rows.length, total: totalCount })}
                />
            </section>
        </div>
    );
}
