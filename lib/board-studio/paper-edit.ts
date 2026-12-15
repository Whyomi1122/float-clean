// lib/board-studio/paper-edit.ts —— 板面 ↔ 制版台的一条交接
//
// 板面把「要改哪张纸」写在 HANDOFF 里，制版台新标签页读到它就打开那张纸；
// 改完写回 OVERRIDE，板面立刻换成改后的样子。
//
// 覆盖层只存在这台电脑的浏览器里，**不进案件包**。
// 想永久写进案子：制版台「复制 JSON」复制出来，改源码再发版。

import type { CaseIdentity } from "@/lib/case-engine/types";
import type { PaperDoc } from "@/lib/paper-studio/types";

const HANDOFF_KEY = "board-studio:paper-handoff:v1";
const OVERRIDE_KEY = "board-studio:paper-overrides:v1";
const UNSEALED_KEY = "board-studio:unsealed:v1";

export interface PaperHandoff {
    caseId: string;
    evidenceId: string;
    /** 材料名，制版台显示「正在改 E-02 · 皮韩宇那份」用 */
    evidenceName: string;
    owner: CaseIdentity;
    /** 板面上此刻生效的那张纸（有覆盖就是覆盖后的） */
    doc: PaperDoc;
    /** 什么时候递的，太久的不认，避免下次正常打开制版台被旧纸顶掉 */
    at: number;
}

 export type PaperOverrides = Record<string, PaperDoc>;

/** 一份覆盖按「材料 + 人」分开存：改了自己那份，别人的那份不动 */
export function overrideKey(evidenceId: string, owner: CaseIdentity): string {
    return `${evidenceId}::${owner}`;
}

function readJson<T>(key: string): T | null {
    if (typeof window === "undefined") return null;
    try {
        const raw = window.localStorage.getItem(key);
        if (!raw) return null;
        return JSON.parse(raw) as T;
    } catch {
        /* 存坏了就当没有 */
        return null;
    }
}

function writeJson(key: string, value: unknown): void {
    if (typeof window === "undefined") return;
    try {
        window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
        /* 浏览器拒绝写入（隐私模式 / 满了）就算了 */
    }
}

export function writeHandoff(handoff: PaperHandoff): void {
    writeJson(HANDOFF_KEY, handoff);
}

export function readHandoff(): PaperHandoff | null {
    const raw = readJson<PaperHandoff>(HANDOFF_KEY);
    if (!raw || !raw.evidenceId || !raw.owner || !raw.doc) return null;
    if (raw.doc.version !== 1 || !raw.doc.kind) return null;
    // 只认三分钟内的交接：正常打开制版台时不能被上次留下的旧纸顶掉
    if (!raw.at || Date.now() - raw.at > 3 * 60 * 1000) return null;
    return raw;
}

export function readOverrides(): PaperOverrides {
    const raw = readJson<PaperOverrides>(OVERRIDE_KEY);
    if (!raw || typeof raw !== "object") return {};
    const clean: PaperOverrides = {};
    for (const [key, doc] of Object.entries(raw)) {
        if (doc && doc.version === 1 && doc.kind) clean[key] = doc;
    }
    return clean;
}

export function saveOverride(evidenceId: string, owner: CaseIdentity, doc: PaperDoc): void {
    const all = readOverrides();
    all[overrideKey(evidenceId, owner)] = doc;
    writeJson(OVERRIDE_KEY, all);
}

export function clearOverride(evidenceId: string, owner: CaseIdentity): void {
    const all = readOverrides();
    delete all[overrideKey(evidenceId, owner)];
    writeJson(OVERRIDE_KEY, all);
}

/** 拆封状态（卡片 key 列表）：拆封不可反悔，只增不减；旧数据无此键照常读 */
export function readUnsealed(): string[] {
    const raw = readJson<string[]>(UNSEALED_KEY);
    return Array.isArray(raw) ? raw.filter((k) => typeof k === "string") : [];
}

export function markUnsealed(key: string): void {
    const all = readUnsealed();
    if (all.includes(key)) return;
    writeJson(UNSEALED_KEY, [...all, key]);
}