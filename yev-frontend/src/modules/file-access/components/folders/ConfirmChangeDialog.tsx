"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "react-toastify";
import FormDialog from "@/components/common/FormDialog";
import { getApiErrorMessage } from "@/lib/apiError";
import { FolderApi } from "@/modules/file-access/api/file-access.api";
import PasswordField from "@/modules/file-access/components/common/PasswordField";
import RightsCell from "@/modules/file-access/components/common/RightsCell";
import type { EffectiveRuleDto } from "@/modules/file-access/types/file-access.dto";

export type ConfirmChangeKind =
    | { kind: "revoke"; entry: EffectiveRuleDto }
    | { kind: "inheritance"; currentlyDisabled: boolean };

// Revoke one entry, or switch inheritance; both only need a confirmation and the password.
export default function ConfirmChangeDialog({ folderId, action, onClose, onDone }: {
    folderId: number;
    action: ConfirmChangeKind;
    onClose: () => void;
    onDone: (message: string) => void;
}) {
    const t = useTranslations("FileAccessFolders");
    const tc = useTranslations("Common");
    const [keep, setKeep] = useState(true);
    const [password, setPassword] = useState("");
    const [saving, setSaving] = useState(false);

    const submit = async () => {
        if (!password) return toast.warn(t("enterPassword"));
        setSaving(true);
        try {
            const res = action.kind === "revoke"
                ? await FolderApi.revoke(folderId, { entryId: action.entry.id, password })
                : await FolderApi.setInheritance(folderId, { enabled: action.currentlyDisabled, keep, password });
            onDone(res.message);
        } catch (err) {
            console.error(err);
            toast.error(getApiErrorMessage(err, t("changeFailed")));
            setPassword("");
        } finally {
            setSaving(false);
        }
    };

    const isRevoke = action.kind === "revoke";
    const enabling = action.kind === "inheritance" && action.currentlyDisabled;
    const removing = action.kind === "inheritance" && !enabling && !keep;

    return (
        <FormDialog
            isOpen
            title={isRevoke ? t("revokeTitle") : enabling ? t("enableInheritance") : t("disableInheritance")}
            onClose={onClose}
            onSubmit={submit}
            loading={saving}
            danger={isRevoke || removing}
            submitLabel={saving ? tc("processing") : isRevoke ? t("revoke") : enabling ? t("enable") : t("disable")}
            cancelLabel={tc("cancel")}
            maxWidthClassName="max-w-md"
        >
            {action.kind === "revoke" && (
                <div className="flex items-start justify-between gap-3 rounded-lg border border-line bg-sunken p-3 text-sm">
                    <span className="font-semibold text-fg">{action.entry.accountName}</span>
                    <RightsCell level={action.entry.level} rightsMask={action.entry.rightsMask} rights={action.entry.rights} appliesTo={action.entry.appliesTo} accessType={action.entry.accessType} />
                </div>
            )}
            {action.kind === "inheritance" && !enabling && (
                <div role="radiogroup" className="space-y-2 text-sm">
                    <label className="flex cursor-pointer items-start gap-2" title={t("keepHint")}>
                        <input type="radio" checked={keep} onChange={() => setKeep(true)} className="mt-0.5 h-4 w-4 accent-[#e3000f]" />
                        <span className="text-fg">{t("keepInherited")}</span>
                    </label>
                    <label className="flex cursor-pointer items-start gap-2" title={t("removeHint")}>
                        <input type="radio" checked={!keep} onChange={() => setKeep(false)} className="mt-0.5 h-4 w-4 accent-[#e3000f]" />
                        <span className="text-fg">{t("removeInherited")}</span>
                    </label>
                </div>
            )}
            <PasswordField value={password} onChange={setPassword} onEnter={submit} />
        </FormDialog>
    );
}
