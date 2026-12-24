// components/case-app/phone-board.tsx
// 手机端案件 App 的左半边：证据板（直接复用电脑那块板面）。
// 手机只开放「拖纸 / 贴便利贴 / 拉线 / 划线注释 / 归属变更」；
// 「改这张纸」与板面款式锁在电脑（不进制版台），所以这里传 mobile 给 BoardStage。

"use client";

import { useEffect, useState } from "react";
import { DEFAULT_DESIGN, loadDesign, type BoardDesign } from "@/lib/board-design";
import { BoardStage } from "@/components/board-studio/stage";
import "./phone-case.css";

export function PhoneBoardPane(props: { onClose: () => void }) {
    const [d, setD] = useState<BoardDesign>(DEFAULT_DESIGN);

    useEffect(() => {
        // 板面款式只在电脑的制版台里改；手机读同一份本地款式，只读不写
        setD({ ...loadDesign(), pin: "red", line: "crimson", light: "tl" });
    }, []);

    return (
        <div className="pc-board">
            <div className="pc-board-head">
                <b>证据板</b>
                <span>拖纸 · 便利贴 · 拉线</span>
                <button type="button" className="pc-board-close" onClick={props.onClose}>
                    收起
                </button>
            </div>
            <div className="pc-board-stage">
                <BoardStage design={d} mobile />
            </div>

            {/* 竖屏提示：手机端强制横屏，竖着的时候盖一层，别让人对着挤扁的板子发愁 */}
            <div className="pc-rotate">
                <div className="pc-rotate-box">
                    <b>请把手机横过来</b>
                    <span>证据板要横屏看</span>
                </div>
            </div>
        </div>
    );
}
