"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { UserMinus } from "lucide-react";

import { Link } from "@/navigation";
import { Badge } from "@/components/ui/Badge";
import { TableScroll } from "@/components/ui/TableScroll";
import { Pagination } from "@/components/ui/Pagination";
import { useClientPage } from "@/modules/file-access/components/common/useClientPage";
import { ErrorBar, IconButton, ListToolbar, SearchField, TableStatusRows, theadRowClassName } from "@/components/ui/ListToolbar";
import { normalizeText } from "@/lib/normalizeText";
import type { GroupMemberDto } from "@/modules/file-access/types/file-access.dto";

export default function GroupMembersTable({ members, loading, error, actions, onRemove }: {
    members: GroupMemberDto[];
    loading: boolean;
    error: string | null;
    actions?: ReactNode;
    /** Present only for users allowed to edit groups. */
    onRemove?: (member: GroupMemberDto) => void;
}) {
    const t = useTranslations("FileAccessDirectory");
    const [filter, setFilter] = useState("");
    const term = normalizeText(filter.trim());
    const shown = term
        ? members.filter((m) => normalizeText(`${m.displayName} ${m.samAccountName} ${m.department ?? ""}`).includes(term))
        : members;
    const { pageRows, resetPage, pagination } = useClientPage(shown, "page-size:file-access/components/directory/GroupMembersTable");
    const columns = onRemove ? 5 : 4;

    return (
        <section className="rounded-xl border border-line bg-card shadow-sm">
            <ListToolbar
                actions={
                    <>
                        <span className="text-xs text-fg-subtle">{t("memberCount", { count: shown.length })}</span>
                        {actions}
                    </>
                }
            >
                <SearchField value={filter} onChange={(value) => {
                    setFilter(value);
                    resetPage();
                }} onEnter={() => {}} placeholder={t("filterMember")} wide />
            </ListToolbar>
            <ErrorBar message={error} />
            <TableScroll className="relative">
                <table className="min-w-full text-left text-sm">
                    <thead>
                        <tr className={theadRowClassName}>
                            <th className="px-4 py-2.5">{t("colName")}</th>
                            <th className="px-4 py-2.5">{t("colDepartment")}</th>
                            <th className="px-4 py-2.5">{t("colEmail")}</th>
                            <th className="px-4 py-2.5">{t("colVia")}</th>
                            {onRemove && <th className="w-10 px-2 py-2.5" aria-label={t("removeMember")} />}
                        </tr>
                    </thead>
                    <tbody>
                        <TableStatusRows loading={loading} empty={shown.length === 0} columns={columns} emptyText={t("noMembers")} />
                        {pageRows.map((m) => (
                            <tr key={m.samAccountName} className="border-b border-line-soft bg-card even:bg-fill-alt hover:bg-hover">
                                <td className="px-4 py-2.5">
                                    <div className="flex items-center gap-2">
                                        <Link href={{ pathname: "/file-access/users", query: { sam: m.samAccountName } }} className="font-medium text-fg hover:text-brand">
                                            {m.displayName}
                                        </Link>
                                        <span className="text-fg-muted">{m.samAccountName}</span>
                                        {!m.isActive && (
                                            <span title="Account disabled">
                                                <Badge variant="neutral">{t("disabled")}</Badge>
                                            </span>
                                        )}
                                    </div>
                                </td>
                                <td className="px-4 py-2.5 text-fg-muted">{m.department}</td>
                                <td className="px-4 py-2.5 text-fg-muted">{m.email}</td>
                                <td className="px-4 py-2.5">
                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                        {m.direct && <span className="text-fg-muted">{t("direct")}</span>}
                                        {m.via.map((g) => (
                                            <Link key={g} href={{ pathname: "/file-access/groups", query: { sam: g } }} className="whitespace-nowrap text-fg hover:text-brand">
                                                {g}
                                            </Link>
                                        ))}
                                    </div>
                                </td>
                                {onRemove && (
                                    <td className="px-2 py-1.5">
                                        <IconButton
                                            icon={UserMinus}
                                            label={t("removeMember")}
                                            title={m.direct ? t("removeMember") : t("removeNestedHint")}
                                            disabled={!m.direct}
                                            onClick={() => onRemove(m)}
                                            variant="danger"
                                            size="sm"
                                        />
                                    </td>
                                )}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </TableScroll>
            <Pagination {...pagination} disabled={loading} />
        </section>
    );
}
