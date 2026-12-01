"use client";

import { Bot, FilePlus2, ClipboardList } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/navigation";
import { useAuth } from "@/modules/auth/context/AuthContext";
import { hasPermission } from "@/modules/auth/lib/permissions";

export default function OtHomePage() {
    const t = useTranslations("Attendance.OtHome");
    const { user } = useAuth();

    const tiles = [
        { title: t("createTitle"), link: "/ot/create", icon: <FilePlus2 className="h-6 w-6" /> },
        { title: t("listTitle"), link: "/ot/list", icon: <ClipboardList className="h-6 w-6" /> },
    ];
    // Gated by permission (initially Admin only); the two tiles above are open to every business role.
    const aiChatTile = { title: t("aiChatTitle"), link: "/ot/ai-chat", icon: <Bot className="h-6 w-6" /> };
    const visibleTiles = hasPermission(user, "Attendance.AiChat.Use") ? [...tiles, aiChatTile] : tiles;

    return (
        <div className="space-y-6">
            <h1 className="text-2xl font-semibold text-fg">{t("title")}</h1>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {visibleTiles.map((tile) => (
                    <Link
                        key={tile.link}
                        href={tile.link}
                        // Do not enable prefetch — see PcManagerSidebar.tsx.
                        prefetch={false}
                        className="group flex items-center gap-4 rounded-xl border border-line bg-card p-5 shadow-sm transition motion-safe:hover:-translate-y-0.5 motion-safe:active:translate-y-0 motion-safe:active:scale-[0.98] hover:border-brand hover:shadow-md"
                    >
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-brand-tint text-brand transition duration-200 motion-safe:group-hover:scale-110 group-hover:bg-brand-ring">
                            {tile.icon}
                        </div>
                        <h3 className="text-base font-semibold text-fg transition-colors group-hover:text-brand">{tile.title}</h3>
                    </Link>
                ))}
            </div>
        </div>
    );
}
