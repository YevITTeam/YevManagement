"use client";

import { forwardRef, useEffect, useImperativeHandle, useState } from "react";
import { CalendarDays, Download, Mail, Save, Send, Undo2, Upload } from "lucide-react";
import { toast } from "react-toastify";
import { useTranslations } from "next-intl";

import { AttendanceSettingApi } from "@/modules/attendance/api/attendance-setting.api";
import { OtFormBatchApi } from "@/modules/attendance/api/ot-form-batch.api";
import { GeneralAffairsReportApi } from "@/modules/attendance/api/general-affairs-report.api";
import { WorkCalendarApi } from "@/modules/attendance/api/work-calendar.api";
import type { WorkCalendarDayDto } from "@/modules/attendance/types/work-calendar.dto";
import WorkCalendarDialog from "./WorkCalendarDialog";
import type { AttendanceSettingDto } from "@/modules/attendance/types/attendance-setting.dto";
import { invalidateAttendanceSettingCache } from "@/modules/attendance/hooks/useAttendanceSetting";
import { getApiErrorMessage } from "@/lib/apiError";
import type { ListHandle, ListToolbarProps } from "../list-toolbar";
import { useFetchEffect } from "@/modules/common/hooks/useFetchEffect";
import TimePicker24h from "@/components/ui/TimePicker24h";
import { StyledSelect } from "@/components/ui/StyledSelect";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import { IconButton } from "@/components/ui/ListToolbar";
import { Skeleton } from "@/components/ui/Skeleton";

// BE sends TimeOnly as "HH:mm:ss"; TimePicker24h reads and writes "HH:mm". Trimmed and re-appended at
// the UI boundary so the DTO keeps its shape.
function toTimeInputValue(value: string): string {
    return value.slice(0, 5);
}
function fromTimeInputValue(value: string): string {
    return value.length === 5 ? `${value}:00` : value;
}

const fieldLabelClassName = "whitespace-nowrap text-sm text-[#5e3f3a]";
const buttonBaseClassName =
    "inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-md border px-3 text-xs! font-semibold! transition disabled:cursor-not-allowed disabled:opacity-50";
const secondaryButtonClassName = `${buttonBaseClassName} border-[#e0e3e5] bg-white text-[#191c1e] hover:bg-[#f8fafc]`;
type NumberKey = "noMealTicketMaxHours" | "mainMealTicketMinHours" | "mealBreakDeductionHours" | "dailyOtHourLimit" | "monthlyOtHourLimit" | "yearlyOtHourLimit" | "dailyOtHourLimitHoliday" | "resubmitWindowDays" | "backdateDays";
type TimeKey = "earlyMealWindowStartTime" | "earlyMealWindowEndTime" | "batchAutoSendTime" | "generalAffairsSendTime";
// Width is per-field, matched to the data it holds (DESIGN_SYSTEM.md §4.3) — never w-full in an
// even-split grid, which stretches a 1-digit value across the whole column.
const fieldClassName =
    "h-9 rounded-md border border-[#e0e3e5] bg-white px-2.5 text-sm text-[#191c1e] outline-none transition focus:border-[#e3000f] focus:ring-2 focus:ring-[#ffe0e3] disabled:cursor-not-allowed disabled:bg-[#f8fafc]";
const unitSuffixClassName = "text-xs text-[#8a8f94]";

// No permission check: the whole settings tab is already Admin-only. Implements ListHandle only so
// CategoryManagement can drive the shared refresh button; openCreate() is a no-op.
const AttendanceSettingPanel = forwardRef<ListHandle, ListToolbarProps>(function AttendanceSettingPanel(
    { onLoadingChange },
    ref
) {
    const t = useTranslations("Attendance.AttendanceSetting");
    const [values, setValues] = useState<AttendanceSettingDto | null>(null);
    const [saved, setSaved] = useState<AttendanceSettingDto | null>(null);
    const [isSaving, setIsSaving] = useState(false);
    const [isRunningNow, setIsRunningNow] = useState(false);
    const [isSendingGeneralAffairs, setIsSendingGeneralAffairs] = useState(false);
    const [gaWorkshopId, setGaWorkshopId] = useState(0);
    const [testEmail, setTestEmail] = useState("");
    const [isSendingTestEmail, setIsSendingTestEmail] = useState(false);

    const { isLoading, refetch: fetchSetting } = useFetchEffect(
        () => AttendanceSettingApi.getSetting(),
        [],
        (data) => {
            setValues(data);
            setSaved(data);
        },
        t("loadError"),
        (message) => toast.error(message),
        "attendance-setting-panel"
    );

    useEffect(() => {
        onLoadingChange?.(isLoading);
    }, [isLoading, onLoadingChange]);

    useImperativeHandle(ref, () => ({
        refresh: fetchSetting,
        openCreate: () => {},
    }));

    const handleSubmit = async (event: React.FormEvent) => {
        event.preventDefault();
        if (!values) return;
        if (
            values.mainMealTicketMinHours <= 0 ||
            values.noMealTicketMaxHours < 0 ||
            values.mealBreakDeductionHours < 0 ||
            values.noMealTicketMaxHours >= values.mainMealTicketMinHours ||
            values.dailyOtHourLimit <= 0 ||
            values.monthlyOtHourLimit <= 0 ||
            values.yearlyOtHourLimit <= 0 ||
            values.dailyOtHourLimitHoliday <= 0 ||
            !Number.isInteger(values.resubmitWindowDays) ||
            values.resubmitWindowDays < 0 ||
            !Number.isInteger(values.backdateDays) ||
            values.backdateDays < 0
        ) {
            toast.error(t("invalidValueError"));
            return;
        }
        setIsSaving(true);
        try {
            const updated = await AttendanceSettingApi.updateSetting(values);
            setValues(updated);
            setSaved(updated);
            // Drop the shared cache so every other screen picks up the new thresholds on its next
            // mount instead of needing a full page reload.
            invalidateAttendanceSettingCache();
            toast.success(t("updateSuccess"));
        } catch (err) {
            console.error(err);
            toast.error(getApiErrorMessage(err, t("updateError")));
        } finally {
            setIsSaving(false);
        }
    };

    const handleSendTestEmail = async () => {
        const trimmed = testEmail.trim();
        if (!trimmed) {
            toast.error(t("testEmailRequiredError"));
            return;
        }
        setIsSendingTestEmail(true);
        try {
            await AttendanceSettingApi.sendTestEmail({ email: trimmed });
            toast.success(t("testEmailSuccess"));
        } catch (err) {
            console.error(err);
            toast.error(getApiErrorMessage(err, t("testEmailError")));
        } finally {
            setIsSendingTestEmail(false);
        }
    };

    const handleRunNow = async () => {
        setIsRunningNow(true);
        try {
            await OtFormBatchApi.runNow();
            toast.success(t("runNowSuccess"));
        } catch (err) {
            console.error(err);
            toast.error(getApiErrorMessage(err, t("runNowError")));
        } finally {
            setIsRunningNow(false);
        }
    };

    const handleSendGeneralAffairsNow = async () => {
        setIsSendingGeneralAffairs(true);
        try {
            const sent = await GeneralAffairsReportApi.sendNow();
            toast.success(sent > 0 ? t("generalAffairsSendNowSuccess", { count: sent }) : t("generalAffairsSendNowNothing"));
        } catch (err) {
            console.error(err);
            toast.error(getApiErrorMessage(err, t("generalAffairsSendNowError")));
        } finally {
            setIsSendingGeneralAffairs(false);
        }
    };

    if (isLoading || !values) {
        if (!isLoading) return null;
        return (
            <div className="divide-y divide-[#f1f5f9] rounded-xl border border-[#e0e3e5] bg-white shadow-sm">
                {Array.from({ length: 6 }, (_, index) => (
                    <div key={index} className="flex flex-wrap gap-x-6 gap-y-2 px-4 py-4">
                        <Skeleton className="h-4 w-28" />
                        <Skeleton className="h-9 w-72" />
                    </div>
                ))}
            </div>
        );
    }

    const setNumber = (key: NumberKey) => (event: React.ChangeEvent<HTMLInputElement>) =>
        setValues((current) => current && { ...current, [key]: Number(event.target.value) });
    const setTime = (key: TimeKey) => (value: string) =>
        setValues((current) => current && { ...current, [key]: fromTimeInputValue(value) });

    // Unfilled departments are counted per workshop so a gap shows without opening each one.
    const gaWorkshops = [...new Map(values.generalAffairsRecipients.map((item) => [item.workshopId, item.workshopName])).entries()].map(
        ([workshopId, workshopName]) => ({
            workshopId,
            workshopName,
            missing: values.generalAffairsRecipients.filter((item) => item.workshopId === workshopId && !item.emails?.trim()).length,
        })
    );
    const selectedGaWorkshopId = gaWorkshops.some((w) => w.workshopId === gaWorkshopId) ? gaWorkshopId : (gaWorkshops[0]?.workshopId ?? 0);

    const isDirty = JSON.stringify(values) !== JSON.stringify(saved);

    return (
        <form onSubmit={handleSubmit} className="rounded-xl border border-[#e0e3e5] bg-white shadow-sm">
            <div className="divide-y divide-[#f1f5f9]">
                <SettingRow title={t("mealTicketSectionTitle")} desc={t("mealTicketSectionDesc")}>
                    <Field label={t("fieldNoMealTicketMaxHours")} hint={t("fieldMainMealTicketMinHoursHint")}>
                        <HourInput step="0.5" min={0} max={24} value={values.noMealTicketMaxHours} onChange={setNumber("noMealTicketMaxHours")} disabled={isSaving} unit={t("unitHour")} />
                    </Field>
                    <Field label={t("fieldMainMealTicketMinHours")} hint={t("fieldMainMealTicketMinHoursHint")}>
                        <HourInput step="0.5" min={0.5} max={24} value={values.mainMealTicketMinHours} onChange={setNumber("mainMealTicketMinHours")} disabled={isSaving} unit={t("unitHour")} />
                    </Field>
                    <Field label={t("fieldMealBreakDeductionHours")} hint={t("fieldMealBreakDeductionHoursHint")}>
                        <HourInput step="0.25" min={0} max={4} value={values.mealBreakDeductionHours} onChange={setNumber("mealBreakDeductionHours")} disabled={isSaving} unit={t("unitHour")} />
                    </Field>
                    {/* One label for both bounds — two separate labels read as unrelated fields. */}
                    <div className="flex items-center gap-2">
                        <span className={`${fieldLabelClassName} cursor-help`} title={t("fieldEarlyMealWindowHint")}>
                            {t("fieldEarlyMealWindow")}
                        </span>
                        <div className="flex items-center gap-1.5">
                            <TimePicker24h value={toTimeInputValue(values.earlyMealWindowStartTime)} onChange={setTime("earlyMealWindowStartTime")} disabled={isSaving} hourLabel={t("fieldEarlyMealWindowStartTime")} />
                            <span className={unitSuffixClassName}>&ndash;</span>
                            <TimePicker24h value={toTimeInputValue(values.earlyMealWindowEndTime)} onChange={setTime("earlyMealWindowEndTime")} disabled={isSaving} hourLabel={t("fieldEarlyMealWindowEndTime")} />
                        </div>
                    </div>
                </SettingRow>

                <SettingRow title={t("accumulationSectionTitle")} desc={t("accumulationSectionDesc")}>
                    <Field label={t("fieldDailyOtHourLimit")} hint={t("accumulationHint")}>
                        <HourInput step="0.5" min={0.5} max={24} value={values.dailyOtHourLimit} onChange={setNumber("dailyOtHourLimit")} disabled={isSaving} unit={t("unitHour")} />
                    </Field>
                    <Field label={t("fieldDailyOtHourLimitHoliday")} hint={t("fieldDailyOtHourLimitHolidayHint")}>
                        <HourInput step="0.5" min={0.5} max={24} value={values.dailyOtHourLimitHoliday} onChange={setNumber("dailyOtHourLimitHoliday")} disabled={isSaving} unit={t("unitHour")} />
                    </Field>
                    <Field label={t("fieldMonthlyOtHourLimit")} hint={t("accumulationHint")}>
                        <HourInput step="1" min={1} value={values.monthlyOtHourLimit} onChange={setNumber("monthlyOtHourLimit")} disabled={isSaving} unit={t("unitHour")} />
                    </Field>
                    <Field label={t("fieldYearlyOtHourLimit")} hint={t("accumulationHint")}>
                        <HourInput step="1" min={1} value={values.yearlyOtHourLimit} onChange={setNumber("yearlyOtHourLimit")} disabled={isSaving} unit={t("unitHour")} />
                    </Field>
                </SettingRow>

                <SettingRow title={t("formTimingSectionTitle")} desc={t("formTimingSectionDesc")}>
                    <Field label={t("fieldBackdateDays")}>
                        <HourInput step="1" min={0} max={31} value={values.backdateDays} onChange={setNumber("backdateDays")} disabled={isSaving} unit={t("unitDay")} />
                    </Field>
                    <Field label={t("fieldResubmitWindowDays")} hint={t("fieldResubmitWindowDaysHint")}>
                        <HourInput step="1" min={0} max={31} value={values.resubmitWindowDays} onChange={setNumber("resubmitWindowDays")} disabled={isSaving} unit={t("unitDay")} />
                    </Field>
                </SettingRow>

                <WorkCalendarRow workshops={gaWorkshops} />

                <SettingRow title={t("batchSectionTitle")} desc={t("batchSectionDesc")}>
                    <Field label={t("fieldBatchAutoSendTime")} hint={t("batchSectionHint")}>
                        <TimePicker24h value={toTimeInputValue(values.batchAutoSendTime)} onChange={setTime("batchAutoSendTime")} disabled={isSaving} />
                    </Field>
                    <button type="button" onClick={handleRunNow} disabled={isRunningNow} className={secondaryButtonClassName}>
                        <Send className="h-3.5 w-3.5" />
                        {isRunningNow ? t("runNowRunning") : t("runNowButton")}
                    </button>
                </SettingRow>

                <SettingRow title={t("generalAffairsSectionTitle")} desc={t("generalAffairsSectionDesc")}>
                    <Field label={t("fieldGeneralAffairsSendTime")}>
                        <TimePicker24h value={toTimeInputValue(values.generalAffairsSendTime)} onChange={setTime("generalAffairsSendTime")} disabled={isSaving} />
                    </Field>
                    <div className="flex items-center gap-2">
                        <span className={fieldLabelClassName}>{t("fieldGeneralAffairsWorkshop")}</span>
                        <StyledSelect
                            value={selectedGaWorkshopId}
                            onChange={setGaWorkshopId}
                            options={gaWorkshops.map((w) => ({
                                value: w.workshopId,
                                label: w.missing > 0 ? t("generalAffairsWorkshopMissing", { workshop: w.workshopName, count: w.missing }) : w.workshopName,
                            }))}
                            triggerClassName={`${fieldClassName} w-52 pr-8`}
                        />
                    </div>
                    <button
                        type="button"
                        onClick={handleSendGeneralAffairsNow}
                        disabled={isSendingGeneralAffairs}
                        title={t("generalAffairsSendNowHint")}
                        className={secondaryButtonClassName}
                    >
                        <Send className="h-3.5 w-3.5" />
                        {isSendingGeneralAffairs ? t("runNowRunning") : t("runNowButton")}
                    </button>
                    {/* Two columns of "department | emails" rows: one per line made the section twice as tall. */}
                    <div className="grid w-full max-w-5xl gap-x-6 gap-y-1.5 md:grid-cols-2">
                        {values.generalAffairsRecipients
                            .filter((item) => item.workshopId === selectedGaWorkshopId)
                            .map((recipient) => (
                                <label key={recipient.departmentId} className="flex items-center gap-3">
                                    <span className="w-40 shrink-0 text-sm leading-tight text-[#5e3f3a]">{recipient.departmentName}</span>
                                    <input
                                        value={recipient.emails ?? ""}
                                        onChange={(event) =>
                                            setValues(
                                                (current) =>
                                                    current && {
                                                        ...current,
                                                        generalAffairsRecipients: current.generalAffairsRecipients.map((item) =>
                                                            item.workshopId === recipient.workshopId && item.departmentId === recipient.departmentId
                                                                ? { ...item, emails: event.target.value }
                                                                : item
                                                        ),
                                                    }
                                            )
                                        }
                                        placeholder={t("fieldGeneralAffairsEmailsPlaceholder")}
                                        title={t("fieldGeneralAffairsEmailsHint")}
                                        disabled={isSaving}
                                        className={`${fieldClassName} min-w-0 flex-1`}
                                    />
                                </label>
                            ))}
                    </div>
                </SettingRow>

                <SettingRow title={t("testEmailSectionTitle")} desc={t("testEmailSectionDesc")}>
                    <Field label={t("fieldTestEmail")}>
                        <input type="email" value={testEmail} onChange={(event) => setTestEmail(event.target.value)} placeholder={t("fieldTestEmailPlaceholder")} disabled={isSendingTestEmail} className={`${fieldClassName} w-72 max-w-full`} />
                    </Field>
                    <button type="button" onClick={handleSendTestEmail} disabled={isSendingTestEmail} className={secondaryButtonClassName}>
                        <Mail className="h-3.5 w-3.5" />
                        {isSendingTestEmail ? t("testEmailSending") : t("testEmailButton")}
                    </button>
                </SettingRow>
            </div>

            {/* Sticky so the single Save stays in reach from any row; disabled until something changed. */}
            <div className="sticky bottom-0 flex items-center justify-end gap-3 rounded-b-xl border-t border-[#e0e3e5] bg-white px-4 py-2.5">
                {isDirty && (
                    <>
                        <span className="text-xs text-[#9a5b00]">{t("unsavedChanges")}</span>
                        <button type="button" onClick={() => setValues(saved)} disabled={isSaving} className={secondaryButtonClassName}>
                            <Undo2 className="h-3.5 w-3.5" />
                            {t("discardChanges")}
                        </button>
                    </>
                )}
                <button
                    type="submit"
                    disabled={isSaving || !isDirty}
                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md bg-[#e3000f] px-4 text-xs! font-semibold! text-white transition hover:bg-[#b40009] disabled:cursor-not-allowed disabled:opacity-50"
                >
                    <Save className="h-3.5 w-3.5" />
                    {isSaving ? t("saving") : t("saveButton")}
                </button>
            </div>
        </form>
    );
});

// Per-workshop non-working-day calendar: days in it use the holiday daily limit and make that workshop's forms TH2.
function WorkCalendarRow({ workshops }: { workshops: { workshopId: number; workshopName: string }[] }) {
    const t = useTranslations("Attendance.AttendanceSetting");
    const [year, setYear] = useState(() => new Date().getFullYear());
    const [pickedWorkshopId, setPickedWorkshopId] = useState(0);
    const workshop = workshops.find((w) => w.workshopId === pickedWorkshopId) ?? workshops[0];
    const workshopId = workshop?.workshopId ?? 0;
    const [days, setDays] = useState<WorkCalendarDayDto[]>([]);
    const [isBusy, setIsBusy] = useState(false);
    const [isViewOpen, setIsViewOpen] = useState(false);
    const [pendingImportFile, setPendingImportFile] = useState<File | null>(null);

    const { refetch } = useFetchEffect(
        async () => (workshopId ? WorkCalendarApi.getByYear(workshopId, year) : []),
        [workshopId, year],
        setDays,
        t("calendarLoadError"),
        (message) => toast.error(message)
    );

    const handleDownload = async () => {
        setIsBusy(true);
        try {
            const { blob, fileName } = await WorkCalendarApi.downloadTemplate(workshopId, year);
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download = fileName ?? `LichNghi_${year}.xlsx`;
            link.click();
            URL.revokeObjectURL(url);
        } catch (err) {
            toast.error(getApiErrorMessage(err, t("calendarTemplateError")));
        } finally {
            setIsBusy(false);
        }
    };

    const handlePickImportFile = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (file) setPendingImportFile(file);
    };

    const handleImport = async () => {
        const file = pendingImportFile;
        if (!file) return;
        setPendingImportFile(null);
        setIsBusy(true);
        try {
            const result = await WorkCalendarApi.importYear(workshopId, year, file);
            toast.success(t("calendarImportSuccess", { count: result.importedCount, year: result.year }));
            refetch();
        } catch (err) {
            toast.error(getApiErrorMessage(err, t("calendarImportError")));
        } finally {
            setIsBusy(false);
        }
    };

    return (
        <SettingRow title={t("calendarSectionTitle")} desc={t("calendarSectionDesc")}>
            <div className="flex items-center gap-2">
                <span className={fieldLabelClassName}>{t("calendarWorkshop")}</span>
                <StyledSelect
                    value={workshopId}
                    onChange={setPickedWorkshopId}
                    options={workshops.map((w) => ({ value: w.workshopId, label: w.workshopName }))}
                    triggerClassName={`${fieldClassName} w-40 pr-8`}
                />
            </div>
            <Field label={t("calendarYear")}>
                <input
                    type="number"
                    min={2000}
                    max={2100}
                    value={year}
                    onChange={(event) => setYear(Number(event.target.value) || year)}
                    disabled={isBusy}
                    className={`${fieldClassName} w-24`}
                />
            </Field>
            {/* An empty year silently falls back to Sundays only, so it is flagged in warning tone. */}
            <button
                type="button"
                onClick={() => setIsViewOpen(true)}
                disabled={!workshopId}
                className={days.length ? secondaryButtonClassName : `${buttonBaseClassName} border-[#f5d0a9] bg-[#fff4e5] text-[#9a5b00]`}
            >
                <CalendarDays className="h-3.5 w-3.5" />
                {days.length ? t("calendarDayCount", { count: days.length }) : t("calendarEmpty", { year })}
            </button>
            <IconButton icon={Download} label={t("calendarDownloadTemplate")} onClick={handleDownload} disabled={isBusy || !workshopId} />
            <label
                title={t("calendarImport")}
                className={`inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-md border border-[#e0e3e5] bg-white text-[#5e3f3a] transition hover:bg-[#f2f4f6] hover:text-[#191c1e] ${isBusy ? "pointer-events-none opacity-40" : ""}`}
            >
                <Upload className="h-4 w-4" />
                <input type="file" accept=".xlsx" aria-label={t("calendarImport")} className="hidden" onChange={handlePickImportFile} disabled={isBusy} />
            </label>
            {isViewOpen && workshop && (
                <WorkCalendarDialog
                    workshopId={workshop.workshopId}
                    workshopName={workshop.workshopName}
                    year={year}
                    days={days}
                    onChanged={refetch}
                    onClose={() => setIsViewOpen(false)}
                />
            )}
            <ConfirmDialog
                isOpen={pendingImportFile !== null}
                title={t("calendarImport")}
                message={t("calendarImportConfirm", { year, workshop: workshop?.workshopName ?? "" })}
                onApprove={handleImport}
                onDenied={() => setPendingImportFile(null)}
            />
        </SettingRow>
    );
}

// Section title on the left, its fields on the right; `desc` rides the title as a tooltip (DESIGN_SYSTEM.md §4.10).
function SettingRow({ title, desc, children }: { title: string; desc?: string; children: React.ReactNode }) {
    return (
        <section className="grid gap-x-6 gap-y-2 px-4 py-2.5 lg:grid-cols-[9rem_minmax(0,1fr)]">
            <h2
                className={`text-sm font-semibold text-[#191c1e] lg:leading-9 ${desc ? "cursor-help decoration-dotted underline-offset-4 hover:underline" : ""}`}
                title={desc}
            >
                {title}
            </h2>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">{children}</div>
        </section>
    );
}

// Narrow number box plus a unit suffix, so labels do not have to spell the unit out.
function HourInput({
    value,
    onChange,
    disabled,
    unit,
    step,
    min,
    max,
}: {
    value: number;
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
    disabled: boolean;
    unit: string;
    step: string;
    min: number;
    max?: number;
}) {
    return (
        <div className="flex h-9 w-24 items-center rounded-md border border-[#e0e3e5] bg-white pr-2.5 transition focus-within:border-[#e3000f] focus-within:ring-2 focus-within:ring-[#ffe0e3]">
            <input
                type="number"
                step={step}
                min={min}
                max={max}
                value={value}
                onChange={onChange}
                disabled={disabled}
                className="h-full w-full min-w-0 rounded-md bg-transparent px-2.5 text-sm text-[#191c1e] outline-none disabled:cursor-not-allowed"
            />
            <span className={unitSuffixClassName}>{unit}</span>
        </div>
    );
}

function Field({ label, hint, className = "", children }: { label: string; hint?: string; className?: string; children: React.ReactNode }) {
    return (
        <label className={`flex items-center gap-2 ${className}`}>
            <span className={`${fieldLabelClassName} ${hint ? "cursor-help" : ""}`} title={hint}>
                {label}
            </span>
            {children}
        </label>
    );
}

export default AttendanceSettingPanel;
