"use client";

import { useId } from "react";

import type { PaperSealSpec } from "@/lib/paper-studio/types";

/**
 * 印章 — 四种写死的样式（法院 / 检察 / 警署 / 通用），由机构自动选。
 *
 * 口径（2026-12-02 用户定）：
 *  - 不用素材、不用传图、不用调形状颜色字；纸一出来就按机构盖好。
 *  - 法院 = 圆章 · 检察 = 椭圆章 · 警署 = 方章 · 通用 = 简章（只有「印」）。
 *  - 「通用」允许 AI 自由安排（往 seal 里传自定义 text / shape / color 即可）。
 */
export function PaperSeal(props: { seal: PaperSealSpec; size?: number }) {
    const { seal, size = 54 } = props;
    const color = seal.color || "#a6403a";
    const arc = (seal.arc || "").slice(0, 22);
    const text = (seal.text || "印").slice(0, 8);
    const uid = useId().replace(/:/g, "");
    const arcId = `seal-arc-${uid}`;

    if (seal.shape === "square") {
        const chars = Array.from(text.replace(/\s/g, "")).slice(0, 4);
        const cells = chars.length === 4 ? chars : chars.slice(0, 2);
        return (
            <svg
                className="ps-seal-svg"
                width={size}
                height={size}
                viewBox="0 0 52 52"
                style={{ transform: "rotate(-4deg)" }}
                aria-hidden="true"
            >
                <rect x="3" y="3" width="46" height="46" rx="3" fill="none" stroke={color} strokeWidth="1.8" />
                <rect x="6.4" y="6.4" width="39.2" height="39.2" rx="1.6" fill="none" stroke={color} strokeWidth="0.7" />
                {cells.map((char, index) => {
                    const row = cells.length === 4 ? Math.floor(index / 2) : 0;
                    const col = cells.length === 4 ? index % 2 : index;
                    const x = cells.length === 4 ? 19 + col * 14 : 17 + col * 16;
                    const y = cells.length === 4 ? 23 + row * 16 : 33;
                    return (
                        <text key={`${char}-${index}`} x={x} y={y} textAnchor="middle" fontSize="13" fill={color}>
                            {char}
                        </text>
                    );
                })}
            </svg>
        );
    }

    const scale = seal.shape === "oval" ? "scale(1.12, 0.84)" : "rotate(-6deg)";

    return (
        <svg
            className="ps-seal-svg"
            width={size}
            height={size}
            viewBox="0 0 52 52"
            style={{ transform: scale, transformOrigin: "center" }}
            aria-hidden="true"
        >
            <defs>
                <path id={arcId} d="M 26,44 A 18,18 0 1,1 26,8 A 18,18 0 1,1 26,44" fill="none" />
            </defs>
            <circle cx="26" cy="26" r="24" fill="none" stroke={color} strokeWidth="1.7" />
            {seal.ring === "single" ? null : (
                <circle cx="26" cy="26" r="21.2" fill="none" stroke={color} strokeWidth="0.7" />
            )}
            {arc ? (
                <text fill={color} fontSize="5.6" letterSpacing="0.2">
                    <textPath href={`#${arcId}`} startOffset="50%" textAnchor="middle">
                        {arc}
                    </textPath>
                </text>
            ) : null}
            <text
                x="26"
                y="30.5"
                textAnchor="middle"
                fontSize={arc ? 9.5 : 13}
                fill={color}
                letterSpacing="0.5"
            >
                {text}
            </text>
        </svg>
    );
}
