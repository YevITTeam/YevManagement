"use client";

import { useState } from "react";
import { FileDown, Loader2, RefreshCw, Search, ShieldOff } from "lucide-react";
import { toast } from "react-toastify";
import { useTranslations } from "next-intl";

import { ScanApi } from "@/modules/file-access/api/file-access.api";
import type { ReportRowDto } from "@/modules/file-access/types/file-access.dto";
import { useFetchEffect } from "@/modules/common/hooks/useFetchEffect";
import { usePersistedState } from "@/modules/common/hooks/usePersistedState";
import { getApiErrorMessage } from "@/lib/apiError";
import { Link } from "@/navigation";
import { saveBlob } from "@/modules/pc-management/components/usb-log/usb-log-format";
import ActionMenu from "@/components/ui/ActionMenu";
import { Pagination } from "@/components/ui/Pagination";
import { TableScroll } from "@/components/ui/TableScroll";
import { Badge } from "@/components/ui/Badge";
import { ErrorBar, IconButton, IconFlag, ListToolbar, SearchField, TableStatusRows, rowClassName, theadRowClassName } from "@/components/ui/ListToolbar";

const PAGE_SIZE = 50;
const cellClassName = "whitespace-nowrap px-4 py-2.5";

export default function PermissionReport() {
    const t = useTranslations("FileAccessScan");
    const tCommon = useTranslations("Common");
    const [rows, setRows] = useState<ReportRowDto[]>([]);
    const [keywordInput, setKeywordInput] = useState("");
    const [keyword, setKeyword] = useState("");
    const [pageIndex, setPageIndex] = useState(1);
    const [pageSize, setPageSize] = usePersistedState("page-size:file-access/components/scan/PermissionReport", PAGE_SIZE);
    const [totalCount, setTotalCount] = useState(0);
    const [totalPages, setTotalPages] = useState(1);
    const [isExporting, setIsExporting] = useState(false);

    const { isLoading, error, refetch } = useFetchEffect(
        () => ScanApi.getReport({ pageIndex, pageSize, keyword: keyword || undefined }),
        [pageIndex, pageSize, keyword],
        (page) => {
            setRows(page.data);
            setTotalCount(page.totalCount);
            setTotalPages(page.totalPages);
        },
        t("reportLoadError")
    );

    const search = () => {
        setPageIndex(1);
        setKeyword(keywordInput.trim());
    };

    const handleExport = async (explicitOnly: boolean) => {
        setIsExporting(true);
        try {
            const { blob, fileName } = await ScanApi.exportCsv(explicitOnly);
            saveBlob(blob, fileName ?? "folder-permissions.csv");
        } catch (err) {
            console.error(err);
            toast.error(getApiErrorMessage(err, t("exportError")));
        } finally {
            setIsExporting(false);
        }
    };

    const rangeFrom = totalCount === 0 ? 0 : (pageIndex - 1) * pageSize + 1;

    return (
        <section className="rounded-xl border border-line bg-card shadow-sm">
            <ListToolbar
                actions={
                    <>
                        <IconButton icon={RefreshCw} label={tCommon("refresh")} onClick={() => refetch()} disabled={isLoading} />
                        <ActionMenu
                            label={t("exportCsv")}
                            iconOnly
                            disabled={isExporting}
                            icon={isExporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
                            items={[
                                { label: t("exportExplicit"), onClick: () => handleExport(true) },
                                { label: t("exportAll"), title: t("exportAllHint"), onClick: () => handleExport(false) },
                            ]}
                        />
                    </>
                }
            >
                <h2 className="mr-2 text-sm font-semibold text-fg" title={t("reportHint")}>
                    {t("reportTitle")}
                </h2>
                <SearchField value={keywordInput} onChange={setKeywordInput} onEnter={search} placeholder={t("reportSearch")} wide />
                <IconButton icon={Search} label={tCommon("search")} onClick={search} disabled={isLoading} variant="primary" />
            </ListToolbar>

            <ErrorBar message={error} />

            <TableScroll className="relative">
                <table className="min-w-full text-left text-sm">
                    <thead>
                        <tr className={theadRowClassName}>
                            <th className="px-4 py-2.5">{t("colPath")}</th>
                            <th className="px-4 py-2.5">{t("colPrincipal")}</th>
                            <th className="px-4 py-2.5">{t("colType")}</th>
                            <th className="px-4 py-2.5">{t("colRights")}</th>
                            <th className="px-4 py-2.5">{t("colAccess")}</th>
                        </tr>
                    </thead>
                    <tbody>
                        <TableStatusRows loading={isLoading} empty={rows.length === 0} columns={5} />
                        {rows.map((row, index) => (
                            <tr key={`${row.folderId}-${row.principal}-${row.accessType}-${index}`} className={`${rowClassName} bg-card`}>
                                <td className={cellClassName}>
                                    <span className="inline-flex items-center gap-1.5">
                                        <Link
                                            href={{ pathname: "/file-access", query: { folder: String(row.folderId) } }}
                                            prefetch={false}
                                            className="max-w-[36rem] truncate font-medium text-fg hover:text-brand hover:underline"
                                            title={row.path}
                                        >
                                            {row.path}
                                        </Link>
                                        {row.inheritanceDisabled && <IconFlag icon={ShieldOff} label={t("inheritanceDisabled")} tone="warning" />}
                                    </span>
                                </td>
                                <td className={`${cellClassName} text-fg`}>{row.principal}</td>
                                <td className={`${cellClassName} text-fg-muted`}>{row.type}</td>
                                <td className="px-4 py-2.5 text-fg-muted">{row.rights}</td>
                                <td className={cellClassName}>
                                    <Badge variant={row.accessType === "Deny" ? "danger" : "success"}>{row.accessType}</Badge>
                                </td>
                            </tr>
                        ))}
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
                summary={t("rangeLabel", { from: rangeFrom, to: rangeFrom + Math.max(rows.length - 1, 0), total: totalCount })}
                compactSummary={totalCount.toLocaleString()}
            />
        </section>
    );
}
