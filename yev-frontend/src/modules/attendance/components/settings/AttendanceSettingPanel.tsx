"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { AlertTriangle, CalendarDays, History, Download, FileSpreadsheet, Gauge, Layers, Loader2, MailCheck, Save, Send, Timer, Undo2, Upload, Utensils, type LucideIcon } from "lucide-react";
import { toast } from "react-toastify";
import { useTranslations } from "next-intl";

import { AttendanceSettingApi } from "@/modules/attendance/api/attendance-setting.api";
import { OtFormBatchApi } from "@/modules/attendance/api/ot-form-batch.api";
import { GeneralAffairsReportApi } from "@/modules/attendance/api/general-affairs-report.api";
import { WorkCalendarApi } from "@/modules/attendance/api/work-calendar.api";
import type { WorkCalendarDayDto, WorkshopTh2WeekdaysDto } from "@/modules/attendance/types/work-calendar.dto";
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
import InfoTooltip from "@/components/ui/InfoTooltip";

// BE sends TimeOnly as "HH:mm:ss"; TimePicker24h reads and writes "HH:mm". Trimmed and re-appended at
// the UI boundary so the DTO keeps its shape.
function toTimeInputValue(value: string): string {
    return value.slice(0, 5);
}
function fromTimeInputValue(value: string): string {
    return value.length === 5 ? `${value}:00` : value;
}

const buttonBaseClassName =
    "inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-md border px-3 text-xs! font-semibold! transition disabled:cursor-not-allowed disabled:opacity-50";
const secondaryButtonClassName = `${buttonBaseClassName} border-line bg-card text-fg hover:bg-sunken`;
type NumberKey = "noMealTicketMaxHours" | "mainMealTicketMinHours" | "mealBreakDeductionHours" | "dailyOtHourLimit" | "monthlyOtHourLimit" | "yearlyOtHourLimit" | "dailyOtHourLimitHoliday" | "resubmitWindowDays" | "backdateDays";
type TimeKey = "earlyMealWindowStartTime" | "earlyMealWindowEndTime" | "batchAutoSendTime" | "generalAffairsSendTime" | "logCleanupTime";
// Width is per-field, matched to the data it holds (DESIGN_SYSTEM.md §4.3) — never w-full in an
// even-split grid, which stretches a 1-digit value across the whole column.
const fieldClassName =
    "h-9 rounded-md border border-line bg-card px-2.5 text-sm text-fg outline-none transition focus:border-brand focus:ring-2 focus:ring-brand-ring disabled:cursor-not-allowed disabled:bg-sunken";
const unitSuffixClassName = "text-xs text-fg-subtle";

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
            <div className="grid items-start gap-4 xl:grid-cols-2">
                {Array.from({ length: 4 }, (_, index) => (
                    <div key={index} className="space-y-3 rounded-xl border border-line bg-card p-4 shadow-sm">
                        <Skeleton className="h-5 w-32" />
                        <Skeleton className="h-9 w-full" />
                        <Skeleton className="h-9 w-full" />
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

    const setRecipientEmails = (workshopId: number, departmentId: number, emails: string) =>
        setValues(
            (current) =>
                current && {
                    ...current,
                    generalAffairsRecipients: current.generalAffairsRecipients.map((item) =>
                        item.workshopId === workshopId && item.departmentId === departmentId ? { ...item, emails } : item
                    ),
                }
        );

    return (
        <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid items-start gap-4 xl:grid-cols-2">
                <div className="space-y-4">
                    <Panel icon={Utensils} title={t("mealTicketSectionTitle")} hint={t("mealTicketSectionDesc")}>
                        <Row label={t("fieldNoMealTicketMaxHours")} hint={t("fieldMainMealTicketMinHoursHint")}>
                            <HourInput label={t("fieldNoMealTicketMaxHours")} step="0.5" min={0} max={24} value={values.noMealTicketMaxHours} onChange={setNumber("noMealTicketMaxHours")} disabled={isSaving} unit={t("unitHour")} />
                        </Row>
                        <Row label={t("fieldMainMealTicketMinHours")} hint={t("fieldMainMealTicketMinHoursHint")}>
                            <HourInput label={t("fieldMainMealTicketMinHours")} step="0.5" min={0.5} max={24} value={values.mainMealTicketMinHours} onChange={setNumber("mainMealTicketMinHours")} disabled={isSaving} unit={t("unitHour")} />
                        </Row>
                        <Row label={t("fieldMealBreakDeductionHours")} hint={t("fieldMealBreakDeductionHoursHint")}>
                            <HourInput label={t("fieldMealBreakDeductionHours")} step="0.25" min={0} max={4} value={values.mealBreakDeductionHours} onChange={setNumber("mealBreakDeductionHours")} disabled={isSaving} unit={t("unitHour")} />
                        </Row>
                        <Row label={t("fieldEarlyMealWindow")} hint={t("fieldEarlyMealWindowHint")}>
                            <TimePicker24h value={toTimeInputValue(values.earlyMealWindowStartTime)} onChange={setTime("earlyMealWindowStartTime")} disabled={isSaving} hourLabel={t("fieldEarlyMealWindowStartTime")} />
                            <span className={unitSuffixClassName}>&ndash;</span>
                            <TimePicker24h value={toTimeInputValue(values.earlyMealWindowEndTime)} onChange={setTime("earlyMealWindowEndTime")} disabled={isSaving} hourLabel={t("fieldEarlyMealWindowEndTime")} />
                        </Row>
                    </Panel>

                    <Panel icon={Gauge} title={t("accumulationSectionTitle")} hint={t("accumulationSectionDesc")}>
                        <Row label={t("fieldDailyOtHourLimit")} hint={t("accumulationHint")}>
                            <HourInput label={t("fieldDailyOtHourLimit")} step="0.5" min={0.5} max={24} value={values.dailyOtHourLimit} onChange={setNumber("dailyOtHourLimit")} disabled={isSaving} unit={t("unitHour")} />
                        </Row>
                        <Row label={t("fieldDailyOtHourLimitHoliday")} hint={t("fieldDailyOtHourLimitHolidayHint")}>
                            <HourInput label={t("fieldDailyOtHourLimitHoliday")} step="0.5" min={0.5} max={24} value={values.dailyOtHourLimitHoliday} onChange={setNumber("dailyOtHourLimitHoliday")} disabled={isSaving} unit={t("unitHour")} />
                        </Row>
                        <Row label={t("fieldMonthlyOtHourLimit")} hint={t("accumulationHint")}>
                            <HourInput label={t("fieldMonthlyOtHourLimit")} step="1" min={1} value={values.monthlyOtHourLimit} onChange={setNumber("monthlyOtHourLimit")} disabled={isSaving} unit={t("unitHour")} />
                        </Row>
                        <Row label={t("fieldYearlyOtHourLimit")} hint={t("accumulationHint")}>
                            <HourInput label={t("fieldYearlyOtHourLimit")} step="1" min={1} value={values.yearlyOtHourLimit} onChange={setNumber("yearlyOtHourLimit")} disabled={isSaving} unit={t("unitHour")} />
                        </Row>
                    </Panel>

                    <Panel icon={Timer} title={t("formTimingSectionTitle")} hint={t("formTimingSectionDesc")}>
                        <Row label={t("fieldBackdateDays")}>
                            <HourInput label={t("fieldBackdateDays")} step="1" min={0} max={31} value={values.backdateDays} onChange={setNumber("backdateDays")} disabled={isSaving} unit={t("unitDay")} />
                        </Row>
                        <Row label={t("fieldResubmitWindowDays")} hint={t("fieldResubmitWindowDaysHint")}>
                            <HourInput label={t("fieldResubmitWindowDays")} step="1" min={0} max={31} value={values.resubmitWindowDays} onChange={setNumber("resubmitWindowDays")} disabled={isSaving} unit={t("unitDay")} />
                        </Row>
                    </Panel>

                    <Panel
                        icon={Layers}
                        title={t("batchSectionTitle")}
                        hint={t("batchSectionDesc")}
                        actions={<IconButton icon={isRunningNow ? Loader2 : Send} label={t("runNowButton")} title={t("batchSectionHint")} onClick={handleRunNow} disabled={isRunningNow} size="sm" />}
                    >
                        <Row label={t("fieldBatchAutoSendTime")}>
                            <TimePicker24h value={toTimeInputValue(values.batchAutoSendTime)} onChange={setTime("batchAutoSendTime")} disabled={isSaving} />
                        </Row>
                    </Panel>

                    <Panel icon={MailCheck} title={t("testEmailSectionTitle")} hint={t("testEmailSectionDesc")}>
                        <Row label={t("fieldTestEmail")}>
                            <input
                                type="email"
                                value={testEmail}
                                onChange={(event) => setTestEmail(event.target.value)}
                                placeholder={t("fieldTestEmailPlaceholder")}
                                aria-label={t("fieldTestEmail")}
                                disabled={isSendingTestEmail}
                                className={`${fieldClassName} w-56`}
                            />
                            <IconButton icon={isSendingTestEmail ? Loader2 : Send} label={t("testEmailButton")} onClick={handleSendTestEmail} disabled={isSendingTestEmail} />
                        </Row>
                    </Panel>

                    <Panel
                        icon={History}
                        title={t("logRetentionSectionTitle")}
                        hint={t("logRetentionSectionDesc", { last: values.lastLogCleanupDate ? new Date(values.lastLogCleanupDate).toLocaleDateString() : t("logRetentionNeverRun") })}
                    >
                        {(["auditTrailRetentionDays", "mailLogRetentionDays"] as const).map((key) => (
                            <Row key={key} label={t(key)} hint={t(`${key}Hint`)}>
                                <input
                                    type="number"
                                    min={30}
                                    max={3650}
                                    step={1}
                                    value={values[key] ?? ""}
                                    onChange={(event) => setValues({ ...values, [key]: event.target.value === "" ? null : Number(event.target.value) })}
                                    disabled={isSaving}
                                    placeholder="∞"
                                    aria-label={t(key)}
                                    className={`${fieldClassName} w-20`}
                                />
                                <span className={unitSuffixClassName}>{t("unitDay")}</span>
                            </Row>
                        ))}
                        <Row label={t("logCleanupTime")}>
                            <TimePicker24h value={toTimeInputValue(values.logCleanupTime)} onChange={setTime("logCleanupTime")} disabled={isSaving} />
                        </Row>
                    </Panel>
                </div>

                <div className="space-y-4">
                    <WorkCalendarPanel workshops={gaWorkshops} />

                    <Panel
                        icon={FileSpreadsheet}
                        title={t("generalAffairsSectionTitle")}
                        hint={t("generalAffairsSectionDesc")}
                        actions={
                            <IconButton
                                icon={isSendingGeneralAffairs ? Loader2 : Send}
                                label={t("runNowButton")}
                                title={t("generalAffairsSendNowHint")}
                                onClick={handleSendGeneralAffairsNow}
                                disabled={isSendingGeneralAffairs}
                                size="sm"
                            />
                        }
                    >
                        <Row label={t("fieldGeneralAffairsSendTime")}>
                            <TimePicker24h value={toTimeInputValue(values.generalAffairsSendTime)} onChange={setTime("generalAffairsSendTime")} disabled={isSaving} />
                        </Row>
                        <Row label={t("fieldGeneralAffairsWorkshop")}>
                            <div role="radiogroup" aria-label={t("fieldGeneralAffairsWorkshop")} className="inline-flex rounded-lg border border-line bg-fill p-0.5">
                                {gaWorkshops.map((w) => (
                                    <button
                                        key={w.workshopId}
                                        type="button"
                                        role="radio"
                                        aria-checked={selectedGaWorkshopId === w.workshopId}
                                        onClick={() => setGaWorkshopId(w.workshopId)}
                                        className={`inline-flex h-8 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-sm font-semibold transition ${
                                            selectedGaWorkshopId === w.workshopId ? "bg-card text-brand shadow-sm" : "text-fg-muted hover:text-fg"
                                        }`}
                                    >
                                        {w.workshopName}
                                        {w.missing > 0 && (
                                            <span title={t("generalAffairsWorkshopMissing", { count: w.missing })} className="rounded-full bg-warn-tint px-1.5 text-xs text-warn">
                                                {w.missing}
                                            </span>
                                        )}
                                    </button>
                                ))}
                            </div>
                        </Row>
                        {values.generalAffairsRecipients
                            .filter((item) => item.workshopId === selectedGaWorkshopId)
                            .map((recipient) => (
                                <Row
                                    key={recipient.departmentId}
                                    label={
                                        <span className="inline-flex items-center gap-2">
                                            {/* A dot instead of a repeated placeholder: mail for this department is held until filled. */}
                                            {!recipient.emails?.trim() && (
                                                <span title={t("fieldGeneralAffairsEmailsPlaceholder")} className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#9a5b00] dark:bg-warn" />
                                            )}
                                            {recipient.departmentName}
                                        </span>
                                    }
                                    hint={t("fieldGeneralAffairsEmailsHint")}
                                    muted
                                >
                                    <input
                                        value={recipient.emails ?? ""}
                                        onChange={(event) => setRecipientEmails(recipient.workshopId, recipient.departmentId, event.target.value)}
                                        aria-label={recipient.departmentName}
                                        disabled={isSaving}
                                        className={`${fieldClassName} w-72 max-w-full`}
                                    />
                                </Row>
                            ))}
                    </Panel>
                </div>
            </div>

            {/* Shown only with pending edits, so an idle screen carries no disabled button. */}
            {isDirty && (
                <div className="sticky bottom-0 z-10 flex items-center justify-end gap-3 rounded-xl border border-line bg-card px-4 py-2.5 shadow-sm">
                    <span className="mr-auto text-xs text-warn">{t("unsavedChanges")}</span>
                    <button type="button" onClick={() => setValues(saved)} disabled={isSaving} className={secondaryButtonClassName}>
                        <Undo2 className="h-3.5 w-3.5" />
                        {t("discardChanges")}
                    </button>
                    <button
                        type="submit"
                        disabled={isSaving}
                        className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md bg-[#e3000f] px-4 text-xs! font-semibold! text-white transition hover:bg-[#b40009] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                        {t("saveButton")}
                    </button>
                </div>
            )}
        </form>
    );
});

// Per-workshop non-working-day calendar: days in it use the holiday daily limit and make that workshop's forms TH2.
function WorkCalendarPanel({ workshops }: { workshops: { workshopId: number; workshopName: string }[] }) {
    const t = useTranslations("Attendance.AttendanceSetting");
    const [year, setYear] = useState(() => new Date().getFullYear());
    const [pickedWorkshopId, setPickedWorkshopId] = useState(0);
    const workshop = workshops.find((w) => w.workshopId === pickedWorkshopId) ?? workshops[0];
    const workshopId = workshop?.workshopId ?? 0;
    const [days, setDays] = useState<WorkCalendarDayDto[]>([]);
    const [isBusy, setIsBusy] = useState(false);
    const [isViewOpen, setIsViewOpen] = useState(false);
    const [pendingImportFile, setPendingImportFile] = useState<File | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const { refetch } = useFetchEffect(
        async () => (workshopId ? WorkCalendarApi.getByYear(workshopId, year) : []),
        [workshopId, year],
        setDays,
        t("calendarLoadError"),
        (message) => toast.error(message)
    );

    const [th2Weekdays, setTh2Weekdays] = useState<WorkshopTh2WeekdaysDto[]>([]);
    const { refetch: refetchTh2 } = useFetchEffect(WorkCalendarApi.getTh2Weekdays, [], setTh2Weekdays, t("calendarLoadError"), (message) => toast.error(message));
    const pickedTh2 = th2Weekdays.find((w) => w.workshopId === workshopId)?.weekdays ?? [];
    const weekdayNames = t("th2WeekdayNames").split(",");

    // Saved per click, optimistic; a failed save reloads the stored days.
    const toggleTh2Weekday = async (day: number) => {
        const weekdays = pickedTh2.includes(day) ? pickedTh2.filter((d) => d !== day) : [...pickedTh2, day];
        setTh2Weekdays((current) => [...current.filter((w) => w.workshopId !== workshopId), { workshopId, weekdays }]);
        try {
            await WorkCalendarApi.saveTh2Weekdays({ workshopId, weekdays });
        } catch (err) {
            toast.error(getApiErrorMessage(err, t("th2WeekdaysSaveError")));
            refetchTh2();
        }
    };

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
        <Panel
            icon={CalendarDays}
            title={t("calendarSectionTitle")}
            hint={t("calendarSectionDesc")}
            actions={
                <>
                    <IconButton icon={Download} label={t("calendarDownloadTemplate")} onClick={handleDownload} disabled={isBusy || !workshopId} size="sm" />
                    <IconButton icon={Upload} label={t("calendarImport")} onClick={() => fileInputRef.current?.click()} disabled={isBusy || !workshopId} size="sm" />
                    <input ref={fileInputRef} type="file" accept=".xlsx" className="hidden" onChange={handlePickImportFile} tabIndex={-1} aria-hidden />
                </>
            }
        >
            <Row label={t("calendarWorkshop")}>
                <StyledSelect
                    value={workshopId}
                    onChange={setPickedWorkshopId}
                    options={workshops.map((w) => ({ value: w.workshopId, label: w.workshopName }))}
                    triggerClassName={`${fieldClassName} w-44 pr-8`}
                />
            </Row>
            <Row label={t("calendarYear")}>
                <input
                    type="number"
                    min={2000}
                    max={2100}
                    value={year}
                    onChange={(event) => setYear(Number(event.target.value) || year)}
                    aria-label={t("calendarYear")}
                    disabled={isBusy}
                    className={`${fieldClassName} w-24`}
                />
            </Row>
            <Row label={t("calendarDaysLabel")}>
                {/* An empty year silently falls back to Sundays only, so it is flagged in warning tone. */}
                <button
                    type="button"
                    onClick={() => setIsViewOpen(true)}
                    disabled={!workshopId}
                    title={days.length ? undefined : t("calendarEmpty", { year })}
                    className={days.length ? secondaryButtonClassName : `${buttonBaseClassName} border-warn-line bg-warn-tint text-warn`}
                >
                    {days.length ? <CalendarDays className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}
                    {days.length ? t("calendarDayCount", { count: days.length }) : t("calendarEmptyShort")}
                </button>
            </Row>
            <Row label={t("th2WeekdaysLabel")} hint={t("th2WeekdaysHint")}>
                <div role="group" aria-label={t("th2WeekdaysLabel")} className="flex gap-1">
                    {[1, 2, 3, 4, 5, 6, 0].map((day) => {
                        const isOn = pickedTh2.includes(day);
                        return (
                            <button
                                key={day}
                                type="button"
                                aria-pressed={isOn}
                                onClick={() => toggleTh2Weekday(day)}
                                disabled={!workshopId}
                                className={`h-8 min-w-9 cursor-pointer rounded-md border px-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                                    isOn ? "border-brand bg-brand-tint text-brand" : "border-line bg-card text-fg-muted hover:bg-fill"
                                }`}
                            >
                                {weekdayNames[day]}
                            </button>
                        );
                    })}
                </div>
            </Row>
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
        </Panel>
    );
}

// One settings group: icon + title, long explanation behind the info icon, quick actions on the right.
function Panel({
    icon: Icon,
    title,
    hint,
    actions,
    children,
}: {
    icon: LucideIcon;
    title: string;
    hint?: string;
    actions?: React.ReactNode;
    children: React.ReactNode;
}) {
    return (
        <section className="rounded-xl border border-line bg-card shadow-sm">
            <header className="flex items-center gap-2 border-b border-line px-4 py-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-brand-tint text-brand">
                    <Icon className="h-4 w-4" />
                </span>
                <h2 className="text-sm font-semibold text-fg">{title}</h2>
                {hint && <InfoTooltip text={hint} />}
                {actions && <div className="ml-auto flex items-center gap-1">{actions}</div>}
            </header>
            <div className="divide-y divide-line-soft">{children}</div>
        </section>
    );
}

// Label left, control right; a field hint rides the label as a tooltip.
function Row({ label, hint, muted, children }: { label: React.ReactNode; hint?: string; muted?: boolean; children: React.ReactNode }) {
    return (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-4 py-2">
            <span
                title={hint}
                className={`text-sm ${muted ? "text-fg-muted" : "text-fg"} ${hint ? "cursor-help decoration-[#c4c9cd] dark:decoration-fg-faint decoration-dotted underline-offset-4 hover:underline" : ""}`}
            >
                {label}
            </span>
            <div className="flex items-center gap-1.5">{children}</div>
        </div>
    );
}

// Narrow number box with its unit inside, so a number and its unit read as one value.
function HourInput({
    label,
    value,
    onChange,
    disabled,
    unit,
    step,
    min,
    max,
}: {
    label: string;
    value: number;
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
    disabled: boolean;
    unit: string;
    step: string;
    min: number;
    max?: number;
}) {
    return (
        <div className="flex h-9 w-24 items-center rounded-md border border-line bg-card pr-2.5 transition focus-within:border-brand focus-within:ring-2 focus-within:ring-brand-ring">
            <input
                type="number"
                step={step}
                min={min}
                max={max}
                value={value}
                onChange={onChange}
                disabled={disabled}
                aria-label={label}
                className="h-full w-full min-w-0 rounded-md bg-transparent px-2.5 text-right text-sm tabular-nums text-fg outline-none disabled:cursor-not-allowed"
            />
            <span className={`${unitSuffixClassName} pl-1`}>{unit}</span>
        </div>
    );
}

export default AttendanceSettingPanel;
