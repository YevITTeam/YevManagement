"use client";

import { useState } from "react";
import { Loader2, Play, ScanSearch, UserCheck, Users } from "lucide-react";
import { toast } from "react-toastify";
import { useTranslations } from "next-intl";

import { FileServerApi, ScanApi } from "@/modules/file-access/api/file-access.api";
import type { ScanProgressDto } from "@/modules/file-access/types/file-access.dto";
import PasswordField from "@/modules/file-access/components/common/PasswordField";
import { useFetchEffect } from "@/modules/common/hooks/useFetchEffect";
import { getApiErrorMessage } from "@/lib/apiError";
import { MultiSelect, type MultiSelectOption } from "@/components/ui/MultiSelect";
import { ToggleChip, fieldClassName } from "@/components/ui/ListToolbar";
import { ScanPanel, ScanRow, primaryButtonClassName } from "./ScanPanel";

export default function StartScanForm({ running, onStarted }: { running: boolean; onStarted: (progress: ScanProgressDto) => void }) {
    const t = useTranslations("FileAccessScan");
    const [servers, setServers] = useState<MultiSelectOption[]>([]);
    const [serverIds, setServerIds] = useState<number[]>([]);
    const [paths, setPaths] = useState("");
    const [depth, setDepth] = useState("");
    const [directoryOnly, setDirectoryOnly] = useState(false);
    const [useMyAccount, setUseMyAccount] = useState(false);
    const [password, setPassword] = useState("");
    const [isStarting, setIsStarting] = useState(false);

    useFetchEffect(
        () => FileServerApi.getAll(),
        [],
        // Unregistered hosts (id null) are only discovered in folder data and cannot be scan targets.
        (list) => setServers(list.flatMap((s) => (s.id === null ? [] : [{ value: s.id, label: s.host }]))),
        t("serversLoadError"),
        (message) => toast.error(message)
    );

    const handleStart = async () => {
        if (useMyAccount && !password) {
            toast.error(t("passwordRequired"));
            return;
        }
        setIsStarting(true);
        try {
            const progress = await ScanApi.start({
                serverIds: directoryOnly ? [] : serverIds,
                paths: directoryOnly ? [] : paths.split("\n").map((p) => p.trim()).filter(Boolean),
                maxDepth: depth.trim() === "" ? null : Number(depth),
                directoryOnly,
                useMyAccount,
                password: useMyAccount ? password : null,
            });
            setPassword("");
            toast.success(t("started"));
            onStarted(progress);
        } catch (err) {
            console.error(err);
            toast.error(getApiErrorMessage(err, t("startError")));
        } finally {
            setIsStarting(false);
        }
    };

    return (
        <ScanPanel
            icon={ScanSearch}
            title={t("startTitle")}
            actions={
                <button type="button" onClick={handleStart} disabled={running || isStarting} className={primaryButtonClassName}>
                    {isStarting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                    {t("startScan")}
                </button>
            }
        >
            <div className="flex flex-wrap gap-2 px-4 py-2">
                <ToggleChip checked={directoryOnly} onChange={setDirectoryOnly} icon={Users} label={t("directoryOnly")} title={t("directoryOnlyHint")} />
                <ToggleChip checked={useMyAccount} onChange={setUseMyAccount} icon={UserCheck} label={t("useMyAccount")} title={t("useMyAccountHint")} />
            </div>
            {!directoryOnly && (
                <>
                    <ScanRow label={t("servers")}>
                        <div className="w-72">
                            <MultiSelect
                                options={servers}
                                values={serverIds}
                                onChange={setServerIds}
                                placeholder={t("serversPlaceholder")}
                                ariaLabel={t("servers")}
                                triggerClassName={`${fieldClassName} relative w-full pr-9`}
                                compact
                            />
                        </div>
                    </ScanRow>
                    <div className="space-y-1.5 px-4 py-2">
                        <label htmlFor="scan-paths" className="text-sm text-fg" title={t("pathsHint")}>
                            {t("paths")}
                        </label>
                        <textarea
                            id="scan-paths"
                            rows={3}
                            value={paths}
                            onChange={(e) => setPaths(e.target.value)}
                            placeholder={"\\\\server\\share\\folder"}
                            className="w-full rounded-md border border-line bg-card px-2.5 py-2 font-mono text-sm text-fg outline-none transition placeholder:text-fg-subtle focus:border-brand focus:ring-2 focus:ring-brand-ring"
                        />
                    </div>
                    <ScanRow label={t("depth")} hint={t("depthHint")}>
                        <input
                            type="number"
                            min={0}
                            value={depth}
                            onChange={(e) => setDepth(e.target.value)}
                            aria-label={t("depth")}
                            className={`${fieldClassName} w-24 text-right tabular-nums`}
                        />
                    </ScanRow>
                </>
            )}
            {useMyAccount && (
                <div className="px-4 py-2 sm:max-w-xs">
                    <PasswordField id="scan-password" value={password} onChange={setPassword} onEnter={handleStart} />
                </div>
            )}
        </ScanPanel>
    );
}
