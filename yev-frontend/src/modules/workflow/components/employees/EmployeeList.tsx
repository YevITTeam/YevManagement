"use client";

import { useState } from "react";
import { RefreshCw, Building2, Users, Search, Pencil, Trash2, DownloadCloud } from "lucide-react";
import { toast } from "react-toastify";
import { useTranslations } from "next-intl";

import { EmployeeApi } from "@/modules/workflow/api/employee.api";
import type { EmployeeDto } from "@/modules/workflow/types/employee.dto";
import EmployeeForm, { type EmployeeFormValues } from "./EmployeeForm";
import EmployeeOrgUnitsDialog from "./EmployeeOrgUnitsDialog";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import { EmptyState } from "@/components/common/EmptyState";
import { TableSkeletonRows } from "@/components/common/TableSkeletonRows";
import { Pagination } from "@/components/ui/Pagination";
import { Badge } from "@/components/ui/Badge";
import { type SelectOption } from "@/components/ui/SearchableSelect";
import { getApiErrorMessage } from "@/lib/apiError";
import { useFetchEffect } from "@/modules/common/hooks/useFetchEffect";
import { hasPermission } from "@/modules/auth/lib/permissions";
import { useAuth } from "@/modules/auth/context/AuthContext";
import { AuthApi } from "@/modules/auth/api/auth.api";
import type { UserDto } from "@/modules/auth/types/auth.dto";
import { usePersistedState } from "@/modules/common/hooks/usePersistedState";
import { TableScroll } from "@/components/ui/TableScroll";

const PAGE_SIZE = 10;

export default function EmployeeList() {
    const t = useTranslations("Workflow.Employee");
    const tCommon = useTranslations("Common");
    const { user } = useAuth();
    const canManage = hasPermission(user, "Workflow.Organization.Manage");

    const [employees, setEmployees] = useState<EmployeeDto[]>([]);

    const [keyword, setKeyword] = useState("");
    const [appliedKeyword, setAppliedKeyword] = useState("");

    const [pageIndex, setPageIndex] = useState(1);
    const [pageSize, setPageSize] = usePersistedState("page-size:workflow/components/employees/EmployeeList", PAGE_SIZE);
    const [totalCount, setTotalCount] = useState(0);
    const [totalPages, setTotalPages] = useState(1);

    const [formOpen, setFormOpen] = useState(false);
    const [formMode, setFormMode] = useState<"create" | "edit">("create");
    const [editingItem, setEditingItem] = useState<EmployeeDto | null>(null);
    const [isSaving, setIsSaving] = useState(false);

    const [deletingItem, setDeletingItem] = useState<EmployeeDto | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);

    const [orgUnitsFor, setOrgUnitsFor] = useState<EmployeeDto | null>(null);

    const [syncConfirmOpen, setSyncConfirmOpen] = useState(false);
    const [isSyncing, setIsSyncing] = useState(false);

    const handleSync = async () => {
        setIsSyncing(true);
        try {
            const r = await EmployeeApi.syncFromAttendance();
            toast.success(
                t("syncSuccess", {
                    created: r.employeesCreated,
                    updated: r.employeesUpdated,
                    deactivated: r.employeesDeactivated,
                    linked: r.employeesLinkedToAccount,
                    units: r.orgUnitsCreated,
                })
            );
            if (r.accountsMovedFrom.length > 0) toast.info(t("syncAccountsMoved", { list: r.accountsMovedFrom.join(", ") }));
            setSyncConfirmOpen(false);
            await fetchEmployees();
        } catch (err) {
            console.error(err);
            toast.error(getApiErrorMessage(err, t("syncError")));
        } finally {
            setIsSyncing(false);
        }
    };

    const [identityUsers, setIdentityUsers] = useState<UserDto[]>([]);
    const { isLoading: isLoadingUsers } = useFetchEffect(
        () => AuthApi.getAllUsersWithRoles(),
        [],
        (result) => setIdentityUsers(result),
        t("loadUsersError"),
        (message) => toast.error(message)
    );
    const userOptions: SelectOption[] = identityUsers.map((u) => ({
        value: u.id,
        label: `${u.fullName} (${u.userName})`,
        searchText: `${u.fullName} ${u.userName}`.toLowerCase(),
    }));

    const { isLoading, error, refetch: fetchEmployees } = useFetchEffect(
        () => EmployeeApi.getEmployeePageNation({ pageIndex, pageSize, keyword: appliedKeyword || undefined }),
        [pageIndex, pageSize, appliedKeyword],
        (result) => {
            setEmployees(result.data);
            setTotalCount(result.totalCount);
            setTotalPages(result.totalPages);
        },
        t("loadError"),
        (message) => toast.error(message)
    );

    const handleSearch = () => {
        setPageIndex(1);
        setAppliedKeyword(keyword.trim());
    };

    const openCreateForm = () => {
        setFormMode("create");
        setEditingItem(null);
        setFormOpen(true);
    };

    const openEditForm = (item: EmployeeDto) => {
        setFormMode("edit");
        setEditingItem(item);
        setFormOpen(true);
    };

    const closeForm = () => {
        if (isSaving) return;
        setFormOpen(false);
        setEditingItem(null);
    };

    const handleSubmitForm = async (values: EmployeeFormValues) => {
        setIsSaving(true);
        try {
            if (formMode === "create") {
                await EmployeeApi.createEmployee(values);
                toast.success(t("createSuccess"));
            } else if (editingItem) {
                await EmployeeApi.updateEmployee(editingItem.id, values);
                toast.success(t("updateSuccess"));
            }
            setFormOpen(false);
            setEditingItem(null);
            await fetchEmployees();
        } catch (err) {
            console.error(err);
            toast.error(getApiErrorMessage(err, formMode === "create" ? t("createError") : t("updateError")));
        } finally {
            setIsSaving(false);
        }
    };

    const handleDelete = async () => {
        if (!deletingItem) return;
        setIsDeleting(true);
        try {
            await EmployeeApi.deleteEmployee(deletingItem.id);
            toast.success(t("deleteSuccess"));
            setDeletingItem(null);
            await fetchEmployees();
        } catch (err) {
            console.error(err);
            toast.error(getApiErrorMessage(err, t("deleteError")));
        } finally {
            setIsDeleting(false);
        }
    };

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-lg font-semibold text-fg">{t("title")}</h1>

                <div className="flex flex-wrap items-center gap-2">
                    <button
                        onClick={() => fetchEmployees()}
                        disabled={isLoading}
                        className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-card px-3 py-1.5 text-xs font-semibold text-fg transition hover:bg-fill disabled:opacity-50"
                    >
                        <RefreshCw className="h-3.5 w-3.5" /> {tCommon("refresh")}
                    </button>
                    {canManage && (
                        <button
                            onClick={() => setSyncConfirmOpen(true)}
                            disabled={isSyncing}
                            className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-card px-3 py-1.5 text-xs font-semibold text-fg transition hover:bg-fill disabled:opacity-50"
                        >
                            <DownloadCloud className="h-3.5 w-3.5" /> {t("syncButton")}
                        </button>
                    )}
                    {canManage && (
                        <button
                            onClick={openCreateForm}
                            className="cursor-pointer rounded-lg bg-[#e3000f] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#b40009]"
                        >
                            + {tCommon("add")}
                        </button>
                    )}
                </div>
            </div>

            <section className="overflow-hidden rounded-xl border border-line bg-card shadow-sm">
                <div className="border-b border-line bg-sunken p-4">
                    <div className="flex gap-2">
                        <input
                            value={keyword}
                            onChange={(event) => setKeyword(event.target.value)}
                            onKeyDown={(event) => event.key === "Enter" && handleSearch()}
                            placeholder={t("searchPlaceholder")}
                            className="h-9 w-64 rounded-lg border border-line bg-card px-3 text-sm text-fg outline-none transition focus:border-brand focus:ring-2 focus:ring-brand-ring"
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
                                <th className="px-4 py-3">{t("colEmployeeCode")}</th>
                                <th className="px-4 py-3">{t("colFullName")}</th>
                                <th className="hidden px-4 py-3 md:table-cell">{t("colOrgUnit")}</th>
                                <th className="hidden px-4 py-3 lg:table-cell">{t("colPosition")}</th>
                                <th className="px-4 py-3">{t("colIsActive")}</th>
                                <th className="px-4 py-3 text-right">{tCommon("actions")}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {isLoading && <TableSkeletonRows rows={5} columns={6} />}
                            {!isLoading && employees.length === 0 && (
                                <tr>
                                    <td colSpan={6}>
                                        <EmptyState icon={Users} title={t("noData")} />
                                    </td>
                                </tr>
                            )}
                            {!isLoading && employees.map((item) => (
                                <tr key={item.id} className="border-b border-line-soft bg-card transition-colors even:bg-fill-alt hover:bg-hover">
                                    <td className="whitespace-nowrap px-4 py-3 text-sm font-semibold text-fg">{item.employeeCode}</td>
                                    <td className="px-4 py-3 text-sm text-fg">
                                        <span className="whitespace-nowrap">{item.fullName}</span>
                                        {item.primaryOrgUnitNameVn && (
                                            <span className="block text-xs text-fg-muted md:hidden">{item.primaryOrgUnitNameVn}</span>
                                        )}
                                    </td>
                                    <td className="hidden px-4 py-3 text-sm text-fg md:table-cell">
                                        {item.primaryOrgUnitNameVn ? (
                                            <>
                                                {item.primaryOrgUnitNameVn}
                                                {item.primaryJobTitleNameVn && <span className="text-fg-muted"> · {item.primaryJobTitleNameVn}</span>}
                                            </>
                                        ) : (
                                            <span className="text-fg-subtle">{t("noAssignment")}</span>
                                        )}
                                    </td>
                                    <td className="hidden px-4 py-3 text-sm text-fg-muted lg:table-cell">{item.position || "—"}</td>
                                    <td className="px-4 py-3 text-sm">
                                        <Badge variant={item.isActive ? "success" : "neutral"} withDot>
                                            {item.isActive ? t("statusActive") : t("statusInactive")}
                                        </Badge>
                                    </td>
                                    <td className="px-4 py-3 text-right text-sm">
                                        <div className="inline-flex items-center gap-1.5">
                                            <button
                                                onClick={() => setOrgUnitsFor(item)}
                                                className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap font-semibold text-fg-muted transition hover:text-fg"
                                                title={t("orgUnitsTitle")}
                                                aria-label={t("orgUnitsTitle")}
                                            >
                                                <Building2 className="h-3.5 w-3.5" /> <span className="hidden sm:inline">{t("orgUnitsButton")}</span>
                                            </button>
                                            {canManage && (
                                                <>
                                                    <button
                                                        onClick={() => openEditForm(item)}
                                                        className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-line text-fg-muted transition hover:bg-fill hover:text-fg disabled:cursor-not-allowed disabled:opacity-40"
                                                        title={tCommon("edit")}
                                                        aria-label={tCommon("edit")}
                                                    >
                                                        <Pencil className="h-3.5 w-3.5" />
                                                    </button>
                                                    <button
                                                        onClick={() => setDeletingItem(item)}
                                                        className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-brand-line text-danger transition hover:bg-brand-tint disabled:cursor-not-allowed disabled:opacity-40"
                                                        title={tCommon("delete")}
                                                        aria-label={tCommon("delete")}
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                    </button>
                                                </>
                                            )}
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
                    summary={isLoading ? tCommon("loading") : tCommon("showingRecords", { shown: employees.length, total: totalCount })}
                    compactSummary={isLoading ? tCommon("loading") : tCommon("showingRecords", { shown: employees.length, total: totalCount })}
                />
            </section>

            <EmployeeForm
                isOpen={formOpen}
                mode={formMode}
                initial={editingItem}
                loading={isSaving}
                userOptions={userOptions}
                isLoadingUsers={isLoadingUsers}
                onClose={closeForm}
                onSubmit={handleSubmitForm}
            />

            {orgUnitsFor && <EmployeeOrgUnitsDialog employee={orgUnitsFor} onClose={() => setOrgUnitsFor(null)} />}

            <ConfirmDialog
                isOpen={syncConfirmOpen}
                title={t("syncConfirmTitle")}
                message={t("syncConfirmMessage")}
                approveLabel={t("syncButton")}
                deniedLabel={tCommon("cancel")}
                loading={isSyncing}
                onApprove={handleSync}
                onDenied={() => {
                    if (!isSyncing) setSyncConfirmOpen(false);
                }}
            />

            <ConfirmDialog
                isOpen={deletingItem !== null}
                title={t("deleteTitle")}
                message={t.rich("deleteMessage", {
                    name: deletingItem?.fullName ?? "",
                    b: (chunks) => <strong>{chunks}</strong>,
                })}
                approveLabel={tCommon("confirmDeleteApprove")}
                deniedLabel={tCommon("confirmDeleteDenied")}
                loading={isDeleting}
                onApprove={handleDelete}
                onDenied={() => {
                    if (!isDeleting) setDeletingItem(null);
                }}
            />
        </div>
    );
}
