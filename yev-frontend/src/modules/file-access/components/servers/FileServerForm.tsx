"use client";

import { useState } from "react";
import { CalendarClock, X } from "lucide-react";
import { useTranslations } from "next-intl";

import { RequiredMark } from "@/components/ui/RequiredMark";
import { ToggleChip } from "@/components/ui/ListToolbar";
import { useDialogReset } from "@/modules/common/hooks/useDialogReset";
import type { FileServerDto, SaveFileServerDto } from "@/modules/file-access/types/file-access.dto";

interface FileServerFormProps {
    isOpen: boolean;
    mode: "create" | "edit";
    /** On create, a scanned-but-unregistered row prefills the host. */
    initial: FileServerDto | null;
    loading: boolean;
    onClose: () => void;
    onSubmit: (values: SaveFileServerDto) => void;
}

const emptyValues: SaveFileServerDto = { host: "", note: "", scanEnabled: true, agentUrl: "", agentKey: "" };

const labelClassName = "mb-1.5 block text-xs font-semibold uppercase tracking-[0.15em] text-fg-muted";
const inputClassName =
    "h-10 w-full rounded-lg border border-line bg-card px-3 text-sm text-fg outline-none transition placeholder:text-fg-subtle focus:border-brand focus:ring-2 focus:ring-brand-ring disabled:cursor-not-allowed disabled:bg-sunken";

const clean = (value: string | null) => value?.trim() || null;

export default function FileServerForm({ isOpen, mode, initial, loading, onClose, onSubmit }: FileServerFormProps) {
    const t = useTranslations("FileAccessServers");
    const tCommon = useTranslations("Common");
    const [values, setValues] = useState<SaveFileServerDto>(emptyValues);

    useDialogReset(isOpen, initial, (current) => {
        setValues(
            current
                ? {
                      host: current.host,
                      note: current.note ?? "",
                      scanEnabled: current.id === null ? true : current.scanEnabled,
                      agentUrl: current.agentUrl ?? "",
                      agentKey: "",
                  }
                : emptyValues
        );
    });

    if (!isOpen) return null;

    const set = (patch: Partial<SaveFileServerDto>) => setValues((current) => ({ ...current, ...patch }));
    const hasUrl = Boolean(values.agentUrl?.trim());

    const handleSubmit = (event: React.FormEvent) => {
        event.preventDefault();
        if (!values.host.trim()) return;
        const agentUrl = clean(values.agentUrl);
        onSubmit({ host: values.host.trim(), note: clean(values.note), scanEnabled: values.scanEnabled, agentUrl, agentKey: agentUrl ? clean(values.agentKey) : null });
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center motion-safe:dialog-in">
            <div className="fixed inset-0 bg-black/40 dark:bg-black/60" onClick={() => !loading && onClose()} />

            <div role="dialog" aria-modal="true" aria-labelledby="file-server-form-title" className="z-60 mx-4 max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl border border-line bg-card p-6 shadow-xl">
                <div className="mb-4 flex items-center justify-between border-b border-line pb-4">
                    <h3 id="file-server-form-title" className="text-lg font-semibold text-fg">
                        {mode === "create" ? t("createTitle") : t("editTitle")}
                    </h3>
                    <button type="button" onClick={() => !loading && onClose()} aria-label={tCommon("close")} className="cursor-pointer text-fg-muted transition hover:text-fg">
                        <X className="h-5 w-5" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                    <label className="block">
                        <span className={labelClassName}>
                            {t("host")}
                            <RequiredMark />
                        </span>
                        <input
                            value={values.host}
                            onChange={(event) => set({ host: event.target.value })}
                            placeholder="10.45.1.5"
                            readOnly={mode === "edit"}
                            disabled={loading}
                            autoFocus={mode === "create" && !values.host}
                            required
                            className={`${inputClassName} read-only:bg-sunken read-only:text-fg-muted`}
                        />
                    </label>

                    <label className="block">
                        <span className={labelClassName}>{t("note")}</span>
                        <input value={values.note ?? ""} onChange={(event) => set({ note: event.target.value })} disabled={loading} className={inputClassName} />
                    </label>

                    <ToggleChip
                        checked={values.scanEnabled}
                        onChange={(scanEnabled) => set({ scanEnabled })}
                        icon={CalendarClock}
                        label={t("scanEnabled")}
                        title={t("scanEnabledTitle")}
                        disabled={loading}
                    />

                    <label className="block">
                        <span className={labelClassName} title={t("agentUrlTitle")}>
                            {t("agentUrl")}
                        </span>
                        <input
                            value={values.agentUrl ?? ""}
                            onChange={(event) => set({ agentUrl: event.target.value })}
                            placeholder="http://10.45.1.5:5390"
                            disabled={loading}
                            className={inputClassName}
                        />
                    </label>

                    <label className="block">
                        <span className={labelClassName} title={mode === "create" ? t("agentKeyCreateTitle") : t("agentKeyEditTitle")}>
                            {t("key")}
                        </span>
                        <input
                            value={values.agentKey ?? ""}
                            onChange={(event) => set({ agentKey: event.target.value })}
                            title={mode === "create" ? t("agentKeyCreateTitle") : t("agentKeyEditTitle")}
                            placeholder={mode === "create" ? t("agentKeyCreatePlaceholder") : t("agentKeyEditPlaceholder")}
                            disabled={loading || !hasUrl}
                            autoComplete="off"
                            spellCheck={false}
                            className={`${inputClassName} font-mono`}
                        />
                    </label>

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
                            className="cursor-pointer rounded-lg bg-[#e3000f] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#b40009] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {tCommon("save")}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
