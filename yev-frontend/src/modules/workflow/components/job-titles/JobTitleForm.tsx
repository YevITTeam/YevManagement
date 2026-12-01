"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import type { JobTitleDto } from "@/modules/workflow/types/job-title.dto";
import { useDialogReset } from "@/modules/common/hooks/useDialogReset";

export interface JobTitleFormValues {
    code: string;
    nameVn: string;
    nameJp: string | null;
    rankOrder: number;
    isUniquePerOrgUnit: boolean;
}

interface JobTitleFormProps {
    isOpen: boolean;
    mode: "create" | "edit";
    initial?: JobTitleDto | null;
    loading?: boolean;
    onClose: () => void;
    onSubmit: (values: JobTitleFormValues) => void | Promise<void>;
}

const emptyValues: JobTitleFormValues = { code: "", nameVn: "", nameJp: "", rankOrder: 1, isUniquePerOrgUnit: true };

const fieldLabelClassName = "mb-1.5 block text-xs font-semibold uppercase tracking-[0.15em] text-fg-muted";
const fieldClassName =
    "h-10 w-full rounded-lg border border-line bg-card px-3 text-sm text-fg outline-none transition focus:border-brand focus:ring-2 focus:ring-brand-ring disabled:cursor-not-allowed disabled:bg-sunken";

export default function JobTitleForm({ isOpen, mode, initial, loading = false, onClose, onSubmit }: JobTitleFormProps) {
    const t = useTranslations("Workflow.JobTitle");
    const tCommon = useTranslations("Common");
    const [values, setValues] = useState<JobTitleFormValues>(emptyValues);

    useDialogReset(isOpen, initial, (current) => {
        setValues(
            current
                ? {
                      code: current.code,
                      nameVn: current.nameVn,
                      nameJp: current.nameJp ?? "",
                      rankOrder: current.rankOrder,
                      isUniquePerOrgUnit: current.isUniquePerOrgUnit,
                  }
                : emptyValues
        );
    });

    if (!isOpen) return null;

    const handleSubmit = (event: React.FormEvent) => {
        event.preventDefault();
        if (!values.code.trim() || !values.nameVn.trim()) return;
        onSubmit({ ...values, nameJp: values.nameJp?.trim() ? values.nameJp.trim() : null });
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center motion-safe:dialog-in">
            <div className="fixed inset-0 bg-black/40" onClick={() => !loading && onClose()} />

            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="job-title-form-title"
                className="z-60 mx-4 max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl border border-line bg-card p-6 shadow-xl"
            >
                <div className="mb-4 flex items-center justify-between border-b border-line pb-4">
                    <h3 id="job-title-form-title" className="text-lg font-semibold text-fg">
                        {mode === "create" ? t("createTitle") : t("editTitle")}
                    </h3>
                    <button
                        type="button"
                        onClick={() => !loading && onClose()}
                        className="cursor-pointer text-fg-muted transition hover:text-fg"
                        aria-label={tCommon("close")}
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                    <label className="block">
                        <span className={fieldLabelClassName}>{t("fieldCode")}</span>
                        <input
                            value={values.code}
                            onChange={(event) => setValues((current) => ({ ...current, code: event.target.value }))}
                            placeholder={t("fieldCodePlaceholder")}
                            disabled={loading}
                            autoFocus
                            required
                            className={`${fieldClassName} max-w-40`}
                        />
                    </label>

                    <label className="block">
                        <span className={fieldLabelClassName}>{t("fieldNameVn")}</span>
                        <input
                            value={values.nameVn}
                            onChange={(event) => setValues((current) => ({ ...current, nameVn: event.target.value }))}
                            placeholder={t("fieldNameVnPlaceholder")}
                            disabled={loading}
                            required
                            className={fieldClassName}
                        />
                    </label>

                    <label className="block">
                        <span className={fieldLabelClassName}>{t("fieldNameJp")}</span>
                        <input
                            value={values.nameJp ?? ""}
                            onChange={(event) => setValues((current) => ({ ...current, nameJp: event.target.value }))}
                            placeholder={t("fieldNameJpPlaceholder")}
                            disabled={loading}
                            className={fieldClassName}
                        />
                    </label>

                    <label className="block">
                        <span className={fieldLabelClassName}>{t("fieldRankOrder")}</span>
                        <input
                            type="number"
                            value={values.rankOrder}
                            onChange={(event) => setValues((current) => ({ ...current, rankOrder: Number(event.target.value) }))}
                            disabled={loading}
                            required
                            className={`${fieldClassName} max-w-24`}
                        />
                    </label>

                    <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-line bg-sunken p-3">
                        <input
                            type="checkbox"
                            checked={values.isUniquePerOrgUnit}
                            onChange={(event) => setValues((current) => ({ ...current, isUniquePerOrgUnit: event.target.checked }))}
                            disabled={loading}
                            className="mt-0.5 h-4 w-4"
                        />
                        <span>
                            <span className="block text-sm font-medium text-fg">{t("fieldIsUniquePerOrgUnit")}</span>
                        </span>
                    </label>

                    <div className="flex justify-end gap-3 pt-2">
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
                            {loading ? t("saving") : mode === "create" ? t("createSubmit") : t("updateSubmit")}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
