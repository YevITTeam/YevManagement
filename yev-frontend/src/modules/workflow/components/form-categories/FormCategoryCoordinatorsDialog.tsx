"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { toast } from "react-toastify";
import { useTranslations } from "next-intl";

import { FormCategoryApi } from "@/modules/workflow/api/form-category.api";
import type { FormCategoryDto } from "@/modules/workflow/types/form-category.dto";
import EmployeeLookupSelect from "@/modules/workflow/components/employees/EmployeeLookupSelect";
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

    const [selected, setSelected] = useState<EmployeeOption[]>([]);
    const [isSaving, setIsSaving] = useState(false);

    const { isLoading, error } = useFetchEffect(
        () => FormCategoryApi.getCoordinators(formCategory.id),
        [formCategory.id],
        (coordinators) => setSelected(coordinators.map((x) => ({ id: x.employeeId, employeeCode: x.employeeCode, fullName: x.employeeFullName }))),
        t("coordinatorsLoadError"),
        (message) => toast.error(message)
    );

    const handleSave = async () => {
        setIsSaving(true);
        try {
            await FormCategoryApi.replaceCoordinators(formCategory.id, selected.map((x) => x.id));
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
                        <div className="mb-3">
                            <EmployeeLookupSelect
                                value=""
                                onChange={(_, employee) => employee && setSelected((current) => [...current, employee])}
                                excludeIds={selected.map((x) => x.id)}
                                placeholder={t("coordinatorsSearchPlaceholder")}
                                disabled={isSaving}
                            />
                        </div>

                        {selected.length > 0 && (
                            <div className="min-h-0 flex-1 overflow-y-auto rounded-lg border border-line">
                                {selected.map((employee) => (
                                    <div key={employee.id} className="flex items-center gap-3 border-b border-line-soft px-4 py-2.5 text-sm last:border-b-0">
                                        <span className="text-fg">{employee.fullName}</span>
                                        <span className="text-xs text-fg-subtle">({employee.employeeCode})</span>
                                        <button
                                            type="button"
                                            onClick={() => setSelected((current) => current.filter((x) => x.id !== employee.id))}
                                            disabled={isSaving}
                                            className="ml-auto cursor-pointer p-1 text-fg-muted transition hover:text-danger disabled:cursor-not-allowed disabled:opacity-50"
                                            aria-label={tCommon("removeItem", { label: employee.fullName })}
                                            title={tCommon("removeItem", { label: employee.fullName })}
                                        >
                                            <X className="h-4 w-4" />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}

                        <div className="mt-4 flex items-center gap-3 border-t border-line pt-4">
                            <p className="mr-auto text-xs text-fg-muted">{t("coordinatorsSelectedCount", { count: selected.length })}</p>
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
