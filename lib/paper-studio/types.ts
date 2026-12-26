/**
 * 制版台 · 纸张数据契约
 *
 * 设计原则（见 测试用\陪你破案项目\09 §十二）：
 *  - 一份纸 = `纸张 × 机构 + 值`
 *  - 骨架（有哪些坑位）与样式（底纹/字体/行距）分开
 *  - 渲染器只有一套：制版台预览与实机阅读必须共用 <PaperSheet />
 *  - 空字段不崩版：渲染成灰线 / 留白
 *  - 文字口径：中文主导、韩文辅助（kSub / titleSub），AI 解析时负责补翻译
 */

import type { HandFontId } from "./hand-fonts";

/** 纸张种类（骨架） */
export type PaperKind =
    | "court"
    | "court_assign"
    | "court_summons"
    | "court_decision"
    | "court_warrant"
    | "court_record"
    | "court_schedule"
    | "court_service"
    | "prosec"
    | "prosec_indict"
    | "prosec_noncharge"
    | "prosec_transfer"
    | "prosec_arrest"
    | "prosec_visit"
    | "police"
    | "police_statement"
    | "police_inspection"
    | "police_search"
    | "police_seizure"
    | "police_cctv"
    | "police_call"
    | "police_report"
    | "police_duty"
    | "police_attendance"
    | "medical"
    | "hospital_er"
    | "hospital_prescription"
    | "hospital_receipt"
    | "general_cover"
    | "general_fax"
    | "general_receipt"
    | "general_sticky"
    | "general_note"
    | "general_clipping"
    | "general_id"
    | "cctv_frame"
    | "photo";

/** 发文机构（样式 + 抬头 + 文号规则） */
export type OrgId = "court" | "prosecution" | "police" | "hospital" | "general";

export type PaperTone = "white" | "cream" | "dark";

/** 版式：公文居中 / 卷宗打字机 / 表格 / 便笺 / 传真件 */
export type PaperLayout = "official" | "typewriter" | "table" | "note" | "fax";

/** 正文块：正文 / 小标题 / 引语 / 缺页线 / 时间戳 / 表格 */
export type PaperBlockType = "p" | "hl" | "q" | "gap" | "time" | "table";

export interface PaperBlock {
    type: PaperBlockType;
    text: string;
    /** 小标题的韩文小标（只对 hl 生效） */
    sub?: string;
    /** 这段内容来自谁（共识合并件用）：纸上标一个【金成帝】小签 */
    source?: string;
    /**
     * 字级来源：只给几个字上色（划中的那半句归谁）。
     * 不给就整段用 source；两个都没有就是无色。
     * 重叠时后面的盖前面的（先做出来看效果，规则可调）。
     */
    spans?: PaperSpan[];
    /** 挂在选中的几个字上的便条：纸上显示为一个小上标，点开看内容 */
    notes?: PaperNote[];
}

/** 一段字里的便条：绑在 start/end 这几个字后面 */
export interface PaperNote {
    id: string;
    start: number;
    end: number;
    text: string;
    /** 谁写的（我 / 皮韩宇 / 金成帝） */
    author?: string;
    /**
     * 跨段注释（可选）：起段用 start…end（end 收到起段段尾），末段下标与末段里的终点放这里。
     * 单段注释不给这两个字段，旧数据照常读。
     */
    endBlock?: number;
    endOffset?: number;
}

/** 一段字里的字符级标记：start/end 是 text 里的下标，左闭右开 */
export interface PaperSpan {
    start: number;
    end: number;
    /** 这段字来自谁 */
    source?: string;
}

/** 键值行：k 主显示（中文），kSub 韩文辅助小字 */
export interface PaperLine {
    k: string;
    kSub?: string;
    v: string;
}

/** 签名栏一格：字体签名（默认）、印刷体，或指印 */
export interface PaperSign {
    k: string;
    kSub?: string;
    v: string;
    /** hand = 手写体（楷体栈），ink = 印刷体，print = 指印（盖指纹图，不排字） */
    style?: "hand" | "ink" | "print";
    /** 谁的笔迹，见 hand-fonts.ts；纯展示，不进提示词 */
    font?: HandFontId;
}

export type SealShape = "round" | "oval" | "square";

export interface PaperSealSpec {
    /** 上弧机构名（韩文）；不给＝章面不带弧字（通用章） */
    arc?: string;
    /** 章面文字 */
    text: string;
    shape: SealShape;
    color: string;
    /** 内圈：double＝双圈（法院/检察），single＝单圈（医院/通用） */
    ring?: "double" | "single";
}

export interface PaperDoc {
    version: 1;
    kind: PaperKind;
    orgId: OrgId;
    /**
     * 抬头上的机构名：这张纸属于哪个机关。
     * 不给就照抄该机构的预设名。案子发生在哪个署，就写哪个署，不能一律用预设的。
     */
    orgName?: string;
    /** 抬头的韩文机构名，同样可不给 */
    orgKo?: string;
    /** 大标题（主显示） */
    title: string;
    /** 标题辅助小字（韩文） */
    titleSub?: string;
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
    signs: PaperSign[];
    /** 落款日期 */
    date: string;
    /** 印章（不给就用机构默认章） */
    seal?: PaperSealSpec;
    /** 页脚一行 */
    footer: string;
    tone: PaperTone;
    layout: PaperLayout;
    /**
     * 照片类画面（只对 kind === "photo" 生效，可选）：
     * "clipboard"＝照片里是一块写字板；不给就当画不出来，退回灰色斜杠底。
     */
    scene?: "clipboard";
}

export const PAPER_KIND_LABEL: Record<PaperKind, string> = {
    court: "判决书",
    court_assign: "通译指定决定",
    court_summons: "被告人传票",
    court_decision: "决定书",
    court_warrant: "拘捕令状",
    court_record: "审判笔录",
    court_schedule: "审判期日",
    court_service: "送达证书",
    prosec: "侦查报告",
    prosec_indict: "起诉书",
    prosec_noncharge: "不起诉通知",
    prosec_transfer: "案卷移送目录",
    prosec_arrest: "提请批捕书",
    prosec_visit: "接见记录",
    police: "讯问笔录",
    police_statement: "陈述笔录",
    police_inspection: "现场勘验笔录",
    police_search: "搜查记录",
    police_seizure: "扣押清单",
    police_cctv: "监控调取确认书",
    police_call: "通话详单",
    police_report: "报案回执",
    police_duty: "值班表",
    police_attendance: "在场人员记录",
    medical: "诊断书",
    hospital_er: "急诊记录",
    hospital_prescription: "处方笺",
    hospital_receipt: "医疗费收据",
    general_cover: "束卷封皮",
    general_fax: "传真件",
    general_receipt: "收据条",
    general_sticky: "便利贴",
    general_note: "手写字条",
    general_clipping: "新闻剪报",
    general_id: "证件",
    cctv_frame: "监控截图",
    photo: "现场照片",
};

export const PAPER_TONE_LABEL: Record<PaperTone, string> = {
    white: "白纸",
    cream: "米黄",
    dark: "深色",
};

export const PAPER_LAYOUT_LABEL: Record<PaperLayout, string> = {
    official: "公文居中",
    typewriter: "卷宗打字机",
    table: "表格文书",
    note: "便笺",
    fax: "传真件",
};

/** 每个机构名下已做的文书种类 */
export const ORG_KINDS: Record<OrgId, PaperKind[]> = {
    court: [
        "court",
        "court_assign",
        "court_summons",
        "court_decision",
        "court_warrant",
        "court_record",
        "court_schedule",
        "court_service",
    ],
    prosecution: [
        "prosec_indict",
        "prosec",
        "prosec_noncharge",
        "prosec_transfer",
        "prosec_arrest",
        "prosec_visit",
    ],
    police: [
        "police",
        "police_statement",
        "police_inspection",
        "police_search",
        "police_seizure",
        "police_cctv",
        "police_call",
        "police_report",
        "police_duty",
        "police_attendance",
        "cctv_frame",
        "photo",
    ],
    hospital: ["medical", "hospital_er", "hospital_prescription", "hospital_receipt"],
    general: [
        "general_cover",
        "general_fax",
        "general_receipt",
        "general_sticky",
        "general_note",
        "general_clipping",
        "general_id",
    ],
};

/** 规划中、还没做的文书种类（灰掉，点击提示） */
export const PLANNED_KINDS: Record<OrgId, string[]> = {
    court: ["通知书", "证据目录", "执行令"],
    prosecution: ["起诉状（简式）", "抗诉书", "补充侦查提纲"],
    police: ["解剖鉴定书", "指认笔录", "扣押物返还清单"],
    hospital: ["住院记录", "手术记录", "影像报告"],
    general: [],
};

/**
 * 不盖章的纸（2026-12-02 定）：便条类一律不盖，只有正式文书才盖章。
 * 通用组里只有「传真件」盖（盖的是对方机构章）。
 */
export const NO_SEAL_KINDS: PaperKind[] = [
    "general_cover",
    "general_receipt",
    "general_sticky",
    "general_note",
    "general_clipping",
    "general_id",
    "cctv_frame",
    "photo",
];

/** 自定义行上限 */
export const MAX_EXTRA_LINES = 12;
export const MAX_EXTRA_LINE_LEN = 40;

/**
 * 小标题排版归一（只在渲染时套用，不改用户填的值）：
 * 2~4 个纯汉字且无编号标点的，字间补全角空格 ——「理由」→「理　由」；
 * 带编号或标点的（「一、犯罪事实」）原样保留。
 * 这样删掉空格也不会丢版式，AI 吐出来的小标题也自动对齐。
 */
export function formatHeading(text: string): string {
    const bare = text.replace(/\s+/g, "");
    if (!bare) return "";
    if (/^[\u4e00-\u9fa5]{2,4}$/.test(bare)) return bare.split("").join("\u3000");
    return text.trim();
}

export function clampExtraLines(lines: PaperLine[]): PaperLine[] {
    return lines.slice(0, MAX_EXTRA_LINES).map((line) => ({
        k: line.k.slice(0, MAX_EXTRA_LINE_LEN),
        kSub: line.kSub,
        v: line.v.slice(0, MAX_EXTRA_LINE_LEN),
    }));
}
