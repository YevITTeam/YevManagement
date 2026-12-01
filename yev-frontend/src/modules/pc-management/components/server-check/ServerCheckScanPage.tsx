"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "react-toastify";
import { Building2, CheckCircle2, Circle, Loader2, QrCode, ShieldAlert, Wifi, XCircle } from "lucide-react";

import { ServerCheckApi } from "@/modules/pc-management/api/server-check.api";
import { ServerCheckAssignmentApi } from "@/modules/pc-management/api/server-check-assignment.api";
import type { ServerCheckAssignmentDto, ServerCheckSessionDto } from "@/modules/pc-management/types/server-check.dto";
import { useFetchEffect } from "@/modules/common/hooks/useFetchEffect";
import { getApiErrorMessage } from "@/lib/apiError";
import ServerCheckEndSessionDialog from "./ServerCheckEndSessionDialog";

const CATEGORY_ORDER = [0, 1, 2, 3] as const;

export default function ServerCheckScanPage() {
    const t = useTranslations("Asset.ServerCheck");

    const [assignment, setAssignment] = useState<ServerCheckAssignmentDto | null>(null);
    const [session, setSession] = useState<ServerCheckSessionDto | null>(null);
    const [starting, setStarting] = useState(false);
    const [scanValue, setScanValue] = useState("");
    const [scanning, setScanning] = useState(false);
    const [lastResult, setLastResult] = useState<{ text: string; ok: boolean } | null>(null);
    const [endDialogOpen, setEndDialogOpen] = useState(false);

    const inputRef = useRef<HTMLInputElement>(null);

    // Branch comes from the admin assignment (scanners can't pick, too error-prone); unassigned users are blocked.
    const { isLoading, error } = useFetchEffect(
        async () => {
            const mine = await ServerCheckAssignmentApi.getMine();
            if (!mine) return { assignment: null, session: null };
            const today = await ServerCheckApi.getToday();
            return { assignment: mine, session: today };
        },
        [],
        (result) => {
            setAssignment(result.assignment);
            setSession(result.session);
        },
        t("loadTodayError"),
        (message) => toast.error(message)
    );

    useEffect(() => {
        if (session && session.status === 0) {
            inputRef.current?.focus();
        }
    }, [session]);

    const handleStart = async () => {
        setStarting(true);
        try {
            const result = await ServerCheckApi.start();
            setSession(result);
            toast.success(t("startSuccess"));
        } catch (err) {
            console.error(err);
            toast.error(getApiErrorMessage(err, t("startError")));
        } finally {
            setStarting(false);
        }
    };

    const handleScanSubmit = async (event: React.FormEvent) => {
        event.preventDefault();
        const code = scanValue.trim();
        if (!session || !code || scanning) return;

        setScanValue("");
        setScanning(true);
        try {
            const result = await ServerCheckApi.scan(session.id, code);
            setLastResult({ text: `${result.deviceCode} - ${result.deviceName}`, ok: true });
            const refreshed = await ServerCheckApi.getById(session.id);
            setSession(refreshed);
        } catch (err) {
            console.error(err);
            setLastResult({ text: getApiErrorMessage(err, t("scanError")), ok: false });
        } finally {
            setScanning(false);
            inputRef.current?.focus();
        }
    };

    const handleEnded = (updated: ServerCheckSessionDto) => {
        setSession(updated);
        setEndDialogOpen(false);
        toast.success(t("endSuccess"));
    };

    if (isLoading) {
        return (
            <div className="flex items-center justify-center py-16 text-sm text-fg-muted">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" /> {t("loading")}
            </div>
        );
    }

    if (error) {
        return <div className="rounded-lg border border-brand-line bg-brand-tint px-4 py-3 text-sm text-danger">{error}</div>;
    }

    if (!assignment) {
        return (
            <div className="mx-auto max-w-md space-y-4 py-12 text-center">
                <ShieldAlert className="mx-auto h-12 w-12 text-danger" />
                <h1 className="text-xl font-semibold text-fg">{t("noAssignmentTitle")}</h1>
                <p className="text-sm text-fg-muted">{t("noAssignmentHint")}</p>
            </div>
        );
    }

    const branchBadge = (
        <div className="inline-flex items-center gap-1.5 rounded-full bg-brand-tint px-3 py-1 text-xs font-semibold text-brand">
            <Building2 className="h-3.5 w-3.5" /> {t("assignedBranchLabel")}: {assignment.branchName}
        </div>
    );

    // Today's session not started yet.
    if (!session) {
        return (
            <div className="mx-auto max-w-md space-y-6 py-12 text-center">
                <QrCode className="mx-auto h-12 w-12 text-brand" />
                {branchBadge}
                <div>
                    <h1 className="text-xl font-semibold text-fg">{t("scanTitle")}</h1>
                    <p className="mt-2 text-sm text-fg-muted">{t("notStartedHint")}</p>
                </div>
                <button
                    onClick={handleStart}
                    disabled={starting}
                    className="cursor-pointer rounded-lg bg-[#e3000f] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#b40009] disabled:cursor-not-allowed disabled:opacity-50"
                >
                    {starting ? t("starting") : t("startButton")}
                </button>
            </div>
        );
    }

    // Completed today: locked.
    if (session.status === 1) {
        return (
            <div className="mx-auto max-w-md space-y-4 py-12 text-center">
                <CheckCircle2 className="mx-auto h-12 w-12 text-ok" />
                {branchBadge}
                <h1 className="text-xl font-semibold text-fg">{t("completedTitle")}</h1>
                <p className="text-sm text-fg-muted">
                    {t("completedHint", { scanned: session.scannedCount, total: session.totalCount, by: session.endedBy ?? "" })}
                </p>
            </div>
        );
    }

    // Only iDRAC-type devices are scanned; the rest are pinged by the server when the session ends.
    const scanItems = session.items.filter((item) => item.requiresScan);
    const autoItems = session.items.filter((item) => !item.requiresScan);
    const pendingCount = scanItems.filter((item) => item.status === 0).length;

    return (
        <div className="mx-auto max-w-2xl space-y-6 pb-24">
            <div className="space-y-2">
                {branchBadge}
                <h1 className="text-xl font-semibold text-fg">{t("scanTitle")}</h1>
            </div>

            <form onSubmit={handleScanSubmit} className="space-y-2">
                <input
                    ref={inputRef}
                    value={scanValue}
                    onChange={(event) => setScanValue(event.target.value)}
                    placeholder={t("scanInputPlaceholder")}
                    disabled={scanning}
                    autoFocus
                    className="h-14 w-full rounded-xl border-2 border-brand bg-card px-4 text-lg font-semibold text-fg outline-none transition focus:ring-4 focus:ring-brand-ring disabled:opacity-50"
                />
                {lastResult && (
                    <div
                        className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${lastResult.ok ? "bg-ok-tint text-ok" : "bg-brand-tint text-danger"
                            }`}
                    >
                        {lastResult.ok ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <XCircle className="h-4 w-4 shrink-0" />}
                        {lastResult.text}
                    </div>
                )}
            </form>

            <div className="flex items-center justify-between rounded-lg border border-line bg-sunken px-4 py-3 text-sm">
                <span className="font-semibold text-fg">{t("progressLabel")}</span>
                <span className="font-semibold text-brand">{session.scannedCount}/{session.totalCount}</span>
            </div>

            <div className="space-y-4">
                {CATEGORY_ORDER.map((category) => {
                    const items = scanItems.filter((item) => item.category === category);
                    if (items.length === 0) return null;
                    return (
                        <div key={category} className="overflow-hidden rounded-xl border border-line bg-card">
                            <div className="border-b border-line bg-sunken px-4 py-2 text-xs font-semibold uppercase tracking-[0.15em] text-fg-muted">
                                {items[0].categoryText}
                            </div>
                            <ul className="divide-y divide-line-soft">
                                {items.map((item) => (
                                    <li key={item.id} className="flex items-center justify-between gap-3 px-4 py-3">
                                        <div className="min-w-0">
                                            <div className="truncate text-sm font-semibold text-fg">{item.deviceCode} - {item.deviceName}</div>
                                            {item.scannedAt && (
                                                <div className="text-xs text-fg-subtle">{new Date(item.scannedAt).toLocaleTimeString("vi-VN")}</div>
                                            )}
                                        </div>
                                        {item.status === 1 ? (
                                            <CheckCircle2 className="h-5 w-5 shrink-0 text-ok" />
                                        ) : (
                                            <Circle className="h-5 w-5 shrink-0 text-fg-subtle" />
                                        )}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    );
                })}

                {autoItems.length > 0 && (
                    <div className="overflow-hidden rounded-xl border border-line bg-card">
                        <div className="flex items-center gap-1.5 border-b border-line bg-sunken px-4 py-2 text-xs font-semibold uppercase tracking-[0.15em] text-fg-muted">
                            <Wifi className="h-3.5 w-3.5" /> {t("autoCheckSectionTitle", { count: autoItems.length })}
                        </div>
                        <p className="border-b border-line-soft px-4 py-2 text-xs text-fg-subtle">{t("autoCheckHint")}</p>
                        <ul className="divide-y divide-line-soft">
                            {autoItems.map((item) => (
                                <li key={item.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                                    <span className="truncate text-sm text-fg">{item.deviceCode} - {item.deviceName}</span>
                                    <span className="shrink-0 text-xs text-fg-subtle">{item.categoryText}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}
            </div>

            <div className="fixed inset-x-0 bottom-0 border-t border-line bg-card p-4 shadow-[0_-4px_12px_rgba(0,0,0,0.06)]">
                <div className="mx-auto flex max-w-2xl items-center justify-between gap-3">
                    <span className="text-sm text-fg-muted">
                        {pendingCount > 0 ? t("pendingCountLabel", { count: pendingCount }) : t("allScannedLabel")}
                    </span>
                    <button
                        onClick={() => setEndDialogOpen(true)}
                        className="cursor-pointer rounded-lg bg-[#191c1e] dark:bg-fill-deep px-5 py-2.5 text-sm font-semibold text-white transition hover:opacity-90"
                    >
                        {t("endButton")}
                    </button>
                </div>
            </div>

            <ServerCheckEndSessionDialog
                isOpen={endDialogOpen}
                session={session}
                onClose={() => setEndDialogOpen(false)}
                onEnded={handleEnded}
            />
        </div>
    );
}
