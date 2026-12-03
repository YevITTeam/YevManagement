"use client";

import { Fragment, useState } from "react";
import { ChevronRight } from "lucide-react";
import { toast } from "react-toastify";
import { useTranslations } from "next-intl";

import { Pagination } from "@/components/ui/Pagination";
import { TableScroll } from "@/components/ui/TableScroll";
import { DateRange, ErrorBar, FilterActions, ListToolbar, SearchField, TableStatusRows, fieldClassName, rowClassName, theadRowClassName } from "@/components/ui/ListToolbar";
import { AuditTrailApi } from "@/modules/pc-management/api/audit-trail.api";
import type { AuditOperationDto, AuditTrailDto } from "@/modules/pc-management/types/audit-trail.dto";
import { useFetchEffect } from "@/modules/common/hooks/useFetchEffect";
import { usePersistedState } from "@/modules/common/hooks/usePersistedState";
import AuditTrailDiffView from "./AuditTrailDiffView";
import {
    auditActionClasses,
    auditActionLabel,
    auditFieldLabel,
    auditFieldValue,
    auditOperationLabel,
    auditTableLabel,
    isHiddenAuditField,
    parseAuditValues,
    primaryAuditEntry,
    type AuditRefs,
} from "./audit-trail-format";

const PAGE_SIZE = 20;
const COLUMNS = 5;
const emptyFilters = { keyword: "", changedBy: "", fromDate: "", toDate: "" };

type Translate = ReturnType<typeof useTranslations>;

// One row per user action (one request); expanding it shows every table that action touched.
export default function AuditOperationList() {
    const t = useTranslations("Asset.AuditTrail");
    const tCommon = useTranslations("Common");
    const [rows, setRows] = useState<AuditOperationDto[]>([]);
    const [expanded, setExpanded] = useState<string | null>(null);
    const [draft, setDraft] = useState(emptyFilters);
    const [applied, setApplied] = useState(emptyFilters);
    const [pageIndex, setPageIndex] = useState(1);
    const [pageSize, setPageSize] = usePersistedState("page-size:pc-management/components/audit-trail/AuditOperationList", PAGE_SIZE);
    const [totalCount, setTotalCount] = useState(0);
    const [totalPages, setTotalPages] = useState(1);

    const { isLoading, error, refetch } = useFetchEffect(
        () => AuditTrailApi.getOperations({ pageIndex, pageSize, ...applied }),
        [pageIndex, pageSize, applied],
        (result) => {
            setRows(result.data);
            setTotalCount(result.totalCount);
            setTotalPages(result.totalPages);
        },
        t("loadError"),
        (message) => toast.error(message),
        "audit-operations"
    );

    const handleSearch = () => {
        setPageIndex(1);
        setApplied({ ...draft, keyword: draft.keyword.trim(), changedBy: draft.changedBy.trim() });
    };

    const handleReset = () => {
        setPageIndex(1);
        setDraft(emptyFilters);
        setApplied(emptyFilters);
    };

    const summary = isLoading ? tCommon("loading") : tCommon("showingRecords", { shown: rows.length, total: totalCount });

    return (
        <div className="space-y-4">
            <h1 className="text-lg font-semibold text-fg">{t("title")}</h1>

            <section className="overflow-hidden rounded-xl border border-line bg-card shadow-sm">
                <ListToolbar>
                    <SearchField value={draft.keyword} onChange={(keyword) => setDraft({ ...draft, keyword })} onEnter={handleSearch} placeholder={t("keywordPlaceholder")} />
                    <input
                        value={draft.changedBy}
                        onChange={(event) => setDraft({ ...draft, changedBy: event.target.value })}
                        onKeyDown={(event) => event.key === "Enter" && handleSearch()}
                        placeholder={t("fieldChangedBy")}
                        aria-label={t("fieldChangedBy")}
                        className={`${fieldClassName} w-full sm:w-40`}
                    />
                    <DateRange from={draft.fromDate} to={draft.toDate} onChange={(range) => setDraft({ ...draft, ...range })} />
                    <FilterActions onSearch={handleSearch} onReset={handleReset} onRefresh={() => refetch()} disabled={isLoading} />
                </ListToolbar>

                <ErrorBar message={error} />

                <TableScroll>
                    <table className="min-w-full border-collapse text-left text-sm">
                        <thead>
                            <tr className={theadRowClassName}>
                                <th className="px-3 py-2">{t("colTime")}</th>
                                <th className="px-3 py-2">{t("fieldChangedBy")}</th>
                                <th className="px-3 py-2">{t("colOperation")}</th>
                                <th className="px-3 py-2">{t("fieldRecord")}</th>
                                <th className="hidden px-3 py-2 lg:table-cell">{t("colChanges")}</th>
                            </tr>
                        </thead>
                        <tbody>
                            <TableStatusRows loading={isLoading} empty={rows.length === 0} columns={COLUMNS} />
                            {rows.map((operation) => {
                                const main = primaryAuditEntry(operation);
                                const isOpen = expanded === operation.operationId;
                                return (
                                    <Fragment key={operation.operationId}>
                                        <tr
                                            className={`${rowClassName} cursor-pointer`}
                                            onClick={() => setExpanded(isOpen ? null : operation.operationId)}
                                            aria-expanded={isOpen}
                                        >
                                            <td className="whitespace-nowrap px-3 py-2 tabular-nums text-fg-muted">{new Date(operation.changedAt).toLocaleString()}</td>
                                            <td className="whitespace-nowrap px-3 py-2 text-fg-muted">{operation.changedBy === "System" ? t("system") : operation.changedBy}</td>
                                            <td className="whitespace-nowrap px-3 py-2 font-medium text-fg">
                                                <span className="inline-flex items-center gap-1.5">
                                                    <ChevronRight className={`h-3.5 w-3.5 shrink-0 text-fg-subtle transition ${isOpen ? "rotate-90" : ""}`} aria-hidden />
                                                    {auditOperationLabel(t, operation)}
                                                </span>
                                            </td>
                                            <td className="max-w-72 truncate px-3 py-2 text-fg" title={main.recordName ?? undefined}>
                                                {main.recordName || "-"}
                                                {main.affectedCount > 1 && <span className="ml-1.5 text-xs text-fg-subtle">×{main.affectedCount}</span>}
                                            </td>
                                            <td className="hidden max-w-md truncate px-3 py-2 text-fg-muted lg:table-cell">{changeSummary(t, operation, main)}</td>
                                        </tr>
                                        {isOpen && (
                                            <tr className="border-b border-line-soft bg-sunken">
                                                <td colSpan={COLUMNS} className="space-y-3 px-3 py-3">
                                                    {operation.entries.map((entry) => (
                                                        <EntryDetail key={entry.id} t={t} entry={entry} refs={operation.refs} />
                                                    ))}
                                                </td>
                                            </tr>
                                        )}
                                    </Fragment>
                                );
                            })}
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
                    summary={summary}
                    compactSummary={summary}
                />
            </section>
        </div>
    );
}

function EntryDetail({ t, entry, refs }: { t: Translate; entry: AuditTrailDto; refs: AuditRefs }) {
    return (
        <div className="rounded-lg border border-line bg-card">
            <div className="flex flex-wrap items-center gap-2 border-b border-line-soft px-3 py-2 text-xs">
                <span className={`rounded-full px-2 py-0.5 font-semibold ${auditActionClasses[entry.action] ?? "border border-line bg-sunken text-fg-muted"}`}>
                    {auditActionLabel(t, entry.action)}
                </span>
                <span className="font-semibold text-fg first-letter:uppercase">{auditTableLabel(t, entry.tableName)}</span>
                {entry.recordName && <span className="text-fg-muted">{entry.recordName}</span>}
            </div>
            <div className="p-2">
                <AuditTrailDiffView oldValues={entry.oldValues} newValues={entry.newValues} affectedCount={entry.affectedCount} tableName={entry.tableName} refs={refs} />
            </div>
        </div>
    );
}

// One changed field reads "Label: old → new"; several list their labels; other touched tables add a count.
function changeSummary(t: Translate, operation: AuditOperationDto, main: AuditTrailDto): string {
    const parts: string[] = [];
    if (main.action === "Update" && main.affectedCount === 1) {
        const before = parseAuditValues(main.oldValues) ?? {};
        const after = parseAuditValues(main.newValues) ?? {};
        const fields = Object.keys(after).filter((field) => !isHiddenAuditField(field));
        if (fields.length === 1) {
            const [field] = fields;
            parts.push(
                `${auditFieldLabel(t, field)}: ${auditFieldValue(t, main.tableName, field, before[field], operation.refs)} → ${auditFieldValue(t, main.tableName, field, after[field], operation.refs)}`
            );
        } else if (fields.length > 1) {
            parts.push(fields.slice(0, 3).map((field) => auditFieldLabel(t, field)).join(", ") + (fields.length > 3 ? ` ${t("moreFields", { count: fields.length - 3 })}` : ""));
        }
    }
    const others = operation.entries.length - 1;
    if (others > 0) parts.push(t("moreTables", { count: others }));
    return parts.join(" · ");
}
