"use client";

import { useId } from "react";

/**
 * 印章生成器（不用素材、不用传图）
 * 形状：圆（机构）/ 椭圆（部门）/ 方（私章）
 * 观感：朱红、双圈、上弧机构名、中心「印」、轻微不齐
 */

export type SealShape = "round" | "oval" | "square";

export interface SealSpec {
    text: string;
    shape: SealShape;
    color: string;
}

export function PaperSeal(props: { seal: SealSpec; size?: number }) {
    const { seal, size = 54 } = props;
    const text = (seal.text || "印").slice(0, 12);
    const color = seal.color || "#a6403a";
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
            <circle cx="26" cy="26" r="21.2" fill="none" stroke={color} strokeWidth="0.7" />
            <text fill={color} fontSize="6.2" letterSpacing="0.6">
                <textPath href={`#${arcId}`} startOffset="50%" textAnchor="middle">
                    {text}
                </textPath>
            </text>
            <text x="26" y="30.5" textAnchor="middle" fontSize="9.5" fill={color} letterSpacing="0.5">
                印
            </text>
        </svg>
    );
}
