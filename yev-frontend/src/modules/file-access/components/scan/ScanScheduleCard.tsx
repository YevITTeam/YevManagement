"use client";

import { useState } from "react";
import { CalendarClock, Loader2, Save } from "lucide-react";
import { toast } from "react-toastify";
import { useTranslations } from "next-intl";

import { ScanApi } from "@/modules/file-access/api/file-access.api";
import type { SaveScanScheduleDto, ScanScheduleDto } from "@/modules/file-access/types/file-access.dto";
import { useFetchEffect } from "@/modules/common/hooks/useFetchEffect";
import { getApiErrorMessage } from "@/lib/apiError";
import { Link } from "@/navigation";
import { formatDateTime } from "@/modules/pc-management/components/usb-log/usb-log-format";
import TimePicker24h from "@/components/ui/TimePicker24h";
import { Skeleton } from "@/components/ui/Skeleton";
import { fieldClassName } from "@/components/ui/ListToolbar";
import { ScanPanel, ScanRow, primaryButtonClassName } from "./ScanPanel";

// Bit i of `days` is DayOfWeek i (0 = Sunday); shown Monday first.
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

export default function ScanScheduleCard({ canEdit }: { canEdit: boolean }) {
    const t = useTranslations("FileAccessScan");
    const tCommon = useTranslations("Common");
    const [schedule, setSchedule] = useState<ScanScheduleDto | null>(null);
    const [draft, setDraft] = useState<SaveScanScheduleDto | null>(null);
    const [isSaving, setIsSaving] = useState(false);

    const apply = (data: ScanScheduleDto) => {
        setSchedule(data);
        setDraft({ enabled: data.enabled, days: data.days, at: data.at, maxDepth: data.maxDepth });
    };

    useFetchEffect(() => ScanApi.getSchedule(), [], apply, t("scheduleLoadError"), (message) => toast.error(message));

    if (!schedule || !draft) {
        return (
            <ScanPanel icon={CalendarClock} title={t("scheduleTitle")}>
                <div className="space-y-2 p-4">
                    <Skeleton className="h-9 w-full" />
                    <Skeleton className="h-9 w-full" />
                </div>
            </ScanPanel>
        );
    }

    const isDirty = draft.enabled !== schedule.enabled || draft.days !== schedule.days || draft.at !== schedule.at || draft.maxDepth !== schedule.maxDepth;
    const disabled = !canEdit || isSaving;
    const update = (patch: Partial<SaveScanScheduleDto>) => setDraft({ ...draft, ...patch });

    const handleSave = async () => {
        if (!/^\d{2}:\d{2}$/.test(draft.at) || draft.days === 0) {
            toast.error(t("scheduleInvalid"));
            return;
        }
        setIsSaving(true);
        try {
            apply(await ScanApi.saveSchedule(draft));
            toast.success(t("scheduleSaved"));
        } catch (err) {
            console.error(err);
            toast.error(getApiErrorMessage(err, t("scheduleSaveError")));
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <ScanPanel
            icon={CalendarClock}
            title={t("scheduleTitle")}
            actions={
                canEdit && (
                    <button type="button" onClick={handleSave} disabled={!isDirty || isSaving} className={primaryButtonClassName}>
                        {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                        {tCommon("save")}
                    </button>
                )
            }
        >
            <ScanRow label={<label htmlFor="scan-schedule-enabled">{t("scheduleEnabled")}</label>}>
                <input
                    id="scan-schedule-enabled"
                    type="checkbox"
                    checked={draft.enabled}
                    onChange={(e) => update({ enabled: e.target.checked })}
                    disabled={disabled}
                    className="h-4 w-4 cursor-pointer accent-[#e3000f] disabled:cursor-not-allowed"
                />
            </ScanRow>
            <ScanRow label={t("scheduleDays")}>
                <div className="flex flex-wrap gap-1" role="group" aria-label={t("scheduleDays")}>
                    {WEEK_ORDER.map((day) => {
                        const on = (draft.days & (1 << day)) !== 0;
                        return (
                            <button
                                key={day}
                                type="button"
                                aria-pressed={on}
                                disabled={disabled}
                                onClick={() => update({ days: draft.days ^ (1 << day) })}
                                className={`h-8 min-w-9 cursor-pointer rounded-md border px-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${
                                    on ? "border-brand-line bg-brand-tint text-brand" : "border-line bg-card text-fg-muted hover:bg-fill"
                                }`}
                            >
                                {t(`day.${day}`)}
                            </button>
                        );
                    })}
                </div>
            </ScanRow>
            <ScanRow label={t("scheduleAt")}>
                <TimePicker24h value={draft.at} onChange={(at) => update({ at })} disabled={disabled} />
            </ScanRow>
            <ScanRow label={t("depth")} hint={t("depthHint")}>
                <input
                    type="number"
                    min={0}
                    value={draft.maxDepth < 0 ? "" : draft.maxDepth}
                    onChange={(e) => update({ maxDepth: e.target.value === "" ? -1 : Number(e.target.value) })}
                    disabled={disabled}
                    aria-label={t("depth")}
                    className={`${fieldClassName} w-24 text-right tabular-nums`}
                />
            </ScanRow>
            <ScanRow label={<Link href="/file-access/servers" className="hover:text-brand hover:underline">{t("scheduleServers")}</Link>} hint={t("scheduleServersHint")}>
                {schedule.servers.length === 0 ? (
                    <span className="text-sm text-fg-subtle">-</span>
                ) : (
                    schedule.servers.map((host) => (
                        <span key={host} className="rounded-md border border-line bg-sunken px-2 py-0.5 text-xs font-medium text-fg-muted">
                            {host}
                        </span>
                    ))
                )}
            </ScanRow>
            <ScanRow label={t("nextRun")}>
                <span className="text-sm tabular-nums text-fg">{schedule.nextRunAt ? formatDateTime(schedule.nextRunAt) : t("scheduleOff")}</span>
            </ScanRow>
        </ScanPanel>
    );
}
