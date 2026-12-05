// lib/case-engine/board-lines.ts
// 板的「线」：一条线是一组关系（2 份以上材料）。线本身不写字——要说的话用板上的便利贴。
// 纯函数，不碰存储、不碰 React。

import type { CaseIdentity } from "./types";

/** 作者色：便利贴和便条都用它区分是谁贴的 */
export type LabelColor = "ivory" | "teal" | "amber" | "rose";

export const LABEL_BG: Record<LabelColor, string> = {
    ivory: "#EDE7D8",
    teal: "#CFDBD5",
    amber: "#E7D9A8",
    rose: "#E3C6C4",
};

export const LABEL_INK = "#20211f";

/** 四个人各一色，板上永久固定（在剧情室里改） */
export const LABEL_COLOR_OF: Record<CaseIdentity | "you", LabelColor> = {
    you: "ivory",
    wolinyu: "teal",
    pi: "amber",
    kim: "rose",
};

export type LineKind = "auto" | "manual" | "ai";

export interface BoardLine {
    id: string;
    kind: LineKind;
    /** 成员键：`owner:evidenceId` */
    members: string[];
    /** 自动线被确认后转实线 */
    confirmed?: boolean;
}

export function clamp(v: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, v));
}
