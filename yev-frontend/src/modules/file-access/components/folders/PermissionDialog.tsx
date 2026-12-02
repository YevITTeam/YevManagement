"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "react-toastify";
import FormDialog from "@/components/common/FormDialog";
import { StyledSelect } from "@/components/ui/StyledSelect";
import { getApiErrorMessage } from "@/lib/apiError";
import { FolderApi } from "@/modules/file-access/api/file-access.api";
import PrincipalPicker, { type PickedPrincipal } from "@/modules/file-access/components/common/PrincipalPicker";
import PasswordField from "@/modules/file-access/components/common/PasswordField";
import { APPLIES_NAMES, MODIFY_MASK, PRESETS, READ_EXECUTE_MASK, RIGHTS } from "@/modules/file-access/lib/rights";
import { AppliesTo, type EffectiveRuleDto } from "@/modules/file-access/types/file-access.dto";

export type PermissionDialogMode = "grant" | "change" | "restrict";

const APPLIES_OPTIONS = Object.entries(APPLIES_NAMES).map(([k, label]) => ({ value: Number(k) as AppliesTo, label }));

// Grant, Change and Restrict share one dialog: principal, the rights tick boxes of Advanced Security Settings, "Applies to" and the password.
export default function PermissionDialog({ mode, folderId, entry, onClose, onDone }: {
    mode: PermissionDialogMode;
    folderId: number;
    /** The explicit entry being changed (change mode). */
    entry?: EffectiveRuleDto;
    onClose: () => void;
    onDone: (message: string) => void;
}) {
    const t = useTranslations("FileAccessFolders");
    const tc = useTranslations("Common");
    const [principal, setPrincipal] = useState<PickedPrincipal | null>(null);
    const [mask, setMask] = useState(() => entry?.rightsMask ?? (mode === "restrict" ? MODIFY_MASK : READ_EXECUTE_MASK));
    const [appliesTo, setAppliesTo] = useState<AppliesTo>(() => entry?.appliesTo ?? AppliesTo.ThisFolderSubfoldersFiles);
    const [everyoneCanOpen, setEveryoneCanOpen] = useState(true);
    const [password, setPassword] = useState("");
    const [saving, setSaving] = useState(false);

    const submit = async () => {
        if (mode !== "change" && !principal) return toast.warn(t("choosePrincipal"));
        if (mask === 0) return toast.warn(t("chooseRights"));
        if (!password) return toast.warn(t("enterPassword"));
        setSaving(true);
        try {
            const res = mode === "grant"
                ? await FolderApi.grant(folderId, { principal: principal!.sam, rights: mask, appliesTo, password })
                : mode === "restrict"
                    ? await FolderApi.restrict(folderId, { principal: principal!.sam, rights: mask, appliesTo, everyoneCanOpen, password })
                    : await FolderApi.change(folderId, { entryId: entry!.id, rights: mask, appliesTo, password });
            onDone(res.message);
        } catch (err) {
            console.error(err);
            toast.error(getApiErrorMessage(err, t("changeFailed")));
            setPassword("");
        } finally {
            setSaving(false);
        }
    };

    const title = mode === "grant" ? t("grantTitle") : mode === "restrict" ? t("restrictTitle") : t("changeTitle", { principal: entry?.accountName ?? "" });

    return (
        <FormDialog
            isOpen
            title={title}
            onClose={onClose}
            onSubmit={submit}
            loading={saving}
            submitLabel={saving ? tc("processing") : mode === "grant" ? t("grant") : mode === "restrict" ? t("restrict") : tc("save")}
            cancelLabel={tc("cancel")}
            maxWidthClassName="max-w-2xl"
        >
            {mode !== "change" && (
                <div>
                    <label className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.15em] text-fg-muted">{t("principal")}</label>
                    <PrincipalPicker value={principal} onChange={setPrincipal} autoFocus />
                </div>
            )}
            {mode === "restrict" && (
                <p className="text-xs text-fg-subtle" title={t("restrictHint")}>{t("restrictShort")}</p>
            )}

            <div>
                <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                    {PRESETS.map(([name, value]) => (
                        <button
                            key={name}
                            type="button"
                            onClick={() => setMask(value)}
                            aria-pressed={mask === value}
                            className={`cursor-pointer whitespace-nowrap rounded-md border px-2.5 py-1 text-xs font-semibold transition ${mask === value ? "border-brand-line bg-brand-tint text-brand" : "border-line bg-card text-fg-muted hover:bg-fill"}`}
                        >
                            {name}
                        </button>
                    ))}
                </div>
                <div className="grid gap-x-4 gap-y-1 rounded-lg border border-line p-3 sm:grid-cols-2">
                    {RIGHTS.map(([bit, name]) => (
                        <label key={bit} className="flex cursor-pointer items-center gap-2 text-sm text-fg">
                            <input
                                type="checkbox"
                                checked={(mask & bit) !== 0}
                                onChange={(e) => setMask((m) => (e.target.checked ? m | bit : m & ~bit))}
                                className="h-4 w-4 accent-[#e3000f]"
                            />
                            {name}
                        </label>
                    ))}
                </div>
            </div>

            <div className="flex flex-wrap items-end gap-x-4 gap-y-2.5">
                <div>
                    <label htmlFor="fa-applies" className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.15em] text-fg-muted">Applies to</label>
                    <StyledSelect id="fa-applies" options={APPLIES_OPTIONS} value={appliesTo} onChange={setAppliesTo} triggerClassName="h-10 w-72" />
                </div>
                {mode === "restrict" && (
                    <label className="flex h-10 cursor-pointer items-center gap-2 text-sm text-fg" title={t("everyoneCanOpenHint")}>
                        <input type="checkbox" checked={everyoneCanOpen} onChange={(e) => setEveryoneCanOpen(e.target.checked)} className="h-4 w-4 accent-[#e3000f]" />
                        {t("everyoneCanOpen")}
                    </label>
                )}
            </div>

            <PasswordField value={password} onChange={setPassword} onEnter={submit} />
        </FormDialog>
    );
}
