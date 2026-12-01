"use client";

import { useState } from "react";
import { RefreshCw, Layers, Pencil, Trash2 } from "lucide-react";
import { toast } from "react-toastify";
import { useTranslations } from "next-intl";

import { OrgLevelApi } from "@/modules/workflow/api/org-level.api";
import type { OrgLevelDto } from "@/modules/workflow/types/org-level.dto";
import OrgLevelForm, { type OrgLevelFormValues } from "./OrgLevelForm";
import OrgLevelJobTitleSuggestionsDialog from "./OrgLevelJobTitleSuggestionsDialog";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import { EmptyState } from "@/components/common/EmptyState";
import { TableSkeletonRows } from "@/components/common/TableSkeletonRows";
import { getApiErrorMessage } from "@/lib/apiError";
import { useFetchEffect } from "@/modules/common/hooks/useFetchEffect";
import { hasPermission } from "@/modules/auth/lib/permissions";
import { useAuth } from "@/modules/auth/context/AuthContext";

export default function OrgLevelList({ embedded = false }: { embedded?: boolean }) {
    const t = useTranslations("Workflow.OrgLevel");
    const tCommon = useTranslations("Common");
    const { user } = useAuth();
    const canManage = hasPermission(user, "Workflow.Organization.Manage");

    const [orgLevels, setOrgLevels] = useState<OrgLevelDto[]>([]);

    const [formOpen, setFormOpen] = useState(false);
    const [formMode, setFormMode] = useState<"create" | "edit">("create");
    const [editingItem, setEditingItem] = useState<OrgLevelDto | null>(null);
    const [isSaving, setIsSaving] = useState(false);

    const [deletingItem, setDeletingItem] = useState<OrgLevelDto | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);

    const [suggestionsFor, setSuggestionsFor] = useState<OrgLevelDto | null>(null);

    const { isLoading, error, refetch: fetchOrgLevels } = useFetchEffect(
        () => OrgLevelApi.getAllOrgLevels(),
        [],
        (result) => setOrgLevels(result),
        t("loadError"),
        (message) => toast.error(message)
    );

    const openCreateForm = () => {
        setFormMode("create");
        setEditingItem(null);
        setFormOpen(true);
    };

    const openEditForm = (item: OrgLevelDto) => {
        setFormMode("edit");
        setEditingItem(item);
        setFormOpen(true);
    };

    const closeForm = () => {
        if (isSaving) return;
        setFormOpen(false);
        setEditingItem(null);
    };

    const handleSubmitForm = async (values: OrgLevelFormValues) => {
        setIsSaving(true);
        try {
            if (formMode === "create") {
                await OrgLevelApi.createOrgLevel(values);
                toast.success(t("createSuccess"));
            } else if (editingItem) {
                await OrgLevelApi.updateOrgLevel(editingItem.id, values);
                toast.success(t("updateSuccess"));
            }
            setFormOpen(false);
            setEditingItem(null);
            await fetchOrgLevels();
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
            await OrgLevelApi.deleteOrgLevel(deletingItem.id);
            toast.success(t("deleteSuccess"));
            setDeletingItem(null);
            await fetchOrgLevels();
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
                {!embedded && <h1 className="text-lg font-semibold text-fg">{t("title")}</h1>}

                <div className="ml-auto flex flex-wrap items-center gap-2">
                    <button
                        onClick={() => fetchOrgLevels()}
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
                {error && (
                    <div className="border-b border-brand-line bg-brand-tint px-4 py-3 text-sm text-danger">{error}</div>
                )}

                <div className="overflow-x-auto">
                    <table className="min-w-full border-collapse text-left">
                        <thead>
                            <tr className="border-b border-line bg-sunken text-xs font-semibold uppercase tracking-[0.2em] text-fg-muted">
                                <th className="whitespace-nowrap px-4 py-3" title={t("levelNumberHint")}>{t("colLevelNumber")}</th>
                                <th className="px-4 py-3">{t("colNameVn")}</th>
                                <th className="hidden px-4 py-3 md:table-cell">{t("colNameJp")}</th>
                                {canManage && <th className="px-4 py-3 text-right">{tCommon("actions")}</th>}
                            </tr>
                        </thead>
                        <tbody>
                            {isLoading && <TableSkeletonRows rows={5} columns={canManage ? 4 : 3} />}
                            {!isLoading && orgLevels.length === 0 && (
                                <tr>
                                    <td colSpan={canManage ? 4 : 3}>
                                        <EmptyState icon={Layers} title={t("noData")} />
                                    </td>
                                </tr>
                            )}
                            {!isLoading && orgLevels.map((item) => (
                                <tr key={item.id} className="border-b border-line-soft bg-card transition-colors even:bg-fill-alt hover:bg-hover">
                                    <td className="px-4 py-3 text-sm font-semibold text-fg">{item.levelNumber}</td>
                                    <td className="px-4 py-3 text-sm text-fg">{item.nameVn}</td>
                                    <td className="hidden px-4 py-3 text-sm text-fg-muted md:table-cell">{item.nameJp || "—"}</td>
                                    {canManage && (
                                        <td className="px-4 py-3 text-right text-sm">
                                            <div className="inline-flex items-center gap-1.5">
                                                <button
                                                    onClick={() => setSuggestionsFor(item)}
                                                    className="cursor-pointer whitespace-nowrap font-semibold text-fg-muted transition hover:text-fg"
                                                >
                                                    {t("jobTitleSuggestionsButton")}
                                                </button>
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
                                            </div>
                                        </td>
                                    )}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </section>

            <OrgLevelForm
                isOpen={formOpen}
                mode={formMode}
                initial={editingItem}
                loading={isSaving}
                onClose={closeForm}
                onSubmit={handleSubmitForm}
            />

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

            {suggestionsFor && (
                <OrgLevelJobTitleSuggestionsDialog orgLevel={suggestionsFor} onClose={() => setSuggestionsFor(null)} />
            )}
        </div>
    );
}
