"use client";

import { useState } from "react";
import { ArrowLeft, History, Monitor, PowerOff, Trash2, Undo2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "react-toastify";

import ConfirmDialog from "@/components/common/ConfirmDialog";
import { Badge } from "@/components/ui/Badge";
import { Pagination } from "@/components/ui/Pagination";
import { Skeleton } from "@/components/ui/Skeleton";
import { getApiErrorMessage } from "@/lib/apiError";
import { useAuth } from "@/modules/auth/context/AuthContext";
import { hasPermission } from "@/modules/auth/lib/permissions";
import { useFetchEffect } from "@/modules/common/hooks/useFetchEffect";
import { UsbLogApi } from "@/modules/pc-management/api/usb-log.api";
import type { UsbAgentEventDto, UsbAgentInfoDto } from "@/modules/pc-management/types/usb-log.dto";
import { Link, useRouter } from "@/navigation";
import { IconButton } from "@/components/ui/ListToolbar";
import UsbMachineUsbList from "./UsbMachineUsbList";
import { AGENT_EVENT_META, formatDateTime } from "./usb-log-format";

interface UsbMachineDetailProps {
    machineName: string;
    deviceId?: number;
    // Agent list row; without it the event log still shows but the PC can't be removed from the list.
    agentId?: number;
    // Tab the machine was opened from (?tab=), so Back returns there.
    backTab?: string;
}

// The API already caps the log at 100 events, so paging stays client-side.
const PAGE_SIZE = 10;

const headerIconClassName = "flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-line bg-card text-fg-muted transition hover:bg-fill hover:text-fg";

export default function UsbMachineDetail({ machineName, deviceId, agentId, backTab }: UsbMachineDetailProps) {
    const t = useTranslations("usbLog");
    return (
        <div className="space-y-3">
            <div className="flex items-center gap-3">
                <Link href={{ pathname: "/pc/usb-log", query: backTab ? { tab: backTab } : {} }} prefetch={false} title={t("machineDetail.back")} aria-label={t("machineDetail.back")} className={headerIconClassName}>
                    <ArrowLeft className="h-4 w-4" />
                </Link>
                <div className="min-w-0 flex-1">
                    <p className="text-xs text-fg-muted">{t("machineDetail.title")}</p>
                    <h1 className="break-all text-lg font-semibold leading-tight text-fg">{machineName}</h1>
                </div>
                {deviceId && (
                    <Link
                        href={{ pathname: "/pc/devices", query: { id: String(deviceId) } }}
                        prefetch={false}
                        title={t("machineDetail.viewDevice")}
                        aria-label={t("machineDetail.viewDevice")}
                        className={headerIconClassName}
                    >
                        <Monitor className="h-4 w-4" />
                    </Link>
                )}
            </div>

            <UsbMachineUsbList machineName={machineName} deviceId={deviceId} />
            <UsbAgentLog machineName={machineName} agentId={agentId} />
        </div>
    );
}

// Agent lifecycle events of the PC (latest 100), remote uninstall and removal from the agent list.
function UsbAgentLog({ machineName, agentId }: { machineName: string; agentId?: number }) {
    const t = useTranslations("usbLog");
    const router = useRouter();
    const { user } = useAuth();
    const canEdit = hasPermission(user, "Asset.UsbLog.Approve");
    const [events, setEvents] = useState<UsbAgentEventDto[] | null>(null);
    const [agent, setAgent] = useState<UsbAgentInfoDto | null>(null);
    const [deleting, setDeleting] = useState(false);
    const [uninstalling, setUninstalling] = useState(false);
    const [busy, setBusy] = useState(false);
    const [pageIndex, setPageIndex] = useState(1);
    const [pageSize, setPageSize] = useState(PAGE_SIZE);

    useFetchEffect(
        () => UsbLogApi.getAgentEvents(machineName),
        [machineName],
        setEvents,
        t("agents.eventsLoadError"),
        (message) => {
            setEvents([]);
            toast.error(message);
        }
    );

    useFetchEffect(
        () => (canEdit && agentId ? UsbLogApi.getAgent(agentId) : Promise.resolve(null)),
        [agentId, canEdit],
        setAgent,
        t("agents.eventsLoadError")
    );

    const runUninstall = async (cancel: boolean) => {
        if (!agentId) return;
        setBusy(true);
        try {
            setAgent(cancel ? await UsbLogApi.cancelUninstall(agentId) : await UsbLogApi.requestUninstall(agentId));
            setUninstalling(false);
            toast.success(t(cancel ? "agents.uninstallCancelSuccess" : "agents.uninstallSuccess"));
        } catch (err) {
            console.error(err);
            toast.error(getApiErrorMessage(err, t(cancel ? "agents.uninstallCancelFailed" : "agents.uninstallFailed")));
        } finally {
            setBusy(false);
        }
    };

    const handleDelete = async () => {
        if (!agentId) return;
        setBusy(true);
        try {
            await UsbLogApi.deleteAgent(agentId);
            toast.success(t("agents.deleteSuccess"));
            router.push("/pc/usb-log");
        } catch (err) {
            console.error(err);
            toast.error(getApiErrorMessage(err, t("agents.deleteFailed")));
        } finally {
            setBusy(false);
        }
    };

    return (
        <section className="overflow-hidden rounded-xl border border-line bg-card shadow-sm">
            <div className="flex items-center gap-2 border-b border-line px-3 py-2">
                <History className="h-4 w-4 text-fg-muted" />
                <h2 className="flex-1 text-sm font-semibold text-fg">{t("agents.logTitle")}</h2>
                {agent?.uninstallRequestedAt ? (
                    <>
                        <span title={t("agents.uninstallPendingTitle", { by: agent.uninstallRequestedBy ?? "-", at: formatDateTime(agent.uninstallRequestedAt) })}>
                            <Badge variant="warning">{t("agents.uninstallPending")}</Badge>
                        </span>
                        <IconButton icon={Undo2} label={t("agents.uninstallCancelAria")} size="sm" disabled={busy} onClick={() => runUninstall(true)} />
                    </>
                ) : (
                    agent && (
                        <IconButton
                            icon={PowerOff}
                            label={t("agents.uninstallAria")}
                            title={agent.supportsRemoteUninstall ? undefined : t("agents.uninstallUnsupported", { version: agent.agentVersion ?? "-" })}
                            size="sm"
                            variant="danger"
                            disabled={!agent.supportsRemoteUninstall}
                            onClick={() => setUninstalling(true)}
                        />
                    )
                )}
                {canEdit && agentId && (
                    <IconButton icon={Trash2} label={t("agents.removeMachineAria", { machine: machineName })} size="sm" variant="danger" onClick={() => setDeleting(true)} />
                )}
            </div>
            <div className="px-3 py-2">
                {events === null ? (
                    <Skeleton className="h-12 w-full max-w-xl" />
                ) : events.length === 0 ? (
                    <p className="py-1 text-sm text-fg-subtle">{t("agents.noEvents")}</p>
                ) : (
                    <ol className="divide-y divide-line-soft">
                        {events.slice((pageIndex - 1) * pageSize, pageIndex * pageSize).map((ev, index) => (
                            <li key={index} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 py-1 text-sm">
                                <span className="w-28 shrink-0 whitespace-nowrap text-xs tabular-nums text-fg-muted">{formatDateTime(ev.occurredAt)}</span>
                                <span className="w-28 shrink-0">
                                    <Badge variant={AGENT_EVENT_META[ev.eventType]?.variant ?? "neutral"}>
                                        {AGENT_EVENT_META[ev.eventType] ? t(`agentEvent.${AGENT_EVENT_META[ev.eventType].key}`) : ev.eventType}
                                    </Badge>
                                </span>
                                {ev.detail && <span className="break-all text-fg">{ev.detail}</span>}
                                {ev.actor && <span className="text-xs text-fg-subtle">{ev.actor}</span>}
                            </li>
                        ))}
                    </ol>
                )}
            </div>
            {events && events.length > PAGE_SIZE && (
                <Pagination
                    pageSize={pageSize}
                    onPageSizeChange={setPageSize}
                    pageIndex={pageIndex}
                    totalPages={Math.ceil(events.length / pageSize)}
                    onPageChange={setPageIndex}
                    summary={t("agents.shownEvents", { shown: Math.min(pageSize, events.length - (pageIndex - 1) * pageSize), total: events.length })}
                />
            )}

            <ConfirmDialog
                isOpen={deleting}
                title={t("agents.deleteTitle")}
                message={t("agents.deleteMessage", { machine: machineName })}
                onApprove={handleDelete}
                onDenied={() => setDeleting(false)}
                approveLabel={t("common.delete")}
                deniedLabel={t("common.cancel")}
                loading={busy}
            />
            <ConfirmDialog
                isOpen={uninstalling}
                title={t("agents.uninstallTitle")}
                message={t("agents.uninstallMessage", { machine: machineName })}
                onApprove={() => runUninstall(false)}
                onDenied={() => setUninstalling(false)}
                approveLabel={t("agents.uninstallConfirm")}
                deniedLabel={t("common.cancel")}
                loading={busy}
            />
        </section>
    );
}
