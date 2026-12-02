"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "react-toastify";
import { CheckCircle2, ChevronDown, ChevronUp, Loader2, ShieldCheck, X, XCircle } from "lucide-react";

import { Link } from "@/navigation";
import { JobApi } from "@/modules/file-access/api/file-access.api";
import { JOB_STARTED, announceJobFinished } from "@/modules/file-access/lib/jobEvents";
import { usePersistedState } from "@/modules/common/hooks/usePersistedState";
import { formatDuration } from "@/modules/file-access/components/scan/ScanRunList";
import { JobKind, JobStatus, type JobDto } from "@/modules/file-access/types/file-access.dto";

const POLL_MS = 3000;
const MAX_SHOWN = 6;

// Long changes run on the server for minutes; this keeps them in view on every screen of the area.
export default function JobsTray() {
    const t = useTranslations("FileAccessJobs");
    const [jobs, setJobs] = useState<JobDto[]>([]);
    const [dismissed, setDismissed] = usePersistedState<string[]>("file-access/dismissed-jobs", []);
    const [collapsed, setCollapsed] = useState(false);
    const [tick, setTick] = useState(0);
    const [now, setNow] = useState(0);
    // Status last seen per job; undefined on the first load, so jobs that ended earlier do not toast again.
    const seen = useRef<Map<string, JobStatus> | null>(null);

    useEffect(() => {
        let cancelled = false;
        JobApi.getMine()
            .then((list) => {
                if (cancelled) return;
                const previous = seen.current;
                for (const job of list) {
                    if (previous?.get(job.id) !== JobStatus.Running || job.status === JobStatus.Running) continue;
                    if (job.status === JobStatus.Succeeded) toast.success(job.message);
                    else toast.error(job.message);
                    announceJobFinished(job);
                }
                seen.current = new Map(list.map((job) => [job.id, job.status]));
                setJobs(list);
                setNow(Date.now());
            })
            .catch((err) => console.error(err));
        return () => {
            cancelled = true;
        };
    }, [tick]);

    // Polls only while something runs; a new job wakes it through the event.
    const running = jobs.some((job) => job.status === JobStatus.Running);
    useEffect(() => {
        if (!running) return;
        const id = window.setTimeout(() => setTick((n) => n + 1), POLL_MS);
        return () => window.clearTimeout(id);
    }, [running, tick]);

    useEffect(() => {
        const onStarted = () => {
            setCollapsed(false);
            setTick((n) => n + 1);
        };
        window.addEventListener(JOB_STARTED, onStarted);
        return () => window.removeEventListener(JOB_STARTED, onStarted);
    }, []);

    // A removed folder has nothing left to open, so its path is plain text.
    const target = (job: JobDto) => {
        const className = "block truncate text-xs text-fg-muted hover:text-brand";
        if (job.group) {
            return (
                <Link href={{ pathname: "/file-access/groups", query: { sam: job.group } }} prefetch={false} className={className}>
                    {job.group}
                </Link>
            );
        }
        if (job.folderId === null || job.kind === JobKind.Remove) return <span className="block truncate text-xs text-fg-muted" title={job.path ?? undefined}>{job.path}</span>;
        return (
            <Link href={{ pathname: "/file-access", query: { folder: String(job.folderId) } }} prefetch={false} title={job.path ?? undefined} className={className}>
                {job.path}
            </Link>
        );
    };

    const shown = jobs.filter((job) => job.status === JobStatus.Running || !dismissed.includes(job.id)).slice(0, MAX_SHOWN);
    if (shown.length === 0) return null;

    const runningCount = shown.filter((job) => job.status === JobStatus.Running).length;
    // Ids of jobs the server no longer keeps are dropped so the stored list stays small.
    const dismiss = (ids: string[]) => setDismissed((current) => [...current, ...ids].filter((id) => jobs.some((job) => job.id === id)));

    return (
        <section className="print:hidden fixed bottom-4 right-4 z-50 w-[22rem] max-w-[calc(100vw-2rem)] rounded-xl border border-line bg-card shadow-lg motion-safe:animate-pop-in">
            <header className="flex items-center gap-2 border-b border-line px-3 py-2">
                {runningCount > 0 ? <Loader2 className="h-4 w-4 animate-spin text-brand" /> : <ShieldCheck className="h-4 w-4 text-fg-muted" />}
                <h2 className="flex-1 truncate text-sm font-semibold text-fg">
                    {runningCount > 0 ? t("running", { count: runningCount }) : t("title")}
                </h2>
                {shown.length > runningCount && (
                    <button
                        type="button"
                        onClick={() => dismiss(shown.filter((job) => job.status !== JobStatus.Running).map((job) => job.id))}
                        className="cursor-pointer rounded-md px-2 py-1 text-xs font-medium text-fg-muted transition hover:bg-fill hover:text-fg"
                    >
                        {t("clear")}
                    </button>
                )}
                <button
                    type="button"
                    onClick={() => setCollapsed((c) => !c)}
                    aria-label={collapsed ? t("expand") : t("collapse")}
                    className="cursor-pointer rounded-md p-1 text-fg-muted transition hover:bg-fill hover:text-fg"
                >
                    {collapsed ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                </button>
            </header>
            {!collapsed && (
                <ul className="max-h-80 divide-y divide-line-soft overflow-y-auto">
                    {shown.map((job) => {
                        const isRunning = job.status === JobStatus.Running;
                        const failed = job.status === JobStatus.Failed;
                        return (
                            <li key={job.id} className="flex gap-2.5 px-3 py-2.5">
                                <span className="pt-0.5">
                                    {isRunning ? (
                                        <Loader2 className="h-4 w-4 animate-spin text-brand" />
                                    ) : failed ? (
                                        <XCircle className="h-4 w-4 text-danger" />
                                    ) : (
                                        <CheckCircle2 className="h-4 w-4 text-ok" />
                                    )}
                                </span>
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-baseline gap-2">
                                        <span className="min-w-0 flex-1 truncate text-sm font-medium text-fg" title={job.title}>
                                            {job.title}
                                        </span>
                                        <span className="shrink-0 text-xs tabular-nums text-fg-subtle">
                                            {formatDuration(job.startedAt, job.finishedAt ?? now)}
                                        </span>
                                    </div>
                                    {target(job)}
                                    {!isRunning && job.message && <p className={`mt-0.5 text-xs ${failed ? "text-danger" : "text-fg-muted"}`}>{job.message}</p>}
                                </div>
                                {!isRunning && (
                                    <button
                                        type="button"
                                        onClick={() => dismiss([job.id])}
                                        aria-label={t("dismiss")}
                                        className="h-6 w-6 shrink-0 cursor-pointer rounded-md text-fg-subtle transition hover:bg-fill hover:text-fg"
                                    >
                                        <X className="mx-auto h-3.5 w-3.5" />
                                    </button>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
    );
}
