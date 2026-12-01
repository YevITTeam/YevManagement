"use client";
import { Pagination } from "@/components/ui/Pagination";
import { forwardRef, useEffect, useImperativeHandle, useState } from "react";
import { X, Pencil } from "lucide-react";
import { toast } from "react-toastify";

import { IpApi } from "@/modules/pc-management/api/ip-api";
import type { IpAddressDto, IpAddressSkippedDto } from "@/modules/pc-management/types/ip.dto";
import { getApiErrorMessage } from "@/lib/apiError";
import IpForm, { type IpFormValues } from "./IpForm";
import IpBulkStatusForm, { type IpBulkStatusFormValues } from "./IpBulkStatusForm";
import { ipStatusClasses, ipStatusDotClasses, ipStatusLabels, ipStatusOptions } from "./ip-status";
import type { ListHandle, ListToolbarProps } from "../list-toolbar";
import { useFetchEffect } from "@/modules/common/hooks/useFetchEffect";
import { StyledSelect } from "@/components/ui/StyledSelect";
import { usePersistedState } from "@/modules/common/hooks/usePersistedState";

// 254 = all hosts of a /24, so one prefix fits a single page; the table scrolls internally.
const PAGE_SIZE = 254;
const VISIBLE_ROWS = 10;
const ROW_HEIGHT_PX = 53;

// IpAddresses are only generated/removed via IpPrefix; this list only edits status/note.
const IpAddressList = forwardRef<ListHandle, ListToolbarProps>(function IpAddressList({ onLoadingChange }, ref) {
    const [ipAddresses, setIpAddresses] = useState<IpAddressDto[]>([]);

    const [keyword, setKeyword] = useState("");
    const [appliedKeyword, setAppliedKeyword] = useState("");
    const [statusFilter, setStatusFilter] = useState<string>("");

    const [pageIndex, setPageIndex] = useState(1);
    const [pageSize, setPageSize] = usePersistedState("page-size:pc-management/components/ips/IpAddressList", PAGE_SIZE);
    const [totalCount, setTotalCount] = useState(0);
    const [totalPages, setTotalPages] = useState(1);

    const [formOpen, setFormOpen] = useState(false);
    const [editingIp, setEditingIp] = useState<IpAddressDto | null>(null);
    const [isSaving, setIsSaving] = useState(false);

    const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
    const [bulkFormOpen, setBulkFormOpen] = useState(false);
    const [isBulkSaving, setIsBulkSaving] = useState(false);
    const [skippedResult, setSkippedResult] = useState<IpAddressSkippedDto[] | null>(null);

    const { isLoading, error, refetch: fetchIpAddresses } = useFetchEffect(
        () =>
            IpApi.getIpAddressPageNation({
                pageIndex,
                pageSize,
                keyword: appliedKeyword || undefined,
                status: statusFilter !== "" ? Number(statusFilter) : undefined,
            }),
        [pageIndex, pageSize, appliedKeyword, statusFilter],
        (result) => {
            setIpAddresses(result.data);
            setTotalCount(result.totalCount);
            setTotalPages(result.totalPages);
        },
        "Không thể tải danh sách địa chỉ IP.",
        (message) => toast.error(message),
        "ip-addresses"
    );

    useEffect(() => {
        onLoadingChange?.(isLoading);
    }, [isLoading, onLoadingChange]);

    useImperativeHandle(ref, () => ({
        refresh: fetchIpAddresses,
        // No manual create for IpAddress; no-op to satisfy ListHandle.
        openCreate: () => {},
    }));

    // Bulk change accepts only status 0/1 and the server skips in-use IPs (2), so selection requires
    // the filter to be exactly 0 or 1.
    const canBulkSelect = statusFilter === "0" || statusFilter === "1";

    // Clear the selection on page/filter change; snapshot compared during render instead of an effect.
    const filtersKey = `${pageIndex}|${appliedKeyword}|${statusFilter}`;
    const [prevFiltersKey, setPrevFiltersKey] = useState(filtersKey);
    if (prevFiltersKey !== filtersKey) {
        setPrevFiltersKey(filtersKey);
        setSelectedIds(new Set());
    }

    const toggleSelected = (id: number) => {
        setSelectedIds((current) => {
            const next = new Set(current);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    const allOnPageSelected = ipAddresses.length > 0 && ipAddresses.every((ip) => selectedIds.has(ip.id));

    const toggleSelectAllOnPage = () => {
        setSelectedIds((current) => {
            const next = new Set(current);
            if (allOnPageSelected) {
                ipAddresses.forEach((ip) => next.delete(ip.id));
            } else {
                ipAddresses.forEach((ip) => next.add(ip.id));
            }
            return next;
        });
    };

    const handleSearch = () => {
        setPageIndex(1);
        setAppliedKeyword(keyword.trim());
    };

    const openEditForm = (ip: IpAddressDto) => {
        setEditingIp(ip);
        setFormOpen(true);
    };

    const closeForm = () => {
        if (isSaving) return;
        setFormOpen(false);
        setEditingIp(null);
    };

    const handleSubmitForm = async (values: IpFormValues) => {
        if (!editingIp) return;
        setIsSaving(true);
        try {
            await IpApi.updateIpAddress(editingIp.id, {
                status: Number(values.status),
                note: values.note.trim() || null,
            });
            toast.success("Cập nhật địa chỉ IP thành công");
            setFormOpen(false);
            setEditingIp(null);
            await fetchIpAddresses();
        } catch (err) {
            console.error(err);
            toast.error(getApiErrorMessage(err, "Cập nhật địa chỉ IP thất bại"));
        } finally {
            setIsSaving(false);
        }
    };

    const closeBulkForm = () => {
        if (isBulkSaving) return;
        setBulkFormOpen(false);
    };

    const handleSubmitBulkForm = async (values: IpBulkStatusFormValues) => {
        setIsBulkSaving(true);
        try {
            const response = await IpApi.updateIpAddressBulkStatus({
                ids: Array.from(selectedIds),
                status: Number(values.status),
                updateNote: values.updateNote,
                note: values.updateNote ? values.note.trim() || null : null,
            });
            toast.success(response.message || "Cập nhật trạng thái hàng loạt thành công");
            setBulkFormOpen(false);
            setSelectedIds(new Set());
            setSkippedResult(response.data.skippedIpAddresses.length > 0 ? response.data.skippedIpAddresses : null);
            await fetchIpAddresses();
        } catch (err) {
            console.error(err);
            toast.error(getApiErrorMessage(err, "Đổi trạng thái hàng loạt thất bại"));
        } finally {
            setIsBulkSaving(false);
        }
    };

    return (
        <div className="space-y-4">
            <section className="overflow-hidden rounded-xl border border-line bg-card shadow-sm">
                <div className="flex flex-col gap-3 border-b border-line bg-sunken p-4 md:flex-row md:items-center md:justify-between">
                    <div className="flex flex-wrap items-center gap-2">
                        <input
                            value={keyword}
                            onChange={(event) => setKeyword(event.target.value)}
                            onKeyDown={(event) => event.key === "Enter" && handleSearch()}
                            placeholder="Tìm theo địa chỉ IP, thiết bị..."
                            className="h-9 w-64 rounded-lg border border-line bg-card px-3 text-sm text-fg outline-none transition focus:border-brand focus:ring-2 focus:ring-brand-ring"
                        />
                        <button
                            onClick={handleSearch}
                            disabled={isLoading}
                            className="cursor-pointer h-9 rounded-lg border border-line bg-card px-4 text-sm font-semibold text-fg transition hover:bg-fill disabled:opacity-50"
                        >
                            Tìm kiếm
                        </button>
                        <StyledSelect
                            value={statusFilter}
                            onChange={(value) => {
                                setStatusFilter(value);
                                setPageIndex(1);
                            }}
                            triggerClassName="h-9 w-44 rounded-lg border border-line bg-card px-3 pr-9 text-sm text-fg outline-none transition focus:border-brand focus:ring-2 focus:ring-brand-ring"
                            options={[
                                { value: "", label: "Tất cả trạng thái" },
                                ...ipStatusOptions.map((status) => ({
                                    value: String(status),
                                    label: ipStatusLabels[status],
                                    dotClassName: ipStatusDotClasses[status],
                                })),
                            ]}
                        />
                        {canBulkSelect && selectedIds.size > 0 && (
                            <button
                                onClick={() => setBulkFormOpen(true)}
                                className="cursor-pointer h-9 rounded-lg bg-[#e3000f] px-4 text-sm font-semibold text-white transition hover:bg-[#b40009]"
                            >
                                Đổi trạng thái hàng loạt ({selectedIds.size})
                            </button>
                        )}
                    </div>
                </div>

                {error && (
                    <div className="border-b border-brand-line bg-brand-tint px-4 py-3 text-sm text-danger">{error}</div>
                )}

                {skippedResult && (
                    <div className="border-b border-[#fde68a] dark:border-warn-line bg-[#fffbeb] dark:bg-warn-tint px-4 py-3 text-sm text-[#92400e] dark:text-warn">
                        <div className="mb-2 flex items-center justify-between">
                            <span className="font-semibold">Đã bỏ qua {skippedResult.length} địa chỉ IP:</span>
                            <button
                                onClick={() => setSkippedResult(null)}
                                className="cursor-pointer font-semibold text-[#92400e] dark:text-warn transition hover:text-[#78350f] dark:hover:text-fg"
                                aria-label="Đóng"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>
                        <ul className="list-inside list-disc space-y-1">
                            {skippedResult.map((item) => (
                                <li key={item.id}>
                                    <strong>{item.ipAddress}</strong> — {item.reason}
                                </li>
                            ))}
                        </ul>
                    </div>
                )}

                <div className="overflow-x-auto overflow-y-auto" style={{ maxHeight: VISIBLE_ROWS * ROW_HEIGHT_PX }}>
                    <table className="min-w-full border-collapse text-left">
                        <thead className="sticky top-0 z-10">
                            <tr className="border-b border-line bg-sunken text-xs font-semibold uppercase tracking-[0.06em] text-fg-muted">
                                {canBulkSelect && (
                                    <th className="whitespace-nowrap px-4 py-3">
                                        <input
                                            type="checkbox"
                                            checked={allOnPageSelected}
                                            onChange={toggleSelectAllOnPage}
                                            aria-label="Chọn tất cả"
                                            className="cursor-pointer h-4 w-4 rounded border-line"
                                        />
                                    </th>
                                )}
                                <th className="whitespace-nowrap px-3 py-2">Địa chỉ IP</th>
                                <th className="hidden whitespace-nowrap px-3 py-2 lg:table-cell">Dải mạng</th>
                                <th className="whitespace-nowrap px-3 py-2">Thiết bị</th>
                                <th className="whitespace-nowrap px-3 py-2">Trạng thái</th>
                                <th className="hidden whitespace-nowrap px-3 py-2 lg:table-cell">Ghi chú</th>
                                <th className="whitespace-nowrap px-3 py-2 text-right">Thao tác</th>
                            </tr>
                        </thead>
                        <tbody>
                            {!isLoading && ipAddresses.length === 0 && (
                                <tr>
                                    <td colSpan={canBulkSelect ? 7 : 6} className="px-6 py-8 text-center text-sm text-fg-muted">
                                        Không có dữ liệu địa chỉ IP.
                                    </td>
                                </tr>
                            )}
                            {ipAddresses.map((ip) => (
                                <tr key={ip.id} className="border-b border-line-soft bg-card transition-colors even:bg-fill-alt hover:bg-hover">
                                    {canBulkSelect && (
                                        <td className="whitespace-nowrap px-4 py-4">
                                            <input
                                                type="checkbox"
                                                checked={selectedIds.has(ip.id)}
                                                onChange={() => toggleSelected(ip.id)}
                                                aria-label={`Chọn ${ip.ipAddress}`}
                                                className="cursor-pointer h-4 w-4 rounded border-line"
                                            />
                                        </td>
                                    )}
                                    <td className="whitespace-nowrap px-3 py-2 text-sm font-semibold text-fg">{ip.ipAddress}</td>
                                    <td className="hidden whitespace-nowrap px-3 py-2 text-sm text-fg-muted lg:table-cell">{ip.prefix ?? "—"}</td>
                                    <td className="whitespace-nowrap px-3 py-2 text-sm text-fg-muted">{ip.deviceCode ?? "—"}</td>
                                    <td className="whitespace-nowrap px-3 py-2">
                                        <span
                                            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold ${
                                                ipStatusClasses[ip.status] ?? "border border-line bg-sunken text-fg-muted"
                                            }`}
                                        >
                                            <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" />
                                            {ip.statusText || "Không xác định"}
                                        </span>
                                    </td>
                                    <td className="hidden max-w-[220px] truncate px-3 py-2 text-sm text-fg-muted lg:table-cell" title={ip.note ?? undefined}>
                                        {ip.note ?? "—"}
                                    </td>
                                    <td className="whitespace-nowrap px-3 py-2 text-right text-sm">
                                        <button
                                            onClick={() => openEditForm(ip)}
                                            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border transition disabled:cursor-not-allowed disabled:opacity-40 border-line text-fg-muted hover:bg-fill hover:text-fg"
                                            title="Sửa"
                                            aria-label="Sửa"
                                        >
                                            <Pencil className="h-3.5 w-3.5" />
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                <Pagination
                    pageSize={pageSize}
                    onPageSizeChange={setPageSize}
                    pageIndex={pageIndex}
                    totalPages={totalPages}
                    onPageChange={setPageIndex}
                    disabled={isLoading}
                    summary={isLoading ? "Đang tải dữ liệu..." : `Hiển thị ${ipAddresses.length} / ${totalCount} bản ghi`}
                    compactSummary={isLoading ? "Đang tải dữ liệu..." : `Hiển thị ${ipAddresses.length} / ${totalCount} bản ghi`}
                />
            </section>

            <IpForm
                isOpen={formOpen}
                initial={editingIp}
                loading={isSaving}
                onClose={closeForm}
                onSubmit={handleSubmitForm}
            />

            <IpBulkStatusForm
                isOpen={bulkFormOpen}
                selectedCount={selectedIds.size}
                loading={isBulkSaving}
                onClose={closeBulkForm}
                onSubmit={handleSubmitBulkForm}
            />
        </div>
    );
});

export default IpAddressList;
