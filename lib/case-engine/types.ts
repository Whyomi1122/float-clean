// lib/case-engine/types.ts
// 案件 App 的数据契约（方案见《09 · 现行方案》§八）。
// 只放类型，不放实现；加案子只加一个 cases/<id>.ts，不改这里。

import type { PaperDoc } from "@/lib/paper-studio/types";

/** 三个自机身份（一人一台手机＝三人各一份账本） */
export type CaseIdentity = "wolinyu" | "pi" | "kim";

export type CaseActId = "investigate" | "prosecute" | "trial";

/** 证据权限：已授权 / 待授权 / 非常规获得（偷窥、私下拿）/ 锁死 */
export type CaseAccess = "granted" | "pending" | "obtained" | "locked";

/** 争点所属层：现场 / 程序 / 语义 */
export type CaseLayer = "scene" | "procedure" | "semantics";

export interface CaseEvidenceCheck {
    /** 按钮上显示的动词，如「对帧」 */
    label: string;
    /** 核一次扣多少分钟（缺省＝不扣） */
    minutes?: number;
    /** 核出来的结果（零 AI，纯文本） */
    result: string;
}

export interface CaseEvidenceAsk {
    /** 向谁求 */
    to: CaseIdentity | "court";
    /** 草的底稿（玩家可改，再发） */
    draft: string;
}

/** 节选正文：按原文排版，缺页处写成一条横线（遮蔽来自材料本身，不是系统锁） */
export type CaseExcerptBlock = { kind: "p"; text: string } | { kind: "gap"; text: string } | { kind: "q"; text: string };

export interface CaseExcerpt {
    /** 页眉左边的卷名，如「경찰 조서 现场笔录」 */
    head: string;
    /** 页眉右边的页码，如「p.2 / p.5 / p.9」 */
    pages: string;
    blocks: CaseExcerptBlock[];
}

/** 三层批注：现场层 / 程序层 / 语义层；mine＝自己写的 */
export interface CaseNote {
    who: string;
    layer: CaseLayer;
    text: string;
    mine?: boolean;
}

export interface CaseEvidence {
    id: string;
    name: string;
    /** 有就用制版台那张真纸渲染（2026-12-02：纸与材料同一份数据），没有才退回 excerpt/desc */
    paper?: PaperDoc;
    /** 按人分开的原件：同一份材料落到不同人手里，内容不一样（各自只拿到自己那几页） */
    paperByOwner?: Partial<Record<CaseIdentity, PaperDoc>>;
    /** 共识合并件：同一份材料被多人持有后合成的完整纸张（正文每段都带 source） */
    mergedPaper?: PaperDoc;
    /** 剧情里更常出现的叫法（用于「剧情把材料递到手」的识别）；不给＝只认 name */
    aliases?: string[];
    /** 页眉上的节选标记，如「节选 · 2027고합0147 · 3/7 页起」 */
    sectionMark?: string;
    /** 材料正文节选（60~200 字，AI 不许改） */
    desc: string;
    /** 按卷宗排版的节选（有就代替 desc 显示在正文页） */
    excerpt?: CaseExcerpt;
    /** 卷宗卡上的三层批注（别人能看到的层由权限决定，v1 只给岳霖玉自己的） */
    notes?: CaseNote[];
    /** 卡上的现场照片占位（CCTV 帧） */
    photo?: { cam?: string; tc?: string };
    /** 卡尾左侧的「指向：xxx」 */
    tailLeft?: string;
    /** 没权限时卡上那句话（虚线卡） */
    lockedNote?: string;
    /** 指向哪一层争点（可多层） */
    pointsTo: CaseLayer[];
    /** 按身份给初始权限；没写＝locked */
    initialAccess: Partial<Record<CaseIdentity, CaseAccess>>;
    /** 假线索：不指向任何争点，用来把人带偏 */
    redHerring?: boolean;
    check?: CaseEvidenceCheck;
    ask?: CaseEvidenceAsk;
}

export interface CaseAct {
    id: CaseActId;
    title: string;
    /** 这一幕哪些身份可玩 */
    playableIdentities: CaseIdentity[];
    /** 本幕可用的庭间时间（分钟）；不给＝本幕不计时 */
    timeBudgetMin?: number;
}

export interface CaseEnding {
    id: string;
    title: string;
    /** 判法说明（只写判法，不写台词——台词归剧情 AI） */
    text: string;
}

export interface CasePackage {
    /** 文件夹名，如 exit9_invalid_nods */
    id: string;
    title: string;
    caseNo: string;
    meta: {
        /** 剧情内时间，如 2027-04-01 21:03 */
        date: string;
        place: string;
        deliveredBy: string;
        deliveredLine: string;
    };
    /** 真相（绝不进注入） */
    truth: string;
    acts: CaseAct[];
    evidence: CaseEvidence[];
    disputes: { layer: CaseLayer; text: string }[];
    endings: CaseEnding[];
    /** 开局待办（按依赖/重要性排序） */
    openingTodos: string[];
    /** 待办清单（v5 s9 那种：她的口气 + 为什么 + 指向哪份材料） */
    todos?: CaseTodo[];
    /** 时间线（v5 只在案卷底部出现，三条以内） */
    timeline?: CaseTimelineNode[];
    /** 开案前就有的通讯（v5 演示是 2 条，来自剧情预置） */
    comms?: CaseComm[];
    /** 术语小卡（核完以后解释一个词） */
    glossary?: { title: string; text: string }[];
    /** 三家模拟站点（登录后才进得了案卷） */
    sites?: CaseSite[];
    /** 两句话协议：只给事实骨架，台词归剧情 AI */
    protocol: { open: string; settle: string };
}

export interface CaseTodo {
    /** 左方块里的编号，如 E-03 / — */
    key: string;
    /** 她的口气一句话 */
    text: string;
    /** 为什么还没做 */
    why: string;
    /** 点了跳哪份材料 */
    evidenceId?: string;
    /** 这条要做的动作 */
    action?: "read" | "check" | "ask" | "note";
}

export interface CaseTimelineNode {
    at: string;
    label: string;
    /** 冲突点用蓝色针 */
    accent?: boolean;
}

export interface CaseComm {
    from: string;
    role?: string;
    at: string;
    text: string;
}

/** 三家模拟站点：法院 / 检察院 / 警察。视觉按《站点色卡 · 定稿 B 版》 */
export type CaseSiteId = "court" | "prosecution" | "police";

export interface CaseSiteRow {
    k: string;
    v: string;
    ko?: string;
}

export interface CaseSiteContent {
    /** 站内页标题，如「案件查询结果」 */
    title: string;
    ko?: string;
    /** 标题下面那行韩文案号，如「2027 고 합 0147」 */
    sub?: string;
    rows?: CaseSiteRow[];
    cards?: { title: string; ko?: string; meta: string; secret?: boolean }[];
    table?: { head: string[]; rows: string[][] };
    badge?: string;
    /** 底部按钮文案（警察站有） */
    action?: string;
}

export interface CaseSite {
    id: CaseSiteId;
    /** 站名（中文为主） */
    name: string;
    ko: string;
    /** 右上角机构小字 */
    org: string;
    /** 站内页样式：court=米白公文纸 / prosecution=浅灰蓝表格 / police=深藏青白卡 */
    style: CaseSiteId;
    /** 登录卡上的身份（这是谁的账号） */
    identity: string;
    account: string;
    /** 正常登录后看到什么 */
    content: CaseSiteContent;
    /** 正常登录能拿到的材料 */
    grants?: string[];
    /** 拿别人的口令登（偷窥）：黑暗模式 + 留痕 + 涨风险 */
    sneaky?: {
        account: string;
        content: CaseSiteContent;
        trace: string;
        risk: number;
        evidenceId?: string;
    };
}

/** 玩家私下记下的一条观察（≤60 字） */
export interface CaseObservation {
    evidenceId?: string;
    text: string;
    /** 写入时的现实时间戳 */
    at: number;
    /** 记这一条扣掉的剧情分钟 */
    minutes?: number;
}

/** 通讯＝被提交进案件 App 的剧情消息（只读节选，只增不改） */
export interface CaseCommEntry {
    from: string;
    text: string;
    at: number;
    source: "story" | "delivery";
}

/** 求的草稿：可以改、可以补，只有玩家点发送才会出去 */
export interface CaseDraft {
    evidenceId: string;
    text: string;
    at: number;
    sent: boolean;
}

/** 越界痕迹（案件与生活同一本账） */
export interface CaseTrace {
    text: string;
    at: number;
    risk: number;
}

/**
 * 材料五态（2026-12-02 用户定）：
 *   offered   递到面前，只见封皮
 *   declined  打回（对方可再递）
 *   held      收下＝未拆封（不能再打回）
 *   opened    打开＝已读（不可逆）
 *   archived  归进材料盒深处
 * 只能往前，不能回头；递来是剧情的事，收不收、看不看是玩家的事。
 */
export type MaterialState = "offered" | "declined" | "held" | "opened" | "archived";

export interface CaseMaterial {
    evidenceId: string;
    state: MaterialState;
    /** 第几次递到面前（1＝第一次；打回后对方再递会 +1） */
    offerCount: number;
    /** 最近一次状态变化的时间（现实时间） */
    at: number;
    /** 打回 / 收下时塞进输入框的那句（玩家改过的也记在这儿） */
    draft?: string;
    /** 打回的时间（给输入框上方那张小条用） */
    declinedAt?: number;
}

/** 板上五个槽（AI 只吐这个，永不吐坐标） */
export type BoardSlot = "intake" | "reading" | "conclusion" | "shared" | "archive";

export interface BoardCard {
    evidenceId: string;
    /** 这份在谁手上 */
    owner: CaseIdentity;
    slot: BoardSlot;
    /** 同一槽内的叠放次序 */
    order: number;
    /** 手动拖过的位移（有就不被规则覆盖） */
    dx?: number;
    dy?: number;
}

export interface BoardLink {
    from: string;
    to: string;
    kind: "same-source" | "manual" | "ai-suggested";
}

export interface BoardTheme {
    /** 1 夜班 / 2 现场 / 3 简报 / 4 暗房 */
    preset: 1 | 2 | 3 | 4;
    pin: "red" | "black" | "silver" | "amber";
    line: "crimson" | "white" | "yellow";
}

/** 一块板 = 一个案子；结案上架（shelved），以后还能抽回来接着钉 */
export interface CaseBoard {
    id: string;
    caseId: string;
    status: "active" | "shelved";
    theme: BoardTheme;
    cards: BoardCard[];
    links: BoardLink[];
    /** 已向玩家公开的人（单向遮盖：只挡玩家这一侧） */
    revealed: CaseIdentity[];
    createdAt: number;
    shelvedAt?: number;
}

export type CaseSessionStatus = "active" | "filed" | "noted" | "void";

export interface CaseSession {
    id: string;
    ensembleScriptId: string;
    caseId: string;
    identity: CaseIdentity;
    actId: CaseActId;
    status: CaseSessionStatus;
    /** evidenceId → 权限 */
    access: Record<string, CaseAccess>;
    checkedIds: string[];
    /** evidenceId → 材料走到哪一步（没有＝还没递到她手上） */
    materials: Record<string, CaseMaterial>;
    /** 证据板（没写＝还没开板，进板时自动补一块） */
    board?: CaseBoard;
    /** 剩余庭间分钟；null＝本幕不计时 */
    minutesLeft: number | null;
    observations: CaseObservation[];
    comms: CaseCommEntry[];
    drafts: CaseDraft[];
    traces: CaseTrace[];
    risk: number;
    todosDone: string[];
    submitted: boolean;
    endingId: string | null;
    createdAt: number;
    updatedAt: number;
}

/** 案件 App 绑定的剧本（全局设置页里选一次） */
export interface CaseBoundScript {
    id: string;
    title: string;
}