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

    /** 横屏键：全屏 + 锁横屏（和旧证据板同一套做法）；锁不住（iOS 等）就安静地算了 */
    const goLandscape = async () => {
        try {
            const el = document.documentElement as HTMLElement & { requestFullscreen?: () => Promise<void> };
            await el.requestFullscreen?.();
            const so = (window.screen as Screen & { orientation?: { lock?: (o: string) => Promise<void> } }).orientation;
            await so?.lock?.("landscape");
        } catch {
            /* 锁不住就算了，用户自己转 */
        }
    };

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

            {/* 竖屏提示：手机端强制横屏。浏览器不能替用户转屏，所以给一个「横屏」键：
                全屏 + 锁横屏（安卓 Chrome 能锁，iOS 锁不住就靠用户自己转）。 */}
            <div className="pc-rotate">
                <div className="pc-rotate-box">
                    <b>请把手机横过来</b>
                    <span>证据板要横屏看</span>
                    <button type="button" className="pc-rotate-btn" onClick={goLandscape}>
                        横屏
                    </button>
                </div>
            </div>
        </div>
    );
}
