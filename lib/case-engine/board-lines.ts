// lib/case-engine/board-lines.ts
// 板的“线”：一条线是一组关系（2 份以上材料），标签挂在线上；颜色区分人，颜色就是署名。
// 纯函数，不碰存储、不碰 React。

import type { CaseIdentity } from "./types";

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

export const LABEL_LINE_CHARS = 6;
export const LABEL_MAX_CHARS = 12;

export interface BoardLabel {
    id: string;
    /** 已排好行的文本（含 \n） */
    text: string;
    author: CaseIdentity | "you";
    at: number;
}

export type LineKind = "auto" | "manual" | "ai";

export interface BoardLine {
    id: string;
    kind: LineKind;
    /** 成员键：`owner:evidenceId` */
    members: string[];
    labels: BoardLabel[];
    /** 自动线被确认后转实线 */
    confirmed?: boolean;
}

/** 一行最多 6 字、最多 2 行；超了截断加省略号 */
export function normalizeLabel(raw: string): { text: string; truncated: boolean } {
    const flat = raw.replace(/\s+/g, "");
    const truncated = flat.length > LABEL_MAX_CHARS;
    const body = truncated ? `${flat.slice(0, LABEL_MAX_CHARS - 1)}…` : flat;
    const lines = [body.slice(0, LABEL_LINE_CHARS), body.slice(LABEL_LINE_CHARS, LABEL_LINE_CHARS * 2)].filter(Boolean);
    return { text: lines.join("\n"), truncated };
}

/** 一束线上最多同时显示 3 张标签，多的收成 +N（新的在下，不重叠） */
export function labelStack(labels: BoardLabel[], max = 3): { shown: BoardLabel[]; hidden: number } {
    const shown = labels.slice(-max);
    return { shown, hidden: Math.max(0, labels.length - max) };
}

export function addLabel(
    line: BoardLine,
    raw: string,
    author: CaseIdentity | "you",
    now: number = Date.now(),
): BoardLine {
    const { text } = normalizeLabel(raw);
    if (!text) return line;
    return {
        ...line,
        labels: [...line.labels, { id: `lb-${now}-${line.labels.length}`, text, author, at: now }],
    };
}

export function removeLabel(line: BoardLine, labelId: string): BoardLine {
    return { ...line, labels: line.labels.filter((l) => l.id !== labelId) };
}

/** 同源分组：同一份材料落到几个人手里 */
export function sameSource(
    cards: Array<{ key: string; evidenceId: string; owner: CaseIdentity }>,
): Array<{ evidenceId: string; members: string[]; owners: CaseIdentity[] }> {
    const map = new Map<string, { members: string[]; owners: CaseIdentity[] }>();
    for (const c of cards) {
        const hit = map.get(c.evidenceId) ?? { members: [], owners: [] };
        hit.members.push(c.key);
        hit.owners.push(c.owner);
        map.set(c.evidenceId, hit);
    }
    return Array.from(map.entries())
        .map(([evidenceId, v]) => ({ evidenceId, members: v.members, owners: v.owners }))
        .filter((g) => g.members.length > 1);
}

/** 开板初整理：按槽重排，跳过你拖过的（pinned）。不花钱，不调模型。 */
export function organize<
    T extends { owner: CaseIdentity; slot: string; pinned?: boolean; x: number; y: number },
>(cards: T[], colX: Record<CaseIdentity, number>, slotY: Record<string, number>): T[] {
    const counters: Record<string, number> = {};
    return cards.map((c) => {
        if (c.pinned) return c;
        const k = `${c.owner}:${c.slot}`;
        const n = counters[k] ?? 0;
        counters[k] = n + 1;
        return { ...c, x: colX[c.owner] + n * 10, y: slotY[c.slot] + n * 12 };
    });
}

export function clamp(v: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, v));
}
