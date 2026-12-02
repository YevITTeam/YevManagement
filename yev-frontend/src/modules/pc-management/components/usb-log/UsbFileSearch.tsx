"use client";

import { Fragment, useState, type ReactNode } from "react";
import { TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "react-toastify";

import { Pagination } from "@/components/ui/Pagination";
import { NO_SORT, SortableTh, type SortState } from "@/components/ui/SortableTh";
import { StyledSelect } from "@/components/ui/StyledSelect";
import { useFetchEffect } from "@/modules/common/hooks/useFetchEffect";
import { UsbLogApi } from "@/modules/pc-management/api/usb-log.api";
import type { UsbFileSearchDto } from "@/modules/pc-management/types/usb-log.dto";
import { useRouter } from "@/navigation";
import UsbExportButton from "./UsbExportButton";
import { DateRange, ErrorBar, FilterActions, ListToolbar, SearchField, TableStatusRows, ToggleChip, fieldClassName, rowClassName, theadRowClassName } from "@/components/ui/ListToolbar";
import { UsbOwnerCell, UsbOwnerFilterFields, useUsbOwnerOptions } from "./UsbOwnerFilter";
import { UsbFileAction } from "./UsbSessionFiles";
import FormDialog from "@/components/common/FormDialog";
import { formatBytes, formatDateTime } from "./usb-log-format";
import { readPersisted, usePersistOnChange, usePersistedState } from "@/modules/common/hooks/usePersistedState";
import { TableScroll } from "@/components/ui/TableScroll";

const PAGE_SIZE = 20;
const COLUMNS = 8;
// UsbFileAction.Created: a file written onto the device.
const FILE_CREATED = 1;

const emptyFilters = { keyword: "", extension: "", fromDate: "", toDate: "", direction: "", sizeBytes: "", sensitiveOnly: false, branchId: 0, departmentId: 0 };

// Leak investigation starts from the file: every operation on it across all PCs, with the machine, user and USB.
export default function UsbFileSearch() {
    const t = useTranslations("usbLog");
    const router = useRouter();
    const owners = useUsbOwnerOptions();
    const [rows, setRows] = useState<UsbFileSearchDto[]>([]);
    const [detail, setDetail] = useState<UsbFileSearchDto | null>(null);

    // Filters, page and sort survive opening a machine and coming back.
    const [saved] = useState(() => readPersisted<{ draft: typeof emptyFilters; applied: typeof emptyFilters; pageIndex: number; sort: SortState }>("list:pc/usb-log:files"));
    const [draft, setDraft] = useState({ ...emptyFilters, ...saved?.draft });
    const [applied, setApplied] = useState({ ...emptyFilters, ...saved?.applied });
    const [pageIndex, setPageIndex] = useState(saved?.pageIndex ?? 1);
    const [pageSize, setPageSize] = usePersistedState("page-size:pc-management/components/usb-log/UsbFileSearch", PAGE_SIZE);
    const [sort, setSort] = useState<SortState>(saved?.sort ?? NO_SORT);
    const [totalCount, setTotalCount] = useState(0);
    const [totalPages, setTotalPages] = useState(1);
    usePersistOnChange("list:pc/usb-log:files", { draft, applied, pageIndex, sort });

    const filterParams = () => ({
        keyword: applied.keyword || undefined,
        extension: applied.extension || undefined,
        fromDate: applied.fromDate || undefined,
        toDate: applied.toDate || undefined,
        direction: applied.direction || undefined,
        sizeBytes: toBytes(applied.sizeBytes),
        sensitiveOnly: applied.sensitiveOnly,
        branchId: applied.branchId || undefined,
        departmentId: applied.departmentId || undefined,
    });

    const { isLoading, error, refetch } = useFetchEffect(
        () => UsbLogApi.searchFiles({ pageIndex, pageSize, ...filterParams(), ...sort }),
        [pageIndex, pageSize, applied, sort],
        (result) => {
            setRows(result.data);
            setTotalCount(result.totalCount);
            setTotalPages(result.totalPages);
        },
        t("fileSearch.loadError"),
        (message) => toast.error(message),
        "usb-file-search"
    );

    const handleSort = (next: SortState) => {
        setPageIndex(1);
        setSort(next);
    };

    const handleSearch = () => {
        setPageIndex(1);
        setApplied({ ...draft, keyword: draft.keyword.trim(), extension: draft.extension.trim() });
    };

    const handleReset = () => {
        setPageIndex(1);
        setDraft(emptyFilters);
        setApplied(emptyFilters);
    };

    const openMachine = (row: UsbFileSearchDto) => {
        const query: Record<string, string> = { machine: row.machineName, tab: "files" };
        if (row.deviceId) query.deviceId = String(row.deviceId);
        router.push({ pathname: "/pc/usb-log", query });
    };

    const directionOptions = [
        { value: "", label: t("fileSearch.allDirections") },
        { value: "out", label: t("fileSearch.out") },
        { value: "in", label: t("fileSearch.in") },
        { value: "deleted", label: t("fileSearch.deleted") },
    ];

    const summary = isLoading ? t("common.loadingData") : t("fileSearch.shown", { shown: rows.length, total: totalCount });

    return (
        <section className="overflow-hidden rounded-xl border border-line bg-card shadow-sm">
            <ListToolbar
                actions={<UsbExportButton items={[{ label: t("common.export"), fallbackFileName: "ThaoTacFileNgoaiVi.xlsx", download: () => UsbLogApi.exportFiles(filterParams()) }]} />}
            >
                <SearchField value={draft.keyword} onChange={(keyword) => setDraft({ ...draft, keyword })} onEnter={handleSearch} placeholder={t("fileSearch.searchPlaceholder")} wide />
                <input
                    value={draft.extension}
                    onChange={(event) => setDraft({ ...draft, extension: event.target.value })}
                    onKeyDown={(event) => event.key === "Enter" && handleSearch()}
                    placeholder=".xlsx"
                    aria-label={t("fileSearch.extension")}
                    title={t("fileSearch.extension")}
                    className={`${fieldClassName} w-24`}
                />
                <input
                    value={draft.sizeBytes}
                    onChange={(event) => setDraft({ ...draft, sizeBytes: event.target.value })}
                    onKeyDown={(event) => event.key === "Enter" && handleSearch()}
                    inputMode="numeric"
                    placeholder={t("fileSearch.size")}
                    aria-label={t("fileSearch.size")}
                    title={t("fileSearch.sizeTitle")}
                    className={`${fieldClassName} w-32`}
                />
                <DateRange from={draft.fromDate} to={draft.toDate} onChange={(range) => setDraft({ ...draft, ...range })} title={t("fileSearch.dateRange")} />
                <div className="w-[calc(50%-0.25rem)] sm:w-36">
                    <StyledSelect
                        value={draft.direction}
                        onChange={(direction) => setDraft({ ...draft, direction })}
                        options={directionOptions}
                        ariaLabel={t("common.actions")}
                        triggerClassName={`${fieldClassName} w-full pr-8`}
                    />
                </div>
                <UsbOwnerFilterFields options={owners} value={draft} onChange={(owner) => setDraft({ ...draft, ...owner })} />
                <ToggleChip
                    checked={draft.sensitiveOnly}
                    onChange={(sensitiveOnly) => setDraft({ ...draft, sensitiveOnly })}
                    icon={TriangleAlert}
                    label={t("files.sensitive")}
                    title={t("files.sensitiveTitle")}
                    compact
                />
                <FilterActions onSearch={handleSearch} onReset={handleReset} onRefresh={() => refetch()} disabled={isLoading} />
            </ListToolbar>

            <ErrorBar message={error} />

            <TableScroll className="relative">
                <table className="min-w-full border-collapse text-left text-sm">
                    <thead>
                        <tr className={theadRowClassName}>
                            <SortableTh label={t("files.time")} sortKey="occurredAt" sort={sort} onSort={handleSort} className="px-3 py-2" />
                            <SortableTh label={t("common.file")} sortKey="filePath" sort={sort} onSort={handleSort} className="px-3 py-2" />
                            <SortableTh label={t("common.actions")} sortKey="action" sort={sort} onSort={handleSort} className="hidden px-3 py-2 sm:table-cell" />
                            <SortableTh label={t("files.size")} sortKey="sizeBytes" sort={sort} onSort={handleSort} className="hidden px-3 py-2 text-right 2xl:table-cell" />
                            <SortableTh label={t("common.machine")} sortKey="machineName" sort={sort} onSort={handleSort} className="px-3 py-2" />
                            <th className="hidden px-3 py-2 2xl:table-cell">{t("common.owner")}</th>
                            <SortableTh label={t("common.user")} sortKey="windowsUser" sort={sort} onSort={handleSort} className="hidden px-3 py-2 md:table-cell" />
                            <th className="hidden px-3 py-2 lg:table-cell">{t("common.peripheral")}</th>
                        </tr>
                    </thead>
                    <tbody>
                        <TableStatusRows loading={isLoading} empty={rows.length === 0} columns={COLUMNS} emptyText={t("fileSearch.empty")} />
                        {rows.map((row) => (
                            <tr key={row.id} onClick={() => setDetail(row)} className={`${rowClassName} cursor-pointer`}>
                                <td className="whitespace-nowrap px-3 py-2 tabular-nums text-fg-muted">{formatDateTime(row.occurredAt)}</td>
                                <td className="max-w-80 truncate px-3 py-2 text-fg" title={row.filePath}>
                                    {row.isSensitive && <TriangleAlert className="mr-1 inline h-3.5 w-3.5 align-[-2px] text-brand" aria-label={t("files.sensitive")} />}
                                    {fileName(row.filePath)}
                                </td>
                                <td className="hidden whitespace-nowrap px-3 py-2 sm:table-cell">
                                    <UsbFileAction action={row.action} text={row.actionText} />
                                </td>
                                <td className="hidden whitespace-nowrap px-3 py-2 text-right tabular-nums text-fg-muted 2xl:table-cell">{formatBytes(row.sizeBytes)}</td>
                                <td className="whitespace-nowrap px-3 py-2">
                                    <div className="font-semibold text-fg">{row.deviceCode ?? row.machineName}</div>
                                    {row.deviceCode && <div className="text-xs text-fg-muted">{row.machineName}</div>}
                                </td>
                                <td className="hidden px-3 py-2 text-fg 2xl:table-cell">
                                    <UsbOwnerCell branchName={row.branchName} departmentName={row.departmentName} />
                                </td>
                                <td className="hidden px-3 py-2 text-fg-muted md:table-cell">{row.windowsUser || "-"}</td>
                                <td className="hidden px-3 py-2 lg:table-cell">
                                    <div className="whitespace-nowrap text-fg">{row.usbAlias ?? row.friendlyName ?? "-"}</div>
                                    <div className="break-all text-xs text-fg-subtle">{row.serialNumber}</div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </TableScroll>

            <Pagination pageSize={pageSize} onPageSizeChange={setPageSize} pageIndex={pageIndex} totalPages={totalPages} onPageChange={setPageIndex} disabled={isLoading} summary={summary} compactSummary={summary} />

            <FormDialog
                isOpen={detail !== null}
                title={t("fileSearch.detailTitle")}
                onClose={() => setDetail(null)}
                onSubmit={() => detail && openMachine(detail)}
                submitLabel={t("fileSearch.openMachine")}
                cancelLabel={t("common.close")}
                maxWidthClassName="max-w-xl"
            >
                {detail && <UsbFileDetail file={detail} />}
            </FormDialog>
        </section>
    );
}

const fileName = (path: string) => path.split(/[\\/]/).filter(Boolean).pop() ?? path;

function UsbFileDetail({ file }: { file: UsbFileSearchDto }) {
    const t = useTranslations("usbLog");
    const rows: [string, ReactNode][] = [
        [t("files.time"), formatDateTime(file.occurredAt)],
        [t("common.actions"), <UsbFileAction key="action" action={file.action} text={file.actionText} />],
        // Writes onto the device only expose the destination; the PC-side source is never observed.
        [t("fileSearch.from"), file.oldFilePath ?? (file.action === FILE_CREATED ? <span className="text-fg-subtle">{t("fileSearch.sourceUnknown")}</span> : null)],
        [file.oldFilePath || file.action === FILE_CREATED ? t("fileSearch.to") : t("fileSearch.path"), file.filePath],
        [t("files.size"), formatBytes(file.sizeBytes)],
        [t("common.machine"), [file.deviceCode, file.machineName].filter(Boolean).join(" · ")],
        [t("common.owner"), [file.branchName, file.departmentName].filter(Boolean).join(" · ") || null],
        [t("common.user"), file.windowsUser],
        [t("common.peripheral"), [file.usbAlias ?? file.friendlyName, file.serialNumber].filter(Boolean).join(" · ")],
    ];
    return (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
            {file.isSensitive && (
                <p className="col-span-2 flex items-center gap-1.5 text-brand">
                    <TriangleAlert className="h-3.5 w-3.5" />
                    {t("files.sensitiveTitle")}
                </p>
            )}
            {rows
                .filter(([, value]) => value !== null && value !== "")
                .map(([label, value]) => (
                    <Fragment key={label}>
                        <dt className="whitespace-nowrap text-fg-muted">{label}</dt>
                        <dd className="text-fg wrap-anywhere">{value}</dd>
                    </Fragment>
                ))}
        </dl>
    );
}

// Accepts the size as Windows Properties shows it ("1.234.567" or "1,234,567"); anything else means no filter.
function toBytes(value: string) {
    const digits = value.replace(/[\s.,]/g, "");
    return /^\d+$/.test(digits) ? Number(digits) : undefined;
}
