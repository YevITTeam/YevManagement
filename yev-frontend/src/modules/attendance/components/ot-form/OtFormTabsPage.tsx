"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";

import OtFormListPage from "./OtFormListPage";
import { useAuth } from "@/modules/auth/context/AuthContext";
import { hasPermission } from "@/modules/auth/lib/permissions";
import { usePendingApprovalsCount } from "@/modules/attendance/hooks/usePendingApprovalsCount";
import { usePersistedTab } from "@/modules/common/hooks/usePersistedTab";

type OtFormTabKey = "my-forms" | "pending-approvals" | "my-actions" | "my-participations" | "all-forms";

// UI-only merge of the OT list screens; each tab still calls its own BE API via OtFormListPage `mode`.
export default function OtFormTabsPage() {
    const t = useTranslations("Attendance.OtFormTabs");
    const ALL_TABS: { key: OtFormTabKey; label: string; title: string }[] = [
        { key: "my-forms", label: t("tabMyForms"), title: t("descMyForms") },
        { key: "pending-approvals", label: t("tabPendingApprovals"), title: t("descPendingApprovals") },
        { key: "my-actions", label: t("tabMyActions"), title: t("descMyActions") },
        { key: "my-participations", label: t("tabMyParticipations"), title: t("descMyParticipations") },
        { key: "all-forms", label: t("tabAllForms"), title: t("descAllForms") },
    ];
    const { user } = useAuth();
    const canCreate = hasPermission(user, "Attendance.OTForm.Create");
    const canApprove = hasPermission(user, "Attendance.OTForm.Approve");
    const canViewAll = hasPermission(user, "Attendance.OTForm.ViewAll");
    // Shares the hook with the sidebar badge.
    const pendingApprovalsCount = usePendingApprovalsCount(canApprove);

    const visibleTabs = ALL_TABS.filter((tab) => {
        if (tab.key === "my-forms") return canCreate;
        if (tab.key === "pending-approvals") return canApprove;
        if (tab.key === "all-forms") return canViewAll;
        return true; // only OTForm.View is needed for these tabs
    });

    const [activeTab, setActiveTab] = usePersistedTab<OtFormTabKey>(
        "ot-forms-tab",
        visibleTabs.map((tab) => tab.key),
        visibleTabs[0]?.key ?? "my-actions"
    );
    const [visitedTabs, setVisitedTabs] = useState<Set<OtFormTabKey>>(new Set());

    const selectTab = (key: OtFormTabKey) => {
        setActiveTab(key);
        setVisitedTabs((current) => (current.has(key) ? current : new Set(current).add(key)));
    };

    if (visibleTabs.length === 0) {
        return null;
    }

    // Same pill look as ui/Tabs, hand-rolled only because the pending tab carries a count badge.
    const tabBar = (
        <div role="tablist" className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-lg bg-sunken p-1">
            {visibleTabs.map((tab) => {
                const isActive = activeTab === tab.key;
                const badgeCount = tab.key === "pending-approvals" ? pendingApprovalsCount : 0;
                return (
                    <button
                        key={tab.key}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        title={tab.title}
                        onClick={() => selectTab(tab.key)}
                        className={`flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-semibold transition ${
                            isActive ? "bg-card text-fg shadow-sm" : "text-fg-muted hover:text-fg"
                        }`}
                    >
                        {tab.label}
                        {badgeCount > 0 && (
                            <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[#e3000f] px-1.5 text-xs font-semibold text-white">
                                {badgeCount > 99 ? "99+" : badgeCount}
                            </span>
                        )}
                    </button>
                );
            })}
        </div>
    );

    return (
        <div className="space-y-4">
            <h1 className="text-xl font-semibold text-fg">{t("title")}</h1>

            {/* Lazy-mount and keep mounted so switching tabs doesn't refetch. */}
            {visibleTabs.map((tab) =>
                visitedTabs.has(tab.key) || activeTab === tab.key ? (
                    <div key={tab.key} className={activeTab === tab.key ? "motion-safe:animate-page-in" : "hidden"}>
                        <OtFormListPage mode={tab.key} tabs={tabBar} />
                    </div>
                ) : null
            )}
        </div>
    );
}
