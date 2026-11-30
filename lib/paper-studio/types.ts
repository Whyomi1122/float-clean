/**
 * 制版台 · 纸张数据契约
 *
 * 设计原则（见 测试用\陪你破案项目\09 §十二）：
 *  - 一份纸 = `纸张 × 机构 + 值`
 *  - 骨架（有哪些坑位）与样式（底纹/字体/行距）分开
 *  - 渲染器只有一套：制版台预览与实机阅读必须共用 <PaperSheet />
 *  - 空字段不崩版：渲染成灰线 / 留白
 */

/** 纸张种类（骨架） */
export type PaperKind = "court" | "police" | "prosec" | "medical" | "photo";

/** 发文机构（样式 + 抬头 + 文号规则） */
export type OrgId = "court" | "prosecution" | "police" | "hospital";

export type PaperTone = "white" | "cream" | "dark";

/** 版式：公文居中 / 卷宗打字机 / 表格 */
export type PaperLayout = "official" | "typewriter" | "table";

/** 正文块 */
export type PaperBlockType = "p" | "hl" | "q" | "gap" | "time";

export interface PaperBlock {
    type: PaperBlockType;
    text: string;
}

/** 键值行（骨架固定项 / 自定义行共用） */
export interface PaperLine {
    k: string;
    v: string;
}

export interface PaperDoc {
    version: 1;
    kind: PaperKind;
    orgId: OrgId;
    /** 大标题，如「判 決 書」「피의자신문조서」 */
    title: string;
    /** 文号，如 2027고합147 */
    no: string;
    /** 页次，如 p.2 / 5 */
    pageLabel: string;
    /** 骨架固定项（被告人 / 讯问时间 …） */
    meta: PaperLine[];
    /** 正文块（顺序即排版顺序） */
    blocks: PaperBlock[];
    /** 自定义行（≤12 行，单行 ≤40 字） */
    extras: PaperLine[];
    /** 签名栏（两格三格都行） */
    signs: PaperLine[];
    /** 落款日期 */
    date: string;
    /** 页脚一行 */
    footer: string;
    tone: PaperTone;
    layout: PaperLayout;
}

export const PAPER_KIND_LABEL: Record<PaperKind, string> = {
    court: "法院 · 判决书",
    police: "警署 · 讯问笔录",
    prosec: "检署 · 侦查报告",
    medical: "医院 · 诊断书",
    photo: "现场 · 照片",
};

export const PAPER_TONE_LABEL: Record<PaperTone, string> = {
    white: "白纸",
    cream: "米黄",
    dark: "深色",
};

export const PAPER_LAYOUT_LABEL: Record<PaperLayout, string> = {
    official: "公文居中",
    typewriter: "卷宗打字机",
    table: "表格",
};

/** 自定义行上限 */
export const MAX_EXTRA_LINES = 12;
export const MAX_EXTRA_LINE_LEN = 40;

export function clampExtraLines(lines: PaperLine[]): PaperLine[] {
    return lines.slice(0, MAX_EXTRA_LINES).map((line) => ({
        k: line.k.slice(0, MAX_EXTRA_LINE_LEN),
        v: line.v.slice(0, MAX_EXTRA_LINE_LEN),
    }));
}
