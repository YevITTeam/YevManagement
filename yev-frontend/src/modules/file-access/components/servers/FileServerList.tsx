"use client";

import { useState } from "react";
import { Check, KeyRound, Lock, Pencil, Plug, PlugZap, Plus, RefreshCw, Trash2, TriangleAlert, Unplug } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "react-toastify";

import ConfirmDialog from "@/components/common/ConfirmDialog";
import FormDialog from "@/components/common/FormDialog";
import { Badge } from "@/components/ui/Badge";
import { ErrorBar, IconFlag, ListToolbar, SearchField, StatusDot, TableStatusRows, ToggleChip, rowClassName, theadRowClassName } from "@/components/ui/ListToolbar";
import RowActionsMenu, { type RowAction } from "@/components/ui/RowActionsMenu";
import { TableScroll } from "@/components/ui/TableScroll";
import { getApiErrorMessage } from "@/lib/apiError";
import { normalizeText } from "@/lib/normalizeText";
import { useAuth } from "@/modules/auth/context/AuthContext";
import { hasPermission } from "@/modules/auth/lib/permissions";
import { useFetchEffect } from "@/modules/common/hooks/useFetchEffect";
import { formatDateTime } from "@/modules/pc-management/components/usb-log/usb-log-format";
import { FileServerApi } from "@/modules/file-access/api/file-access.api";
import { FILE_ACCESS_PERMISSIONS } from "@/modules/file-access/lib/rights";
import { AgentStatus, type AgentKeyDto, type FileServerDto, type SaveFileServerDto } from "@/modules/file-access/types/file-access.dto";
import AgentKeyDialog from "./AgentKeyDialog";
import FileServerForm from "./FileServerForm";

type AgentFilter = "agent" | "none" | "error";

const COLUMNS = 8;
const ERROR_STATUSES = [AgentStatus.WrongKey, AgentStatus.Unreachable, AgentStatus.Outdated];

const matchesFilter = (row: FileServerDto, filter: AgentFilter | null) => {
    if (filter === "agent") return row.agentStatus !== AgentStatus.None;
    if (filter === "none") return row.agentStatus === AgentStatus.None;
    if (filter === "error") return ERROR_STATUSES.includes(row.agentStatus);
    return true;
};

export default function FileServerList() {
    const t = useTranslations("FileAccessServers");
    const tCommon = useTranslations("Common");
    const { user } = useAuth();
    const canManage = hasPermission(user, FILE_ACCESS_PERMISSIONS.settings);

    const [rows, setRows] = useState<FileServerDto[]>([]);
    const [keyword, setKeyword] = useState("");
    const [filter, setFilter] = useState<AgentFilter | null>(null);

    const [form, setForm] = useState<{ mode: "create" | "edit"; initial: FileServerDto | null } | null>(null);
    const [saving, setSaving] = useState(false);
    const [deleting, setDeleting] = useState<FileServerDto | null>(null);
    const [rekeying, setRekeying] = useState<FileServerDto | null>(null);
    const [rekeyValue, setRekeyValue] = useState("");
    const [checkingId, setCheckingId] = useState<number | null>(null);
    const [issuedKey, setIssuedKey] = useState<AgentKeyDto | null>(null);

    const { isLoading, error, refetch } = useFetchEffect(() => FileServerApi.getAll(), [], setRows, t("loadError"), (message) => toast.error(message));

    const query = normalizeText(keyword.trim());
    const visible = rows.filter((row) => matchesFilter(row, filter) && (!query || normalizeText(`${row.host} ${row.note ?? ""}`).includes(query)));

    const agentCell = (row: FileServerDto) => {
        const label = {
            [AgentStatus.None]: t("statusNone"),
            [AgentStatus.Online]: t("statusOnline"),
            [AgentStatus.Outdated]: t("statusOutdated"),
            [AgentStatus.WrongKey]: t("statusWrongKey"),
            [AgentStatus.Unreachable]: t("statusUnreachable"),
        }[row.agentStatus];
        const indicator =
            row.agentStatus === AgentStatus.Outdated ? (
                <IconFlag icon={TriangleAlert} tone="warning" label={t("statusOutdatedTitle")} />
            ) : (
                <StatusDot tone={row.agentStatus === AgentStatus.Online ? "online" : row.agentStatus === AgentStatus.None ? "idle" : "offline"} label={label} />
            );
        return { indicator, label };
    };

    const handleCheck = async (row: FileServerDto) => {
        if (row.id === null) return;
        setCheckingId(row.id);
        try {
            const updated = await FileServerApi.check(row.id);
            setRows((current) => current.map((item) => (item.id === updated.id ? updated : item)));
            const { label } = agentCell(updated);
            if (updated.agentStatus === AgentStatus.Online) toast.success(`${updated.host}: ${label}`);
            else toast.warning(`${updated.host}: ${label}`);
        } catch (err) {
            console.error(err);
            toast.error(getApiErrorMessage(err, t("checkError")));
        } finally {
            setCheckingId(null);
        }
    };

    const handleSubmit = async (values: SaveFileServerDto) => {
        if (!form) return;
        setSaving(true);
        try {
            const id = form.initial?.id;
            const res = form.mode === "edit" && id != null ? await FileServerApi.update(id, values) : await FileServerApi.create(values);
            toast.success(t("saveSuccess"));
            setForm(null);
            if (res.agentKey) setIssuedKey(res.agentKey);
            await refetch();
        } catch (err) {
            console.error(err);
            toast.error(getApiErrorMessage(err, t("saveError")));
        } finally {
            setSaving(false);
        }
    };

    const handleRekey = async () => {
        if (rekeying?.id == null) return;
        setSaving(true);
        try {
            const res = await FileServerApi.setAgentKey(rekeying.id, rekeyValue.trim() || null);
            toast.success(t("keySaved"));
            setRekeying(null);
            setRekeyValue("");
            setIssuedKey(res);
            await refetch();
        } catch (err) {
            console.error(err);
            toast.error(getApiErrorMessage(err, t("saveError")));
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async () => {
        if (deleting?.id == null) return;
        setSaving(true);
        try {
            await FileServerApi.remove(deleting.id);
            toast.success(t("deleteSuccess"));
            setDeleting(null);
            await refetch();
        } catch (err) {
            console.error(err);
            toast.error(getApiErrorMessage(err, t("deleteError")));
        } finally {
            setSaving(false);
        }
    };

    const rowActions = (row: FileServerDto): RowAction[] => {
        if (row.id === null) return canManage ? [{ label: t("register"), icon: Plus, onClick: () => setForm({ mode: "create", initial: row }) }] : [];
        const actions: RowAction[] = [];
        if (row.agentUrl) actions.push({ label: t("checkNow"), icon: PlugZap, onClick: () => handleCheck(row), disabled: checkingId !== null });
        if (canManage) {
            actions.push({ label: tCommon("edit"), icon: Pencil, onClick: () => setForm({ mode: "edit", initial: row }) });
            if (row.agentUrl) actions.push({ label: t("rekey"), icon: KeyRound, onClick: () => { setRekeyValue(""); setRekeying(row); } });
            actions.push({ label: tCommon("delete"), icon: Trash2, variant: "danger", onClick: () => setDeleting(row) });
        }
        return actions;
    };

    const toggleFilter = (value: AgentFilter) => (checked: boolean) => setFilter(checked ? value : null);

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-lg font-semibold text-fg">{t("title")}</h1>
                <div className="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        onClick={() => refetch()}
                        disabled={isLoading}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-card px-3 py-1.5 text-xs font-semibold text-fg transition hover:bg-fill disabled:opacity-50"
                    >
                        <RefreshCw className="h-3.5 w-3.5" /> {tCommon("refresh")}
                    </button>
                    {canManage && (
                        <button
                            type="button"
                            onClick={() => setForm({ mode: "create", initial: null })}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#e3000f] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#b40009]"
                        >
                            <Plus className="h-3.5 w-3.5" /> {t("add")}
                        </button>
                    )}
                </div>
            </div>

            <section className="overflow-hidden rounded-xl border border-line bg-card shadow-sm">
                <ListToolbar>
                    <SearchField value={keyword} onChange={setKeyword} onEnter={() => undefined} placeholder={t("searchPlaceholder")} />
                    <ToggleChip checked={filter === "agent"} onChange={toggleFilter("agent")} icon={Plug} label={t("filterAgent")} />
                    <ToggleChip checked={filter === "none"} onChange={toggleFilter("none")} icon={Unplug} label={t("filterNoAgent")} />
                    <ToggleChip checked={filter === "error"} onChange={toggleFilter("error")} icon={TriangleAlert} label={t("filterError")} title={t("filterErrorTitle")} />
                </ListToolbar>

                <ErrorBar message={error} />

                <TableScroll className="relative">
                    <table className="min-w-full border-collapse text-left text-sm">
                        <thead>
                            <tr className={theadRowClassName}>
                                <th className="px-3 py-2">{t("host")}</th>
                                <th className="px-3 py-2">{t("agent")}</th>
                                <th className="px-3 py-2">{t("version")}</th>
                                <th className="hidden px-3 py-2 md:table-cell">{t("checkedAt")}</th>
                                <th className="px-3 py-2 text-right">Share</th>
                                <th className="px-3 py-2 text-right">{t("folders")}</th>
                                <th className="px-3 py-2 text-center" title={t("scanEnabledTitle")}>{t("scanEnabled")}</th>
                                <th className="sticky right-0 w-10 bg-inherit px-2 py-2"><span className="sr-only">{tCommon("actions")}</span></th>
                            </tr>
                        </thead>
                        <tbody>
                            <TableStatusRows loading={isLoading} empty={visible.length === 0} columns={COLUMNS} />
                            {visible.map((row) => {
                                const { indicator, label } = agentCell(row);
                                const actions = rowActions(row);
                                return (
                                    <tr key={row.id ?? row.host} className={`${rowClassName} bg-card`}>
                                        <td className="px-3 py-2">
                                            <div className="flex items-center gap-2">
                                                <span className="whitespace-nowrap font-semibold text-fg">{row.host}</span>
                                                {row.id === null && <Badge variant="neutral">{t("unregistered")}</Badge>}
                                            </div>
                                            {row.note && <div className="text-xs text-fg-muted">{row.note}</div>}
                                        </td>
                                        <td className="px-3 py-2" title={row.agentUrl ?? undefined}>
                                            <div className="flex items-center gap-1.5 whitespace-nowrap">
                                                {indicator}
                                                <span className={row.agentStatus === AgentStatus.None ? "text-fg-subtle" : "text-fg"}>{label}</span>
                                                {checkingId !== null && checkingId === row.id && <RefreshCw className="h-3.5 w-3.5 animate-spin text-fg-subtle" />}
                                            </div>
                                        </td>
                                        <td className="px-3 py-2">
                                            <div className="flex items-center gap-1.5 whitespace-nowrap tabular-nums text-fg-muted">
                                                {row.agentVersion || "-"}
                                                {row.agentSupportsHmac && <IconFlag icon={Lock} tone="neutral" label={t("hmac")} />}
                                            </div>
                                        </td>
                                        <td className="hidden whitespace-nowrap px-3 py-2 tabular-nums text-fg-muted md:table-cell">{formatDateTime(row.agentCheckedAt)}</td>
                                        <td className="px-3 py-2 text-right tabular-nums text-fg">{row.shareCount.toLocaleString("vi-VN")}</td>
                                        <td className="px-3 py-2 text-right tabular-nums text-fg">{row.folderCount.toLocaleString("vi-VN")}</td>
                                        <td className="px-3 py-2 text-center">
                                            {row.scanEnabled ? (
                                                <Check role="img" aria-label={t("scanEnabled")} className="inline h-4 w-4 text-emerald-600" />
                                            ) : (
                                                <span className="text-fg-subtle">-</span>
                                            )}
                                        </td>
                                        <td className="sticky right-0 w-10 bg-inherit px-2 py-2 text-right">{actions.length > 0 && <RowActionsMenu actions={actions} />}</td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </TableScroll>
            </section>

            <FileServerForm
                isOpen={form !== null}
                mode={form?.mode ?? "create"}
                initial={form?.initial ?? null}
                loading={saving}
                onClose={() => !saving && setForm(null)}
                onSubmit={handleSubmit}
            />

            <FormDialog
                isOpen={rekeying !== null}
                title={t("rekeyTitle", { host: rekeying?.host ?? "" })}
                onClose={() => !saving && setRekeying(null)}
                onSubmit={handleRekey}
                loading={saving}
                submitLabel={t("rekey")}
                cancelLabel={tCommon("cancel")}
            >
                <label className="block" title={t("rekeyKeyTitle")}>
                    <span className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.15em] text-fg-muted">{t("key")}</span>
                    <input
                        value={rekeyValue}
                        onChange={(event) => setRekeyValue(event.target.value)}
                        placeholder={t("agentKeyCreatePlaceholder")}
                        autoComplete="off"
                        spellCheck={false}
                        className="h-10 w-full rounded-lg border border-line bg-card px-3 font-mono text-sm text-fg outline-none transition placeholder:text-fg-subtle focus:border-brand focus:ring-2 focus:ring-brand-ring"
                    />
                </label>
            </FormDialog>

            <ConfirmDialog
                isOpen={deleting !== null}
                title={t("deleteTitle")}
                message={t.rich("deleteMessage", { host: deleting?.host ?? "", b: (chunks) => <strong>{chunks}</strong> })}
                approveLabel={tCommon("delete")}
                deniedLabel={tCommon("cancel")}
                loading={saving}
                onApprove={handleDelete}
                onDenied={() => {
                    if (!saving) setDeleting(null);
                }}
            />

            <AgentKeyDialog agentKey={issuedKey} onClose={() => setIssuedKey(null)} />
        </div>
    );
}
