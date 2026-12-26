// components/case-app/phone-board.tsx
// 手机端案件 App 的「证据板」：整屏铺开当背景，剧情室是浮在它上面的一块可收起面板
// （剧情室本体在 ensemble-app.tsx，由 .pc-split 垫出右侧留白 + 面板样式）。
// 手机只开放「拖纸 / 贴便利贴 / 拉线 / 划线注释 / 归属变更」；
// 「改这张纸」与板面款式锁在电脑（不进制版台），所以这里传 mobile 给 BoardStage。

"use client";

import { useEffect, useState } from "react";
import { loadPhoneDesign, type BoardDesign } from "@/lib/board-design";
import { loadPhoneLayout, type PhoneLayout } from "@/lib/board-studio/phone-layout";
import { BoardStage } from "@/components/board-studio/stage";
import "./phone-case.css";

export function PhoneBoardPane(props: { onClose: () => void }) {
    const [d, setD] = useState<BoardDesign>(() => loadPhoneDesign());
    /** 手机端尺寸（板子占屏宽 + 按纸种的纸宽/纸高/字大小）：在电脑制版台里调，手机这里只读 */
    const [pl, setPl] = useState<PhoneLayout | null>(null);

    useEffect(() => {
        // 板面款式只在电脑的制版台里改；手机读同一份本地款式，只读不写。
        // 手机本机没存过 → 用照电脑「透明」款抄下来的 PHONE_DESIGN（见 lib/board-design.ts）
        setD({ ...loadPhoneDesign(), pin: "red", line: "crimson", light: "tl" });
        setPl(loadPhoneLayout());
    }, []);

    return (
        <div className="pc-board">
            <div className="pc-board-stage">
                <BoardStage design={d} mobile phone={pl ?? undefined} />
            </div>

            {/* 竖屏提示：手机端建议横屏。不替用户转屏（全屏会弹出系统提示条，碍事），
                只提示一句；横过来之后剧情室右上角有「竖屏」键可以回去。
                2026-12-24：这层黑罩子盖满整屏会挡住所有按键，万一手机转不动（系统锁了旋转）
                就彻底出不去，所以留一个「退出案件」的逃生键。 */}
            <div className="pc-rotate">
                <div className="pc-rotate-box">
                    <b>请把手机横过来</b>
                    <span>证据板要横屏看</span>
                    <button type="button" className="pc-rotate-exit" onClick={props.onClose}>
                        退出案件
                    </button>
                </div>
            </div>
        </div>
    );
}
