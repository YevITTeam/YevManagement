"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "react-toastify";

import FormDialog from "@/components/common/FormDialog";
import { RequiredMark } from "@/components/ui/RequiredMark";
import { getApiErrorMessage } from "@/lib/apiError";
import { DirectoryApi } from "@/modules/file-access/api/file-access.api";
import PasswordField from "@/modules/file-access/components/common/PasswordField";
import PrincipalPicker, { type PickedPrincipal } from "@/modules/file-access/components/common/PrincipalPicker";
import type { GroupMemberDto } from "@/modules/file-access/types/file-access.dto";

export type GroupChange = { kind: "create" } | { kind: "add"; group: string } | { kind: "remove"; group: string; member: GroupMemberDto };

const GROUP_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const labelClass = "mb-1.5 block text-xs font-semibold uppercase tracking-[0.15em] text-fg-muted";
const inputClass = "h-10 w-full rounded-lg border border-line bg-card px-3 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand-ring";

// Mounted only while open, so the typed password is dropped as soon as the dialog closes.
export default function GroupChangeDialog({ change, onClose, onDone }: {
    change: GroupChange;
    onClose: () => void;
    /** `created` is the new group's name, so the page can open it. */
    onDone: (message: string, created?: string) => void;
}) {
    const t = useTranslations("FileAccessDirectory");
    const tCommon = useTranslations("Common");
    const [name, setName] = useState("");
    const [description, setDescription] = useState("");
    const [member, setMember] = useState<PickedPrincipal | null>(null);
    const [password, setPassword] = useState("");
    const [busy, setBusy] = useState(false);

    const submit = async () => {
        if (change.kind === "create" && !GROUP_NAME.test(name.trim())) return toast.error(t("groupNameInvalid"));
        if (change.kind === "add" && !member) return toast.error(t("memberRequired"));
        if (!password) return toast.error(t("passwordRequired"));
        setBusy(true);
        try {
            const res =
                change.kind === "create"
                    ? await DirectoryApi.createGroup({ name: name.trim(), description: description.trim() || null, password })
                    : change.kind === "add"
                      ? await DirectoryApi.addMember(change.group, { member: member!.sam, password })
                      : await DirectoryApi.removeMember(change.group, { member: change.member.samAccountName, password });
            onDone(res.message, change.kind === "create" ? name.trim() : undefined);
        } catch (err) {
            console.error(err);
            toast.error(getApiErrorMessage(err, t("changeFailed")));
            setBusy(false);
        }
    };

    const titles = { create: t("createGroup"), add: t("addMember"), remove: t("removeMember") };
    const submitLabels = { create: t("create"), add: tCommon("add"), remove: t("remove") };

    return (
        <FormDialog
            isOpen
            title={titles[change.kind]}
            onClose={onClose}
            onSubmit={submit}
            loading={busy}
            submitLabel={busy ? tCommon("processing") : submitLabels[change.kind]}
            cancelLabel={tCommon("cancel")}
            danger={change.kind === "remove"}
            maxWidthClassName="max-w-md"
        >
            {change.kind === "create" && (
                <>
                    <div>
                        <label htmlFor="fa-group-name" className={labelClass} title={t("groupNameHint")}>
                            {t("groupName")}<RequiredMark />
                        </label>
                        <input id="fa-group-name" autoFocus maxLength={64} value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
                    </div>
                    <div>
                        <label htmlFor="fa-group-desc" className={labelClass}>{t("description")}</label>
                        <input id="fa-group-desc" value={description} onChange={(e) => setDescription(e.target.value)} className={inputClass} />
                    </div>
                </>
            )}
            {change.kind === "add" && (
                <div>
                    <label htmlFor="fa-member" className={labelClass}>
                        {t("member")}<RequiredMark />
                    </label>
                    <PrincipalPicker id="fa-member" autoFocus value={member} onChange={setMember} />
                </div>
            )}
            {change.kind === "remove" && (
                <p className="text-sm text-fg">
                    {t("removeConfirm", { member: `${change.member.displayName} (${change.member.samAccountName})`, group: change.group })}
                </p>
            )}
            <PasswordField value={password} onChange={setPassword} onEnter={submit} />
        </FormDialog>
    );
}
