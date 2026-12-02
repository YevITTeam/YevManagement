"use client";

import { useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { Ban, FolderOpen, FolderX, Lightbulb, UserRound, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "react-toastify";

import { EmptyState } from "@/components/common/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { useFetchEffect } from "@/modules/common/hooks/useFetchEffect";
import { FolderApi } from "@/modules/file-access/api/file-access.api";
import type { AdvisorDto, AdvisorGroupDto, AdvisorPrincipalDto } from "@/modules/file-access/types/file-access.dto";
import { Link, useRouter } from "@/navigation";

const tones = {
    default: "border-line",
    danger: "border-brand-line",
    warning: "border-warn-line",
};

function Section({ title, hint, icon: Icon, tone = "default", count, children }: { title: string; hint?: string; icon?: LucideIcon; tone?: keyof typeof tones; count: number; children: ReactNode }) {
    const heading = tone === "danger" ? "text-danger" : tone === "warning" ? "text-warn" : "text-fg";
    return (
        <section className={`rounded-xl border bg-card shadow-sm ${tones[tone]}`}>
            <h2 className={`flex items-center justify-between border-b border-line-soft px-4 py-2.5 text-sm font-semibold ${heading}`} title={hint}>
                <span className="flex items-center gap-1.5">
                    {Icon && <Icon className="h-4 w-4" />}
                    {title}
                </span>
                <span className="text-xs font-medium text-fg-subtle">{count}</span>
            </h2>
            {count === 0 ? <div className="px-4 py-3 text-sm text-fg-subtle">-</div> : <ul className="divide-y divide-line-soft">{children}</ul>}
        </section>
    );
}

export default function AdvisorPage() {
    const t = useTranslations("FileAccessAdvisor");
    const router = useRouter();
    const path = useSearchParams().get("path")?.trim() ?? "";
    const [draft, setDraft] = useState(path);
    const [result, setResult] = useState<AdvisorDto | null>(null);

    const { isLoading, error, refetch } = useFetchEffect(
        () => (path ? FolderApi.advise(path) : Promise.resolve(null)),
        [path],
        setResult,
        t("loadError"),
        (message) => {
            setResult(null);
            toast.error(message);
        }
    );

    const submit = (event: React.FormEvent) => {
        event.preventDefault();
        const next = draft.trim();
        if (!next) return;
        if (next === path) refetch();
        else router.replace({ pathname: "/file-access/advisor", query: { path: next } });
    };

    const groupItems = (items: AdvisorGroupDto[]) =>
        items.map((item) => (
            <li key={`${item.group}|${item.rights}|${item.inheritedFrom ?? ""}`} className="px-4 py-2" title={item.rights}>
                <Link href={{ pathname: "/file-access/groups", query: { sam: item.group } }} className="font-medium text-fg hover:text-brand hover:underline">
                    {item.group}
                </Link>
                {item.description && <div className="text-xs text-fg-muted">{item.description}</div>}
                {item.inheritedFrom && <div className="truncate text-xs text-fg-subtle" title={item.inheritedFrom}>{t("inheritedFrom", { path: item.inheritedFrom })}</div>}
            </li>
        ));

    const principalItems = (items: AdvisorPrincipalDto[]) =>
        items.map((item) => (
            <li key={`${item.name}|${item.rights}`} className="flex items-baseline justify-between gap-3 px-4 py-2">
                <span className="font-medium text-fg">{item.name}</span>
                <span className="text-xs text-fg-muted">{item.rights}</span>
            </li>
        ));

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
                <h1 className="text-lg font-semibold text-fg">{t("title")}</h1>
                <form onSubmit={submit} className="flex min-w-0 flex-1 gap-2">
                    <div className="relative min-w-0 flex-1 sm:max-w-xl">
                        <FolderOpen className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle" />
                        <input
                            value={draft}
                            onChange={(event) => setDraft(event.target.value)}
                            placeholder={"\\\\10.45.1.5\\Data\\KeToan"}
                            aria-label={t("path")}
                            spellCheck={false}
                            className="h-9 w-full rounded-md border border-line bg-card pl-8 pr-2.5 font-mono text-sm text-fg outline-none transition placeholder:text-fg-subtle focus:border-brand focus:ring-2 focus:ring-brand-ring"
                        />
                    </div>
                    <button
                        type="submit"
                        disabled={isLoading || !draft.trim()}
                        className="inline-flex shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg bg-[#e3000f] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#b40009] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        <Lightbulb className="h-4 w-4" />
                        <span className="max-sm:hidden">{t("submit")}</span>
                    </button>
                </form>
            </div>

            {path && isLoading && !result && <Skeleton className="h-40 w-full rounded-xl" />}

            {path && !isLoading && error && (
                <div className="rounded-xl border border-line bg-card shadow-sm">
                    <EmptyState icon={FolderX} title={error} />
                </div>
            )}

            {result && (
                <>
                    <div className="text-sm">
                        <Link href={{ pathname: "/file-access", query: { folder: result.matched.id } }} className="font-mono font-semibold text-fg hover:text-brand hover:underline">
                            {result.matched.fullPath}
                        </Link>
                        {!result.exact && <p className="text-xs text-fg-subtle">{t("notExact")}</p>}
                    </div>

                    <div className="grid items-start gap-4 xl:grid-cols-3">
                        <Section title="Read" hint="Read, Read & execute, List folder contents" count={result.read.length}>
                            {groupItems(result.read)}
                        </Section>
                        <Section title="Modify" count={result.modify.length}>
                            {groupItems(result.modify)}
                        </Section>
                        <Section title="Full control" count={result.fullControl.length}>
                            {groupItems(result.fullControl)}
                        </Section>
                        {result.deny.length > 0 && (
                            <Section title={t("deny")} hint={t("denyTitle")} icon={Ban} tone="danger" count={result.deny.length}>
                                {principalItems(result.deny)}
                            </Section>
                        )}
                        {result.directUsers.length > 0 && (
                            <Section title={t("directUsers")} hint={t("directUsersTitle")} icon={UserRound} tone="warning" count={result.directUsers.length}>
                                {principalItems(result.directUsers)}
                            </Section>
                        )}
                    </div>
                </>
            )}
        </div>
    );
}
