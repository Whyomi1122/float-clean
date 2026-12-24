// lib/board-studio/paper-edit.ts —— 板面 ↔ 制版台的一条交接
//
// 板面把「要改哪张纸」写在 HANDOFF 里，制版台新标签页读到它就打开那张纸；
// 改完写回 OVERRIDE，板面立刻换成改后的样子。
//
// 覆盖层只存在这台电脑的浏览器里，**不进案件包**。
// 想永久写进案子：板面「互通 → 导出改过的纸」导出 JSON，把内容写进 paper-seed.ts 再发版。

import type { CaseIdentity } from "@/lib/case-engine/types";
import type { PaperDoc, PaperNote, PaperSpan } from "@/lib/paper-studio/types";
import { BOARD_SYNC_SEED } from "./paper-seed";

const HANDOFF_KEY = "board-studio:paper-handoff:v1";
const OVERRIDE_KEY = "board-studio:paper-overrides:v1";
const UNSEALED_KEY = "board-studio:unsealed:v1";
const BOARD_STATE_KEY = "board-studio:board-state:v1";
const PAPER_EDITS_KEY = "board-studio:paper-edits:v1";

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

// ── 板面整体持久化（2026-12-17）：卡片位置/槽位/固定、便利贴、线、共识、收起的线 ──
// 旧数据无此键照常读（按默认布局起）。只存“板上的东西”，不存菜单/阅读层等临时 UI。
export interface BoardLineState {
    id: string;
    kind: string;
    members: string[];
}
export interface BoardStickyState {
    id: string;
    author: CaseIdentity | "you";
    text: string;
    x: number;
    y: number;
    star?: boolean;
}
export interface BoardCardState {
    key: string;
    evidenceId: string;
    title: string;
    owner: CaseIdentity;
    slot: "intake" | "reading" | "conclusion";
    x: number;
    y: number;
    pinned?: boolean;
}
export interface BoardState {
    cards: BoardCardState[];
    stickies: BoardStickyState[];
    lines: BoardLineState[];
    merged: Record<string, boolean>;
    consPos: Record<string, { x: number; y: number }>;
    takenLines: BoardLineState[];
}

/** 归一化一块板面状态：认不出/没卡就返回 null（读本机与读互通包共用这一套） */
export function normalizeBoardState(input: unknown): BoardState | null {
    const raw = input as Partial<BoardState> | null | undefined;
    if (!raw || typeof raw !== "object") return null;
    if (!Array.isArray(raw.cards) || !raw.cards.length) return null;
    const cleanCards = raw.cards.filter(
        (c): c is BoardCardState => !!c && typeof c.key === "string" && typeof c.x === "number" && typeof c.y === "number",
    );
    if (!cleanCards.length) return null;
    return {
        cards: cleanCards,
        stickies: Array.isArray(raw.stickies) ? raw.stickies.filter((s) => s && typeof s.id === "string") : [],
        lines: Array.isArray(raw.lines) ? raw.lines.filter((l) => l && typeof l.id === "string") : [],
        merged: raw.merged && typeof raw.merged === "object" ? raw.merged : {},
        consPos: raw.consPos && typeof raw.consPos === "object" ? raw.consPos : {},
        takenLines: Array.isArray(raw.takenLines) ? raw.takenLines.filter((l) => l && typeof l.id === "string") : [],
    };
}

export function readBoardState(): BoardState | null {
    return normalizeBoardState(readJson<Partial<BoardState>>(BOARD_STATE_KEY));
}

export function writeBoardState(state: BoardState): void {
    writeJson(BOARD_STATE_KEY, state);
}

// ── 划线与注释（2026-12-18）：合并件与文字类原件共用，长效保存在本机 ──
// 只存「在这份纸的哪几段上改了什么」，渲染时套到当前底稿上，不覆盖制版台改过的纸。
export interface PaperBlockEdit {
    /** undefined = 不改；null = 明确清掉（原来底稿上的 source 被「不标」掉） */
    source?: string | null;
    spans?: PaperSpan[];
    notes?: PaperNote[];
}
export type PaperDocEdit = Record<string, PaperBlockEdit>;
export type PaperEdits = Record<string, PaperDocEdit>;

export function readPaperEdits(): PaperEdits {
    const raw = readJson<PaperEdits>(PAPER_EDITS_KEY);
    if (!raw || typeof raw !== "object") return {};
    const clean: PaperEdits = {};
    for (const [key, doc] of Object.entries(raw)) {
        if (!doc || typeof doc !== "object") continue;
        const blocks: PaperDocEdit = {};
        for (const [bi, be] of Object.entries(doc)) {
            if (!be || typeof be !== "object") continue;
            const next: PaperBlockEdit = {};
            if (typeof be.source === "string") next.source = be.source;
            else if (be.source === null) next.source = null;
            if (Array.isArray(be.spans)) {
                next.spans = be.spans.filter(
                    (sp): sp is PaperSpan =>
                        !!sp && typeof sp.start === "number" && typeof sp.end === "number",
                );
            }
            if (Array.isArray(be.notes)) {
                next.notes = be.notes.filter(
                    (n): n is PaperNote =>
                        !!n && typeof n.id === "string" && typeof n.text === "string",
                );
            }
            if (Object.keys(next).length) blocks[bi] = next;
        }
        if (Object.keys(blocks).length) clean[key] = blocks;
    }
    return clean;
}

export function writePaperEdits(edits: PaperEdits): void {
    writeJson(PAPER_EDITS_KEY, edits);
}

// ── 永久入库（2026-12-23）：仓库自带一份改过的纸 + 划线注释（paper-seed.ts），垫在本机数据下面 ──
/** 本机改过的纸 + 仓库自带的（同一张纸本机优先） */
export function withSeedOverrides(local: PaperOverrides): PaperOverrides {
    return { ...BOARD_SYNC_SEED.overrides, ...local };
}

/** 本机的划线/注释 + 仓库自带的（同一张纸按段合并：本机有的字段覆盖仓库那份） */
export function withSeedEdits(local: PaperEdits): PaperEdits {
    const out: PaperEdits = {};
    const keys = new Set([...Object.keys(BOARD_SYNC_SEED.edits), ...Object.keys(local)]);
    for (const key of keys) {
        const blocks: PaperDocEdit = {};
        const seedDoc = BOARD_SYNC_SEED.edits[key] ?? {};
        const localDoc = local[key] ?? {};
        for (const bi of new Set([...Object.keys(seedDoc), ...Object.keys(localDoc)])) {
            blocks[bi] = { ...(seedDoc[bi] ?? {}), ...(localDoc[bi] ?? {}) };
        }
        if (Object.keys(blocks).length) out[key] = blocks;
    }
    return out;
}

// ── 互通包（2026-12-23）：把「改过的纸 + 划线注释」打成一个文件，电脑 ↔ 手机互相搬 ──
// 2026-12-24 起连板面布局一起带（纸的位置/槽位、便利贴、线、共识带位置、收起的线、拆封）。
// 旧包没有 boardState 字段也能正常读，只是不带布局。
export const BOARD_SYNC_TAG = "float-board-sync";
export const BOARD_SYNC_VERSION = 1;

export interface BoardSyncPack {
    /** 固定标记：导入时先认这个，认不出就不动 */
    tag: typeof BOARD_SYNC_TAG;
    version: typeof BOARD_SYNC_VERSION;
    exportedAt: number;
    /** 改过的纸：key = `材料::人`（和 overrideKey 一样） */
    overrides: PaperOverrides;
    /** 划线/注释：key = 纸的 key（和 paperEdits 的 key 一样） */
    edits: PaperEdits;
    /** 板面布局（可选：老包没有这字段） */
    boardState?: BoardState;
}

/** 导出：本机改过的纸 + 划线注释 + 板面布局，连仓库自带那份（永久入库）一起给，换设备拿到就是完整的一份 */
export function buildBoardSyncPack(): BoardSyncPack {
    const pack: BoardSyncPack = {
        tag: BOARD_SYNC_TAG,
        version: BOARD_SYNC_VERSION,
        exportedAt: Date.now(),
        overrides: withSeedOverrides(readOverrides()),
        edits: withSeedEdits(readPaperEdits()),
    };
    const boardState = readBoardState();
    if (boardState) pack.boardState = boardState;
    return pack;
}

/**
 * 读一份互通包（从 JSON 文本或已解析的对象都行）。
 * 只认本格式；缺字段的旧包/坏包返回 null，调用方不许拿它动数据。
 */
export function parseBoardSyncPack(input: unknown): BoardSyncPack | null {
    let raw: unknown = input;
    if (typeof input === "string") {
        try {
            raw = JSON.parse(input);
        } catch {
            return null;
        }
    }
    if (!raw || typeof raw !== "object") return null;
    const obj = raw as Partial<BoardSyncPack>;
    if (obj.tag !== BOARD_SYNC_TAG) return null;
    const overrides: PaperOverrides = {};
    if (obj.overrides && typeof obj.overrides === "object") {
        for (const [key, doc] of Object.entries(obj.overrides)) {
            if (doc && doc.version === 1 && doc.kind) overrides[key] = doc;
        }
    }
    const edits: PaperEdits = {};
    if (obj.edits && typeof obj.edits === "object") {
        for (const [key, doc] of Object.entries(obj.edits)) {
            if (!doc || typeof doc !== "object") continue;
            const blocks: PaperDocEdit = {};
            for (const [bi, be] of Object.entries(doc)) {
                if (!be || typeof be !== "object") continue;
                const next: PaperBlockEdit = {};
                if (typeof be.source === "string") next.source = be.source;
                else if (be.source === null) next.source = null;
                if (Array.isArray(be.spans)) {
                    next.spans = be.spans.filter(
                        (sp): sp is PaperSpan => !!sp && typeof sp.start === "number" && typeof sp.end === "number",
                    );
                }
                if (Array.isArray(be.notes)) {
                    next.notes = be.notes.filter(
                        (n): n is PaperNote => !!n && typeof n.id === "string" && typeof n.text === "string",
                    );
                }
                if (Object.keys(next).length) blocks[bi] = next;
            }
            if (Object.keys(blocks).length) edits[key] = blocks;
        }
    }
    const pack: BoardSyncPack = {
        tag: BOARD_SYNC_TAG,
        version: BOARD_SYNC_VERSION,
        exportedAt: typeof obj.exportedAt === "number" ? obj.exportedAt : 0,
        overrides,
        edits,
    };
    const boardState = normalizeBoardState(obj.boardState);
    if (boardState) pack.boardState = boardState;
    return pack;
}

/** 导入：并进本机（同一张纸两边都有改动时，导入的这份覆盖本机这份；没提到的保持不动） */
export function importBoardSyncPack(pack: BoardSyncPack): { overrides: number; edits: number; boardState: boolean } {
    const ov = readOverrides();
    for (const [key, doc] of Object.entries(pack.overrides)) ov[key] = doc;
    writeJson(OVERRIDE_KEY, ov);
    const ed = readPaperEdits();
    for (const [key, doc] of Object.entries(pack.edits)) ed[key] = doc;
    writeJson(PAPER_EDITS_KEY, ed);
    // 板面布局：这份说了算，整份覆盖本机（纸的位置/槽位、便利贴、线、共识带、拆封）
    if (pack.boardState) writeBoardState(pack.boardState);
    return {
        overrides: Object.keys(pack.overrides).length,
        edits: Object.keys(pack.edits).length,
        boardState: !!pack.boardState,
    };
}

/** 把保存的划线/注释套到当前底稿上（按段下标对齐；底稿换版也只覆写存在的段） */
export function applyPaperEdits(base: PaperDoc | undefined, edit: PaperDocEdit | undefined): PaperDoc | undefined {
    if (!base || !edit) return base;
    let touched = false;
    const blocks = base.blocks.map((b, i) => {
        const e = edit[String(i)];
        if (!e) return b;
        touched = true;
        const next = { ...b };
        if (e.source !== undefined) next.source = e.source ?? undefined;
        if (e.spans !== undefined) next.spans = e.spans;
        if (e.notes !== undefined) next.notes = e.notes;
        return next;
    });
    return touched ? { ...base, blocks } : base;
}
