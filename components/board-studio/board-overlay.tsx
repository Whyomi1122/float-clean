// components/board-studio/board-overlay.tsx
// 制版台里的「板面」：同一个页面里开浮层，不跳页。

"use client";

import { useEffect, useState } from "react";
import { BoardStudio } from "./board-studio";

export function BoardOverlay() {
    const [open, setOpen] = useState(false);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") setOpen(false);
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, []);

    return (
        <>
            <button type="button" className="ps-board-link" onClick={() => setOpen(true)}>
                板面
            </button>
            {open && (
                <div className="board-overlay" role="dialog" aria-label="板面">
                    <BoardStudio onClose={() => setOpen(false)} />
                </div>
            )}
        </>
    );
}
