"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";

import GroupAccessPage from "@/modules/file-access/components/directory/GroupAccessPage";

function Content() {
    return <GroupAccessPage sam={useSearchParams().get("sam") ?? ""} />;
}

export default function Page() {
    return (
        <Suspense>
            <Content />
        </Suspense>
    );
}
