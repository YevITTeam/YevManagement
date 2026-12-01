"use client";

import { useMemo, useState } from "react";
import { X, Search } from "lucide-react";
import { toast } from "react-toastify";
import { useTranslations } from "next-intl";

import { FormCategoryApi } from "@/modules/workflow/api/form-category.api";
import { EmployeeApi } from "@/modules/workflow/api/employee.api";
import type { FormCategoryDto } from "@/modules/workflow/types/form-category.dto";
import { getApiErrorMessage } from "@/lib/apiError";
import { useFetchEffect } from "@/modules/common/hooks/useFetchEffect";

interface FormCategoryCoordinatorsDialogProps {
    formCategory: FormCategoryDto;
    onClose: () => void;
}

interface EmployeeOption {
    id: number;
    employeeCode: string;
    fullName: string;
}

// PUT replaces the whole coordinator list; Save resends every selected EmployeeId.
export default function FormCategoryCoordinatorsDialog({ formCategory, onClose }: FormCategoryCoordinatorsDialogProps) {
    const t = useTranslations("Workflow.FormCategory");
    const tCommon = useTranslations("Common");

    const [allEmployees, setAllEmployees] = useState<EmployeeOption[]>([]);
    const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
    const [keyword, setKeyword] = useState("");
    const [isSaving, setIsSaving] = useState(false);

    const { isLoading, error } = useFetchEffect(
        async () => {
            const [coordinators, employees] = await Promise.all([
                FormCategoryApi.getCoordinators(formCategory.id),
                // Employee API has no flat "all" endpoint; one large page is enough for this admin picker.
                EmployeeApi.getEmployeePageNation({ pageSize: 1000 }),
            ]);
            return { coordinators, employees: employees.data };
        },
        [formCategory.id],
        (result) => {
            setSelectedIds(new Set(result.coordinators.map((x) => x.employeeId)));
            setAllEmployees(
                result.employees
                    .filter((x) => x.isActive)
                    .map((x) => ({ id: x.id, employeeCode: x.employeeCode, fullName: x.fullName }))
            );
        },
        t("coordinatorsLoadError"),
        (message) => toast.error(message)
    );

    const filteredEmployees = useMemo(() => {
        const q = keyword.trim().toLowerCase();
        if (!q) return allEmployees;
        return allEmployees.filter((x) => `${x.employeeCode} ${x.fullName}`.toLowerCase().includes(q));
    }, [allEmployees, keyword]);

    const toggle = (id: number) => {
        setSelectedIds((current) => {
            const next = new Set(current);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    const handleSave = async () => {
        setIsSaving(true);
        try {
            await FormCategoryApi.replaceCoordinators(formCategory.id, Array.from(selectedIds));
            toast.success(t("coordinatorsSaveSuccess"));
            onClose();
        } catch (err) {
            console.error(err);
            toast.error(getApiErrorMessage(err, t("coordinatorsSaveError")));
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center motion-safe:dialog-in">
            <div className="fixed inset-0 bg-black/40" onClick={() => !isSaving && onClose()} />

            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="form-category-coordinators-title"
                className="z-60 mx-4 flex max-h-[85vh] w-full max-w-lg flex-col rounded-xl border border-line bg-card p-6 shadow-xl"
            >
                <div className="mb-4 flex items-center justify-between border-b border-line pb-4">
                    <div>
                        <h3 id="form-category-coordinators-title" className="text-lg font-semibold text-fg">
                            {t("coordinatorsTitle")}
                        </h3>
                        <p className="mt-1 text-sm text-fg-muted">{formCategory.nameVn}</p>
                    </div>
                    <button
                        type="button"
                        onClick={() => !isSaving && onClose()}
                        className="cursor-pointer text-fg-muted transition hover:text-fg"
                        aria-label={tCommon("close")}
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>

                {isLoading ? (
                    <div className="py-10 text-center text-sm text-fg-muted">{tCommon("loading")}</div>
                ) : error ? (
                    <div className="rounded-lg border border-brand-line bg-brand-tint px-4 py-3 text-sm text-danger">{error}</div>
                ) : (
                    <>
                        <div className="relative mb-3">
                            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle" />
                            <input
                                value={keyword}
                                onChange={(event) => setKeyword(event.target.value)}
                                placeholder={t("coordinatorsSearchPlaceholder")}
                                className="h-10 w-full rounded-lg border border-line bg-card pl-9 pr-3 text-sm text-fg outline-none transition focus:border-brand focus:ring-2 focus:ring-brand-ring"
                            />
                        </div>

                        <div className="min-h-0 flex-1 overflow-y-auto rounded-lg border border-line">
                            {filteredEmployees.length === 0 ? (
                                <div className="px-4 py-6 text-center text-sm text-fg-muted">{t("coordinatorsNoData")}</div>
                            ) : (
                                filteredEmployees.map((employee) => (
                                    <label
                                        key={employee.id}
                                        className="flex cursor-pointer items-center gap-3 border-b border-line-soft px-4 py-2.5 text-sm last:border-b-0 hover:bg-sunken"
                                    >
                                        <input
                                            type="checkbox"
                                            checked={selectedIds.has(employee.id)}
                                            onChange={() => toggle(employee.id)}
                                            disabled={isSaving}
                                            className="h-4 w-4 rounded border-line text-brand focus:ring-[#e3000f]"
                                        />
                                        <span className="text-fg">{employee.fullName}</span>
                                        <span className="text-xs text-fg-subtle">({employee.employeeCode})</span>
                                    </label>
                                ))
                            )}
                        </div>

                        <div className="mt-4 flex items-center gap-3 border-t border-line pt-4">
                            <p className="mr-auto text-xs text-fg-muted">{t("coordinatorsSelectedCount", { count: selectedIds.size })}</p>
                            <button
                                type="button"
                                onClick={onClose}
                                disabled={isSaving}
                                className="cursor-pointer rounded-lg border border-line bg-card px-4 py-2 text-sm font-semibold text-fg transition hover:bg-fill disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                {tCommon("cancel")}
                            </button>
                            <button
                                type="button"
                                onClick={handleSave}
                                disabled={isSaving}
                                className="cursor-pointer rounded-lg bg-[#e3000f] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#b40009] disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                {isSaving ? tCommon("processing") : tCommon("save")}
                            </button>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}
