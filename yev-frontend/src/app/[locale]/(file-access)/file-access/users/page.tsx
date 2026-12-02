"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";

import UserAccessPage from "@/modules/file-access/components/directory/UserAccessPage";

function Content() {
    return <UserAccessPage sam={useSearchParams().get("sam") ?? ""} />;
}

export default function Page() {
    return (
        <Suspense>
            <Content />
        </Suspense>
    );
}
