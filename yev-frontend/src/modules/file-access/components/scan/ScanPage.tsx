"use client";

import { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { toast } from "react-toastify";
import { useTranslations } from "next-intl";

import { ScanApi } from "@/modules/file-access/api/file-access.api";
import type { ScanProgressDto, ScanStatusDto } from "@/modules/file-access/types/file-access.dto";
import { FILE_ACCESS_PERMISSIONS } from "@/modules/file-access/lib/rights";
import { useAuth } from "@/modules/auth/context/AuthContext";
import { hasPermission } from "@/modules/auth/lib/permissions";
import { useFetchEffect } from "@/modules/common/hooks/useFetchEffect";
import { usePersistedState } from "@/modules/common/hooks/usePersistedState";
import { Tabs } from "@/components/ui/Tabs";
import ScanStatusCard from "./ScanStatusCard";
import StartScanForm from "./StartScanForm";
import ScanScheduleCard from "./ScanScheduleCard";
import ScanRunList from "./ScanRunList";
import PermissionReport from "./PermissionReport";

const POLL_MS = 3000;

type ScanTab = "scan" | "schedule" | "history" | "report";

export default function ScanPage() {
    const t = useTranslations("FileAccessScan");
    const tCommon = useTranslations("Common");
    const { user } = useAuth();
    const canScan = hasPermission(user, FILE_ACCESS_PERMISSIONS.scan);
    const canEditSchedule = hasPermission(user, FILE_ACCESS_PERMISSIONS.settings);

    const [status, setStatus] = useState<ScanStatusDto | null>(null);
    const [now, setNow] = useState(0);
    const [tick, setTick] = useState(0);
    const [runsVersion, setRunsVersion] = useState(0);
    const wasRunning = useRef(false);
    const [storedTab, setTab] = usePersistedState<ScanTab>("file-access/scan-tab", "history");
    const tabs: { key: ScanTab; label: string }[] = [
        ...(canScan ? [{ key: "scan" as const, label: t("tabScan") }] : []),
        { key: "schedule", label: t("tabSchedule") },
        { key: "history", label: t("tabHistory") },
        { key: "report", label: t("tabReport") },
    ];
    // A stored "scan" tab is unreachable once the user loses Scan.Run.
    const tab = tabs.some((item) => item.key === storedTab) ? storedTab : "history";

    const applyStatus = (next: ScanStatusDto) => {
        if (wasRunning.current && !next.progress.running) {
            setRunsVersion((v) => v + 1);
            if (next.progress.message) (next.progress.errors > 0 ? toast.warning : toast.info)(next.progress.message);
        }
        wasRunning.current = next.progress.running;
        setStatus(next);
        setNow(Date.now());
    };

    const { isLoading } = useFetchEffect(
        () => ScanApi.getStatus(),
        [tick],
        applyStatus,
        t("statusLoadError"),
        // A failed poll is retried on the next tick; only the first load reports it.
        (message) => !wasRunning.current && toast.error(message)
    );

    // Polls only while a scan runs; each tick is scheduled after the previous fetch settles, so requests never overlap.
    const running = status?.progress.running ?? false;
    useEffect(() => {
        if (!running || isLoading) return;
        const id = window.setTimeout(() => setTick((n) => n + 1), POLL_MS);
        return () => window.clearTimeout(id);
    }, [running, isLoading]);

    const handleStarted = (progress: ScanProgressDto) => {
        wasRunning.current = progress.running;
        setStatus((current) => current && { ...current, progress });
        setNow(Date.now());
        setRunsVersion((v) => v + 1);
        setTab("history");
    };

    return (
        <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-lg font-semibold text-fg">{t("title")}</h1>
                <button
                    type="button"
                    onClick={() => {
                        setTick((n) => n + 1);
                        setRunsVersion((v) => v + 1);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-line bg-card px-3 py-1.5 text-xs font-semibold text-fg transition hover:bg-fill"
                >
                    <RefreshCw className="h-3.5 w-3.5" /> {tCommon("refresh")}
                </button>
            </div>

            <ScanStatusCard status={status} now={now} canScan={canScan} onCancelled={() => setTick((n) => n + 1)} />

            <Tabs tabs={tabs} activeKey={tab} onChange={setTab} />

            {tab === "scan" && (
                <div className="max-w-3xl">
                    <StartScanForm running={running} onStarted={handleStarted} />
                </div>
            )}
            {tab === "schedule" && (
                <div className="max-w-3xl">
                    <ScanScheduleCard canEdit={canEditSchedule} />
                </div>
            )}
            {tab === "history" && <ScanRunList version={runsVersion} />}
            {tab === "report" && <PermissionReport />}
        </div>
    );
}
