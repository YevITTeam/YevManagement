"use client";

import { useState } from "react";
import { Loader2, X } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReasonDto } from "@/modules/attendance/types/reason.dto";
import { useDialogReset } from "@/modules/common/hooks/useDialogReset";
import { RequiredMark } from "@/components/ui/RequiredMark";

export interface ReasonFormValues {
    reasonNameVn: string;
    reasonNameJp: string | null;
}

interface ReasonFormProps {
    isOpen: boolean;
    mode: "create" | "edit";
    initial?: ReasonDto | null;
    loading?: boolean;
    onClose: () => void;
    onSubmit: (values: ReasonFormValues) => void | Promise<void>;
}

const emptyValues: ReasonFormValues = { reasonNameVn: "", reasonNameJp: null };

const fieldLabelClassName = "mb-1.5 block text-xs font-semibold uppercase tracking-[0.15em] text-fg-muted";
const fieldClassName =
    "h-10 w-full rounded-lg border border-line bg-card px-3 text-sm text-fg outline-none transition focus:border-brand focus:ring-2 focus:ring-brand-ring disabled:cursor-not-allowed disabled:bg-sunken";

export default function ReasonForm({ isOpen, mode, initial, loading = false, onClose, onSubmit }: ReasonFormProps) {
    const t = useTranslations("Attendance.Reason");
    const tCommon = useTranslations("Common");
    const [values, setValues] = useState<ReasonFormValues>(emptyValues);

    useDialogReset(isOpen, initial, (current) => {
        setValues(current ? { reasonNameVn: current.reasonNameVn, reasonNameJp: current.reasonNameJp } : emptyValues);
    });

    if (!isOpen) return null;

    const handleChange = (field: keyof ReasonFormValues, value: string) => {
        setValues((current) => ({ ...current, [field]: value }));
    };

    const handleSubmit = (event: React.FormEvent) => {
        event.preventDefault();
        if (!values.reasonNameVn.trim()) return;
        onSubmit({ ...values, reasonNameJp: values.reasonNameJp?.trim() ? values.reasonNameJp.trim() : null });
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center motion-safe:dialog-in">
            <div className="fixed inset-0 bg-black/40" onClick={() => !loading && onClose()} />

            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="reason-form-title"
                className="z-60 mx-4 w-full max-w-lg rounded-xl border border-line bg-card p-6 shadow-xl"
            >
                <div className="mb-4 flex items-center justify-between border-b border-line pb-4">
                    <h3 id="reason-form-title" className="text-lg font-semibold text-fg">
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
                    <div className="grid gap-4 sm:grid-cols-2">
                        <label className="block">
                            <span className={fieldLabelClassName}>{t("fieldNameVn")}<RequiredMark /></span>
                            <input
                                value={values.reasonNameVn}
                                onChange={(event) => handleChange("reasonNameVn", event.target.value)}
                                disabled={loading}
                                autoFocus
                                required
                                className={fieldClassName}
                            />
                        </label>

                        <label className="block">
                            <span className={fieldLabelClassName}>{t("fieldNameJp")}</span>
                            <input
                                value={values.reasonNameJp ?? ""}
                                onChange={(event) => handleChange("reasonNameJp", event.target.value)}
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
