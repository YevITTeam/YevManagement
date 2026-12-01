"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { toast } from "react-toastify";
import { useTranslations } from "next-intl";

import { EmployeeApi } from "@/modules/attendance/api/employee.api";
import type { EmployeeDto } from "@/modules/attendance/types/employee.dto";
import { getApiErrorMessage } from "@/lib/apiError";
import { useAttendanceSetting } from "@/modules/attendance/hooks/useAttendanceSetting";
import { useDialogReset } from "@/modules/common/hooks/useDialogReset";

interface EmployeeOtLimitDialogProps {
    employee: EmployeeDto | null;
    onClose: () => void;
    onSaved: () => void;
}

const fieldLabelClassName = "mb-1.5 block text-xs font-medium text-fg-muted";
const fieldClassName =
    "h-9 w-24 rounded-lg border border-line bg-card px-3 text-sm text-fg outline-none transition focus:border-brand focus:ring-2 focus:ring-brand-ring disabled:cursor-not-allowed disabled:bg-sunken";

// Uses the narrow Attendance.Employee.UpdateOtLimit permission for coordinators who can't open EmployeeForm.
export default function EmployeeOtLimitDialog({ employee, onClose, onSaved }: EmployeeOtLimitDialogProps) {
    const t = useTranslations("Attendance.Employee");
    const tCommon = useTranslations("Common");
    const { setting } = useAttendanceSetting();
    const [monthly, setMonthly] = useState<number | null>(null);
    const [yearly, setYearly] = useState<number | null>(null);
    const [isSaving, setIsSaving] = useState(false);

    useDialogReset(employee !== null, employee, (current) => {
        setMonthly(current?.customMonthlyOtHourLimit ?? null);
        setYearly(current?.customYearlyOtHourLimit ?? null);
    });

    if (!employee) return null;

    const handleClose = () => {
        if (isSaving) return;
        onClose();
    };

    const handleSubmit = async (event: React.FormEvent) => {
        event.preventDefault();
        setIsSaving(true);
        try {
            await EmployeeApi.updateOtLimit(employee.id, { customMonthlyOtHourLimit: monthly, customYearlyOtHourLimit: yearly });
            toast.success(t("otLimitSaveSuccess"));
            onSaved();
        } catch (err) {
            console.error(err);
            toast.error(getApiErrorMessage(err, t("otLimitSaveError")));
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center motion-safe:dialog-in">
            <div className="fixed inset-0 bg-black/40" onClick={handleClose} />
            <div role="dialog" aria-modal="true" className="z-60 mx-4 w-full max-w-md rounded-xl border border-line bg-card p-6 shadow-xl">
                <div className="mb-4 flex items-center justify-between border-b border-line pb-4">
                    <div>
                        <h3 className="text-lg font-semibold text-fg">{t("otLimitDialogTitle")}</h3>
                        <p className="text-sm text-fg-muted">
                            {employee.lastName} {employee.firstName} ({employee.code})
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={handleClose}
                        className="cursor-pointer text-fg-muted transition hover:text-fg"
                        aria-label={tCommon("close")}
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="flex flex-wrap items-end gap-x-4 gap-y-2.5">
                        <label className="block">
                            <span className={fieldLabelClassName}>{t("otLimitMonthly")}</span>
                            <span className="flex items-center gap-1.5">
                                <input
                                    type="number"
                                    step="1"
                                    min={1}
                                    value={monthly ?? ""}
                                    onChange={(event) => setMonthly(event.target.value === "" ? null : Number(event.target.value))}
                                    placeholder={String(setting.monthlyOtHourLimit)}
                                    title={t("fieldCustomOtHourLimitHint")}
                                    disabled={isSaving}
                                    className={fieldClassName}
                                />
                                <span className="text-xs text-fg-subtle">{t("unitHour")}</span>
                            </span>
                        </label>
                        <label className="block">
                            <span className={fieldLabelClassName}>{t("otLimitYearly")}</span>
                            <span className="flex items-center gap-1.5">
                                <input
                                    type="number"
                                    step="1"
                                    min={1}
                                    value={yearly ?? ""}
                                    onChange={(event) => setYearly(event.target.value === "" ? null : Number(event.target.value))}
                                    placeholder={String(setting.yearlyOtHourLimit)}
                                    title={t("fieldCustomOtHourLimitHint")}
                                    disabled={isSaving}
                                    className={fieldClassName}
                                />
                                <span className="text-xs text-fg-subtle">{t("unitHour")}</span>
                            </span>
                        </label>
                    </div>

                    <div className="flex justify-end gap-3 pt-2">
                        <button
                            type="button"
                            onClick={handleClose}
                            disabled={isSaving}
                            className="cursor-pointer rounded-lg border border-line bg-card px-4 py-2 text-sm font-semibold text-fg transition hover:bg-fill disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {tCommon("cancel")}
                        </button>
                        <button
                            type="submit"
                            disabled={isSaving}
                            className="cursor-pointer rounded-lg bg-[#e3000f] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#b40009] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {isSaving ? t("saving") : tCommon("save")}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
