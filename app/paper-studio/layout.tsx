import type { ReactNode } from "react";
import type { Viewport } from "next";

import "@/components/paper-studio/paper-studio.css";
import { BoardOverlay } from "@/components/board-studio/board-overlay";

export const viewport: Viewport = {
    themeColor: "#eef1f4",
    colorScheme: "light",
};

export const metadata = {
    title: "制版台 · float",
    description: "案件 App 的纸张模板工坊（自用工具）",
};

export default function PaperStudioLayout({ children }: { children: ReactNode }) {
    return (
        <>
            {children}
            <BoardOverlay />
        </>
    );
}
