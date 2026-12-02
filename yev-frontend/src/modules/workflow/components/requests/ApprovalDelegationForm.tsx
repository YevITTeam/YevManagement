"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ApprovalDelegationDto } from "@/modules/workflow/types/approval-delegation.dto";
import type { AvailableFormDto } from "@/modules/workflow/types/workflow-request.dto";
import { useDialogReset } from "@/modules/common/hooks/useDialogReset";
import { StyledSelect } from "@/components/ui/StyledSelect";
import EmployeeLookupSelect from "@/modules/workflow/components/employees/EmployeeLookupSelect";

export interface ApprovalDelegationFormValues {
    delegateEmployeeId: number | "";
    formDefinitionId: number | "";
    fromDate: string;
    toDate: string;
    reason: string;
}

interface ApprovalDelegationFormProps {
    isOpen: boolean;
    mode: "create" | "edit";
    initial?: ApprovalDelegationDto | null;
    excludeEmployeeIds?: number[];
    forms: AvailableFormDto[];
    loading?: boolean;
    onClose: () => void;
    onSubmit: (values: ApprovalDelegationFormValues) => void | Promise<void>;
}

const emptyValues: ApprovalDelegationFormValues = { delegateEmployeeId: "", formDefinitionId: "", fromDate: "", toDate: "", reason: "" };

function toDateInputValue(iso: string): string {
    return iso.slice(0, 10);
}

const fieldLabelClassName = "mb-1 block text-[11px] font-semibold uppercase text-fg-subtle";
const fieldClassName = "h-10 w-full rounded-lg border border-line bg-card px-3 text-sm text-fg outline-none transition focus:border-brand focus:ring-2 focus:ring-brand-ring";

export default function ApprovalDelegationForm({ isOpen, mode, initial, excludeEmployeeIds, forms, loading = false, onClose, onSubmit }: ApprovalDelegationFormProps) {
    const t = useTranslations("Workflow.WorkflowRequest");
    const tCommon = useTranslations("Common");
    const [values, setValues] = useState<ApprovalDelegationFormValues>(emptyValues);

    useDialogReset(isOpen, initial, (current) => {
        setValues(
            current
                ? {
                      delegateEmployeeId: current.delegateEmployeeId,
                      formDefinitionId: current.formDefinitionId ?? "",
                      fromDate: toDateInputValue(current.fromDate),
                      toDate: toDateInputValue(current.toDate),
                      reason: current.reason ?? "",
                  }
                : emptyValues
        );
    });

    if (!isOpen) return null;

    const handleSubmit = (event: React.FormEvent) => {
        event.preventDefault();
        if (values.delegateEmployeeId === "" || !values.fromDate || !values.toDate) return;
        onSubmit(values);
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 motion-safe:dialog-in">
            <div className="fixed inset-0 bg-black/40" onClick={() => !loading && onClose()} />

            <div role="dialog" aria-modal="true" className="z-60 flex max-h-full w-full max-w-md flex-col rounded-xl border border-line bg-card shadow-xl">
                <div className="flex items-center justify-between border-b border-line px-5 py-4 sm:px-6">
                    <h3 className="text-lg font-semibold text-fg">{mode === "create" ? t("addDelegation") : t("editDelegation")}</h3>
                    <button type="button" onClick={onClose} disabled={loading} className="flex size-8 cursor-pointer items-center justify-center rounded-lg text-fg-muted transition hover:bg-fill hover:text-fg" aria-label={tCommon("close")}>
                        <X className="h-5 w-5" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
                    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-5 sm:px-6">
                        <label className="block">
                            <span className={fieldLabelClassName}>{t("delegateEmployeeLabel")}</span>
                            <EmployeeLookupSelect
                                value={values.delegateEmployeeId}
                                onChange={(v) => setValues((c) => ({ ...c, delegateEmployeeId: v }))}
                                requireAccount
                                excludeIds={excludeEmployeeIds}
                                placeholder={t("selectPlaceholder")}
                            />
                        </label>

                        <label className="block">
                            <span className={fieldLabelClassName}>{t("delegationFormLabel")}</span>
                            <StyledSelect<number | "">
                                value={values.formDefinitionId}
                                onChange={(formDefinitionId) => setValues((c) => ({ ...c, formDefinitionId }))}
                                options={[{ value: "", label: t("allFormTypes") }, ...forms.map((f) => ({ value: f.id, label: f.nameVn }))]}
                            />
                        </label>

                        <div className="flex flex-wrap gap-x-3 gap-y-4">
                            <label className="block w-40">
                                <span className={fieldLabelClassName}>{t("fromDateLabel")}</span>
                                <input
                                    type="date"
                                    required
                                    value={values.fromDate}
                                    onChange={(e) => setValues((c) => ({ ...c, fromDate: e.target.value }))}
                                    className={fieldClassName}
                                />
                            </label>
                            <label className="block w-40">
                                <span className={fieldLabelClassName}>{t("toDateLabel")}</span>
                                <input
                                    type="date"
                                    required
                                    value={values.toDate}
                                    onChange={(e) => setValues((c) => ({ ...c, toDate: e.target.value }))}
                                    className={fieldClassName}
                                />
                            </label>
                        </div>

                        <label className="block">
                            <span className={fieldLabelClassName}>{t("reasonLabel")}</span>
                            <input value={values.reason} onChange={(e) => setValues((c) => ({ ...c, reason: e.target.value }))} className={fieldClassName} />
                        </label>
                    </div>

                    <div className="flex justify-end gap-3 border-t border-line px-5 py-3 sm:px-6">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={loading}
                            className="cursor-pointer rounded-lg border border-line bg-card px-4 py-2 text-sm font-semibold text-fg transition hover:bg-fill disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {tCommon("cancel")}
                        </button>
                        <button
                            type="submit"
                            disabled={loading}
                            className="cursor-pointer rounded-lg bg-[#e3000f] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#b40009] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {loading ? tCommon("processing") : tCommon("save")}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
