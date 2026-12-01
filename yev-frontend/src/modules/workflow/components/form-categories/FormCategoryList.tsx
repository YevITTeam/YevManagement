"use client";

import { useState } from "react";
import { RefreshCw, Users, FolderKanban, Search, Pencil, Trash2 } from "lucide-react";
import { toast } from "react-toastify";
import { useTranslations } from "next-intl";

import { FormCategoryApi } from "@/modules/workflow/api/form-category.api";
import { OrgUnitApi } from "@/modules/workflow/api/org-unit.api";
import type { FormCategoryDto } from "@/modules/workflow/types/form-category.dto";
import type { OrgUnitTreeDto } from "@/modules/workflow/types/org-unit.dto";
import FormCategoryForm, { type FormCategoryFormValues } from "./FormCategoryForm";
import FormCategoryCoordinatorsDialog from "./FormCategoryCoordinatorsDialog";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import { EmptyState } from "@/components/common/EmptyState";
import { TableSkeletonRows } from "@/components/common/TableSkeletonRows";
import { Pagination } from "@/components/ui/Pagination";
import { getApiErrorMessage } from "@/lib/apiError";
import { useFetchEffect } from "@/modules/common/hooks/useFetchEffect";
import { hasPermission } from "@/modules/auth/lib/permissions";
import { useAuth } from "@/modules/auth/context/AuthContext";
import { usePersistedState } from "@/modules/common/hooks/usePersistedState";
import { TableScroll } from "@/components/ui/TableScroll";

const PAGE_SIZE = 10;

export default function FormCategoryList() {
    const t = useTranslations("Workflow.FormCategory");
    const tCommon = useTranslations("Common");
    const { user } = useAuth();
    const canManage = hasPermission(user, "Workflow.FormDesign.Manage");

    const [formCategories, setFormCategories] = useState<FormCategoryDto[]>([]);
    const [orgUnitTree, setOrgUnitTree] = useState<OrgUnitTreeDto[]>([]);

    const [keyword, setKeyword] = useState("");
    const [appliedKeyword, setAppliedKeyword] = useState("");

    const [pageIndex, setPageIndex] = useState(1);
    const [pageSize, setPageSize] = usePersistedState("page-size:workflow/components/form-categories/FormCategoryList", PAGE_SIZE);
    const [totalCount, setTotalCount] = useState(0);
    const [totalPages, setTotalPages] = useState(1);

    const [formOpen, setFormOpen] = useState(false);
    const [formMode, setFormMode] = useState<"create" | "edit">("create");
    const [editingItem, setEditingItem] = useState<FormCategoryDto | null>(null);
    const [isSaving, setIsSaving] = useState(false);

    const [deletingItem, setDeletingItem] = useState<FormCategoryDto | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);

    const [coordinatorsItem, setCoordinatorsItem] = useState<FormCategoryDto | null>(null);

    const { isLoading, error, refetch: fetchFormCategories } = useFetchEffect(
        () => FormCategoryApi.getFormCategoryPageNation({ pageIndex, pageSize, keyword: appliedKeyword || undefined }),
        [pageIndex, pageSize, appliedKeyword],
        (result) => {
            setFormCategories(result.data);
            setTotalCount(result.totalCount);
            setTotalPages(result.totalPages);
        },
        t("loadError"),
        (message) => toast.error(message)
    );

    useFetchEffect(
        () => OrgUnitApi.getOrgUnitTree(),
        [],
        (result) => setOrgUnitTree(result),
        t("loadOrgUnitTreeError"),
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

    const openEditForm = (item: FormCategoryDto) => {
        setFormMode("edit");
        setEditingItem(item);
        setFormOpen(true);
    };

    const closeForm = () => {
        if (isSaving) return;
        setFormOpen(false);
        setEditingItem(null);
    };

    const handleSubmitForm = async (values: FormCategoryFormValues) => {
        setIsSaving(true);
        try {
            if (formMode === "create") {
                await FormCategoryApi.createFormCategory(values);
                toast.success(t("createSuccess"));
            } else if (editingItem) {
                await FormCategoryApi.updateFormCategory(editingItem.id, values);
                toast.success(t("updateSuccess"));
            }
            setFormOpen(false);
            setEditingItem(null);
            await fetchFormCategories();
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
            await FormCategoryApi.deleteFormCategory(deletingItem.id);
            toast.success(t("deleteSuccess"));
            setDeletingItem(null);
            await fetchFormCategories();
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
                        onClick={() => fetchFormCategories()}
                        disabled={isLoading}
                        className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-card px-3 py-1.5 text-xs font-semibold text-fg transition hover:bg-fill disabled:opacity-50"
                    >
                        <RefreshCw className="h-3.5 w-3.5" /> {tCommon("refresh")}
                    </button>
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
                                <th className="px-4 py-3">{t("colCode")}</th>
                                <th className="px-4 py-3">{t("colNameVn")}</th>
                                <th className="hidden px-4 py-3 md:table-cell">{t("colOrgUnit")}</th>
                                <th className="px-4 py-3 text-right">{tCommon("actions")}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {isLoading && <TableSkeletonRows rows={5} columns={4} />}
                            {!isLoading && formCategories.length === 0 && (
                                <tr>
                                    <td colSpan={4}>
                                        <EmptyState icon={FolderKanban} title={t("noData")} />
                                    </td>
                                </tr>
                            )}
                            {!isLoading && formCategories.map((item) => (
                                <tr key={item.id} className="border-b border-line-soft bg-card transition-colors even:bg-fill-alt hover:bg-hover">
                                    <td className="whitespace-nowrap px-4 py-3 text-sm font-semibold text-fg">{item.code}</td>
                                    <td className="px-4 py-3 text-sm text-fg">{item.nameVn}</td>
                                    <td className="hidden px-4 py-3 text-sm text-fg-muted md:table-cell">{item.orgUnitNameVn || "—"}</td>
                                    <td className="px-4 py-3 text-right text-sm">
                                        <div className="inline-flex items-center gap-1.5">
                                            <button
                                                onClick={() => setCoordinatorsItem(item)}
                                                className="flex cursor-pointer items-center gap-1 whitespace-nowrap font-semibold text-fg-muted transition hover:text-fg"
                                                title={t("coordinatorsTitle")}
                                                aria-label={t("coordinatorsTitle")}
                                            >
                                                <Users className="h-3.5 w-3.5" /> <span className="hidden sm:inline">{t("coordinatorsButton")}</span>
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
                    summary={isLoading ? tCommon("loading") : tCommon("showingRecords", { shown: formCategories.length, total: totalCount })}
                    compactSummary={isLoading ? tCommon("loading") : tCommon("showingRecords", { shown: formCategories.length, total: totalCount })}
                />
            </section>

            <FormCategoryForm
                isOpen={formOpen}
                mode={formMode}
                initial={editingItem}
                orgUnitTree={orgUnitTree}
                loading={isSaving}
                onClose={closeForm}
                onSubmit={handleSubmitForm}
            />

            {coordinatorsItem && (
                <FormCategoryCoordinatorsDialog formCategory={coordinatorsItem} onClose={() => setCoordinatorsItem(null)} />
            )}

            <ConfirmDialog
                isOpen={deletingItem !== null}
                title={t("deleteTitle")}
                message={t.rich("deleteMessage", {
                    name: deletingItem?.nameVn ?? "",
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
