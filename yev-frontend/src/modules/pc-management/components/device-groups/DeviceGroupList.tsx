"use client";

import { Pagination } from "@/components/ui/Pagination";
import { useEffect, useState } from "react";
import { RefreshCw, Search, Pencil, Trash2 } from "lucide-react";
import { toast } from "react-toastify";
import { useTranslations } from "next-intl";

import { DeviceGroupApi } from "@/modules/pc-management/api/device-group.api";
import type { DeviceGroupDto } from "@/modules/pc-management/types/device-group.dto";
import { DeviceDepartmentApi } from "@/modules/pc-management/api/device-department.api";
import type { DeviceDepartmentDto } from "@/modules/pc-management/types/device-department.dto";
import { SearchableSelect, type SelectOption } from "@/components/ui/SearchableSelect";
import DeviceGroupForm, { type DeviceGroupFormValues } from "./DeviceGroupForm";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import { getApiErrorMessage } from "@/lib/apiError";
import { useFetchEffect } from "@/modules/common/hooks/useFetchEffect";
import { usePersistedState } from "@/modules/common/hooks/usePersistedState";
import { TableScroll } from "@/components/ui/TableScroll";

const PAGE_SIZE = 10;

export default function DeviceGroupList() {
    const t = useTranslations("Asset.DeviceGroup");
    const tCommon = useTranslations("Common");
    const [deviceGroups, setDeviceGroups] = useState<DeviceGroupDto[]>([]);

    const [keyword, setKeyword] = useState("");
    const [appliedKeyword, setAppliedKeyword] = useState("");

    const [departments, setDepartments] = useState<DeviceDepartmentDto[]>([]);
    const [departmentFilter, setDepartmentFilter] = useState<string>("");

    const [pageIndex, setPageIndex] = useState(1);
    const [pageSize, setPageSize] = usePersistedState("page-size:pc-management/components/device-groups/DeviceGroupList", PAGE_SIZE);
    const [totalCount, setTotalCount] = useState(0);
    const [totalPages, setTotalPages] = useState(1);

    const [formOpen, setFormOpen] = useState(false);
    const [formMode, setFormMode] = useState<"create" | "edit">("create");
    const [editingDeviceGroup, setEditingDeviceGroup] = useState<DeviceGroupDto | null>(null);
    const [isSaving, setIsSaving] = useState(false);

    const [deletingDeviceGroup, setDeletingDeviceGroup] = useState<DeviceGroupDto | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);

    const { isLoading, error, refetch: fetchDeviceGroups } = useFetchEffect(
        () =>
            DeviceGroupApi.getDeviceGroupPageNation({
                pageIndex,
                pageSize,
                keyword: appliedKeyword || undefined,
                departmentId: departmentFilter ? Number(departmentFilter) : undefined,
            }),
        [pageIndex, pageSize, appliedKeyword, departmentFilter],
        (result) => {
            setDeviceGroups(result.data);
            setTotalCount(result.totalCount);
            setTotalPages(result.totalPages);
        },
        t("loadError"),
        (message) => toast.error(message),
        "device-groups"
    );

    useEffect(() => {
        DeviceDepartmentApi.getAllDeviceDepartments()
            .then((data) => setDepartments(data))
            .catch((err) => console.error(err));
    }, []);

    const handleSearch = () => {
        setPageIndex(1);
        setAppliedKeyword(keyword.trim());
    };

    const openCreateForm = () => {
        setFormMode("create");
        setEditingDeviceGroup(null);
        setFormOpen(true);
    };

    const openEditForm = (deviceGroup: DeviceGroupDto) => {
        setFormMode("edit");
        setEditingDeviceGroup(deviceGroup);
        setFormOpen(true);
    };

    const closeForm = () => {
        if (isSaving) return;
        setFormOpen(false);
        setEditingDeviceGroup(null);
    };

    const handleSubmitForm = async (values: DeviceGroupFormValues) => {
        setIsSaving(true);
        try {
            if (formMode === "create") {
                await DeviceGroupApi.createDeviceGroup(values);
                toast.success(t("createSuccess"));
            } else if (editingDeviceGroup) {
                await DeviceGroupApi.updateDeviceGroup(editingDeviceGroup.id, values);
                toast.success(t("updateSuccess"));
            }
            setFormOpen(false);
            setEditingDeviceGroup(null);
            await fetchDeviceGroups();
        } catch (err) {
            console.error(err);
            toast.error(getApiErrorMessage(err, formMode === "create" ? t("createError") : t("updateError")));
        } finally {
            setIsSaving(false);
        }
    };

    const handleDelete = async () => {
        if (!deletingDeviceGroup) return;
        setIsDeleting(true);
        try {
            await DeviceGroupApi.deleteDeviceGroup(deletingDeviceGroup.id);
            toast.success(t("deleteSuccess"));
            setDeletingDeviceGroup(null);
            await fetchDeviceGroups();
        } catch (err) {
            console.error(err);
            toast.error(getApiErrorMessage(err, t("deleteError")));
        } finally {
            setIsDeleting(false);
        }
    };

    const departmentOptions: SelectOption[] = departments.map((d) => ({
        value: d.id,
        label: d.departmentName,
        searchText: d.departmentName.toLowerCase(),
    }));

    return (
        <div className="space-y-4">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <div>
                    <h1 className="text-lg font-semibold text-fg">{t("title")}</h1>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <button
                        onClick={() => fetchDeviceGroups()}
                        disabled={isLoading}
                        className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-card px-3 py-1.5 text-xs font-semibold text-fg transition hover:bg-fill disabled:opacity-50"
                    >
                        <RefreshCw className="h-3.5 w-3.5" /> {tCommon("refresh")}
                    </button>
                    <button
                        onClick={openCreateForm}
                        className="cursor-pointer rounded-lg bg-[#e3000f] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#b40009]"
                    >
                        + {tCommon("add")}
                    </button>
                </div>
            </div>

            <section className="overflow-hidden rounded-xl border border-line bg-card shadow-sm">
                <div className="flex flex-col gap-3 border-b border-line bg-sunken p-4 md:flex-row md:items-center md:justify-between">
                    <div className="flex flex-wrap gap-2">
                        <input
                            value={keyword}
                            onChange={(event) => setKeyword(event.target.value)}
                            onKeyDown={(event) => event.key === "Enter" && handleSearch()}
                            placeholder={t("searchPlaceholder")}
                            className="h-9 w-64 rounded-lg border border-line bg-card px-3 text-sm text-fg outline-none transition focus:border-brand focus:ring-2 focus:ring-brand-ring"
                        />
                        <SearchableSelect
                            options={departmentOptions}
                            value={departmentFilter === "" ? "" : Number(departmentFilter)}
                            onChange={(v) => {
                                setPageIndex(1);
                                setDepartmentFilter(v === "" ? "" : String(v));
                            }}
                            placeholder={t("allDepartmentsOption")}
                            triggerClassName="h-9 w-56 rounded-lg border border-line bg-card px-3 pr-9 text-sm text-fg outline-none transition focus:border-brand focus:ring-2 focus:ring-brand-ring"
                        />
                        <button
                            onClick={handleSearch}
                            disabled={isLoading}
                            title={tCommon("search")}
                            aria-label={tCommon("search")}
                            className="cursor-pointer rounded-lg border border-line bg-card text-fg transition hover:bg-fill disabled:opacity-50 inline-flex h-9 w-9 shrink-0 items-center justify-center"
                        >
                            <Search className="h-4 w-4" />
                        </button>
                    </div>
                </div>

                {error && (
                    <div className="border-b border-brand-line bg-brand-tint px-4 py-3 text-sm text-danger">{error}</div>
                )}

                <TableScroll>
                    <table className="min-w-full border-collapse text-left">
                        <thead>
                            <tr className="border-b border-line bg-sunken text-xs font-semibold uppercase tracking-[0.2em] text-fg-muted">
                                <th className="px-3 py-2">ID</th>
                                <th className="px-3 py-2">{t("colCode")}</th>
                                <th className="px-3 py-2">{t("colName")}</th>
                                <th className="px-3 py-2">{t("colDepartment")}</th>
                                <th className="px-3 py-2 text-right">{tCommon("actions")}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {!isLoading && deviceGroups.length === 0 && (
                                <tr>
                                    <td colSpan={5} className="px-6 py-8 text-center text-sm text-fg-muted">
                                        {t("noData")}
                                    </td>
                                </tr>
                            )}
                            {deviceGroups.map((deviceGroup) => (
                                <tr key={deviceGroup.id} className="border-b border-line-soft bg-card transition-colors even:bg-fill-alt hover:bg-hover">
                                    <td className="px-3 py-2 text-sm font-semibold text-fg">{deviceGroup.id}</td>
                                    <td className="px-3 py-2 text-sm text-fg">{deviceGroup.groupCode}</td>
                                    <td className="px-3 py-2 text-sm text-fg-muted">{deviceGroup.groupName}</td>
                                    <td className="px-3 py-2 text-sm text-fg-muted">{deviceGroup.departmentName}</td>
                                    <td className="px-3 py-2 text-right text-sm">
                                        <div className="inline-flex items-center gap-1.5">
                                            <button
                                                onClick={() => openEditForm(deviceGroup)}
                                                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-line text-fg-muted transition hover:bg-fill hover:text-fg disabled:cursor-not-allowed disabled:opacity-40"
                                                title={tCommon("edit")}
                                                aria-label={tCommon("edit")}
                                            >
                                                <Pencil className="h-3.5 w-3.5" />
                                            </button>
                                            <button
                                                onClick={() => setDeletingDeviceGroup(deviceGroup)}
                                                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-brand-line text-danger transition hover:bg-brand-tint disabled:cursor-not-allowed disabled:opacity-40"
                                                title={tCommon("delete")}
                                                aria-label={tCommon("delete")}
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </button>
                                        </div>
                                    </td>
                                </tr>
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
                    summary={isLoading ? tCommon("loading") : tCommon("showingRecords", { shown: deviceGroups.length, total: totalCount })}
                    compactSummary={isLoading ? tCommon("loading") : tCommon("showingRecords", { shown: deviceGroups.length, total: totalCount })}
                />
            </section>

            <DeviceGroupForm
                isOpen={formOpen}
                mode={formMode}
                initial={editingDeviceGroup}
                loading={isSaving}
                onClose={closeForm}
                onSubmit={handleSubmitForm}
            />

            <ConfirmDialog
                isOpen={deletingDeviceGroup !== null}
                title={t("deleteTitle")}
                message={t.rich("deleteMessage", {
                    name: deletingDeviceGroup?.groupName ?? "",
                    b: (chunks) => <strong>{chunks}</strong>,
                })}
                approveLabel={tCommon("confirmDeleteApprove")}
                deniedLabel={tCommon("confirmDeleteDenied")}
                loading={isDeleting}
                onApprove={handleDelete}
                onDenied={() => {
                    if (!isDeleting) setDeletingDeviceGroup(null);
                }}
            />
        </div>
    );
}
