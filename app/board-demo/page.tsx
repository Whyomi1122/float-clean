import type { Metadata } from "next";

import { BoardDemo } from "@/components/board-demo/board-demo";

export const metadata: Metadata = {
    title: "证据板原型 · float",
};

export default function BoardDemoPage() {
    return <BoardDemo />;
}
