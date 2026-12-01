"use client";

import { useState } from "react";
import { Loader2, X } from "lucide-react";
import { useTranslations } from "next-intl";
import type { WorkshopDto } from "@/modules/attendance/types/workshop.dto";
import { useDialogReset } from "@/modules/common/hooks/useDialogReset";
import { RequiredMark } from "@/components/ui/RequiredMark";

export interface WorkshopFormValues {
    workshopCode: string;
    workshopNameVn: string;
    workshopNameJp: string | null;
}

interface WorkshopFormProps {
    isOpen: boolean;
    mode: "create" | "edit";
    initial?: WorkshopDto | null;
    loading?: boolean;
    onClose: () => void;
    onSubmit: (values: WorkshopFormValues) => void | Promise<void>;
}

const emptyValues: WorkshopFormValues = { workshopCode: "", workshopNameVn: "", workshopNameJp: null };

const fieldLabelClassName = "mb-1.5 block text-xs font-semibold uppercase tracking-[0.15em] text-fg-muted";
const fieldClassName =
    "h-10 w-full rounded-lg border border-line bg-card px-3 text-sm text-fg outline-none transition focus:border-brand focus:ring-2 focus:ring-brand-ring disabled:cursor-not-allowed disabled:bg-sunken";

export default function WorkshopForm({ isOpen, mode, initial, loading = false, onClose, onSubmit }: WorkshopFormProps) {
    const t = useTranslations("Attendance.Workshop");
    const tCommon = useTranslations("Common");
    const [values, setValues] = useState<WorkshopFormValues>(emptyValues);

    useDialogReset(isOpen, initial, (current) => {
        setValues(
            current
                ? {
                      workshopCode: current.workshopCode,
                      workshopNameVn: current.workshopNameVn,
                      workshopNameJp: current.workshopNameJp,
                  }
                : emptyValues
        );
    });

    if (!isOpen) return null;

    const handleChange = (field: keyof WorkshopFormValues, value: string) => {
        setValues((current) => ({ ...current, [field]: value }));
    };

    const handleSubmit = (event: React.FormEvent) => {
        event.preventDefault();
        if (!values.workshopCode.trim() || !values.workshopNameVn.trim()) return;
        onSubmit({
            ...values,
            workshopNameJp: values.workshopNameJp?.trim() ? values.workshopNameJp.trim() : null,
        });
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center motion-safe:dialog-in">
            <div className="fixed inset-0 bg-black/40" onClick={() => !loading && onClose()} />

            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="workshop-form-title"
                className="z-60 mx-4 w-full max-w-2xl rounded-xl border border-line bg-card p-6 shadow-xl"
            >
                <div className="mb-4 flex items-center justify-between border-b border-line pb-4">
                    <h3 id="workshop-form-title" className="text-lg font-semibold text-fg">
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
                    <div className="flex flex-wrap items-end gap-x-4 gap-y-2.5">
                        <label className="block w-32">
                            <span className={fieldLabelClassName}>{t("fieldCode")}<RequiredMark /></span>
                            <input
                                value={values.workshopCode}
                                onChange={(event) => handleChange("workshopCode", event.target.value)}
                                disabled={loading}
                                autoFocus
                                required
                                className={fieldClassName}
                            />
                        </label>

                        <label className="block min-w-48 flex-1">
                            <span className={fieldLabelClassName}>{t("fieldNameVn")}<RequiredMark /></span>
                            <input
                                value={values.workshopNameVn}
                                onChange={(event) => handleChange("workshopNameVn", event.target.value)}
                                disabled={loading}
                                required
                                className={fieldClassName}
                            />
                        </label>

                        <label className="block min-w-48 flex-1">
                            <span className={fieldLabelClassName}>{t("fieldNameJp")}</span>
                            <input
                                value={values.workshopNameJp ?? ""}
                                onChange={(event) => handleChange("workshopNameJp", event.target.value)}
                                disabled={loading}
                                className={fieldClassName}
                            />
                        </label>
                    </div>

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
                            className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#e3000f] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#b40009] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                            {tCommon("save")}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
