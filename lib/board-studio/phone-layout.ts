// lib/board-studio/phone-layout.ts
// 手机端板面的尺寸（2026-12-26 用户定）：手机端自己一版尺寸，纸里的文字内容跟电脑端是同一份。
// 一套板子尺寸（整块板占屏宽）+ 按「纸种」各一套纸尺寸（纸宽 / 纸高 / 字大小），
// 不按单张纸配（每张纸配做不完）——纸种就是文书种类（判决书 / 笔录 / 照片 / 监控截图…），
// 每一种的电脑端纸尺寸早就在 paperCardSize 里预设好了，这里只乘手机端的系数。
// 这套只在手机端生效，在电脑制版台的「做纸」页面里调；电脑端板面完全不受影响。

import { ORG_KINDS, PAPER_KIND_LABEL, type PaperKind } from "@/lib/paper-studio/types";

export interface PhonePaperSize {
    /** 纸宽系数（1 = 电脑端这个纸种那张纸的宽）。预设 0.75 */
    paperW: number;
    /** 纸高系数（1 = 电脑端这个纸种那张纸的高）。预设 0.75 */
    paperH: number;
    /** 纸里的字相对放大（1 = 电脑端一样）。预设 1.5 */
    fontScale: number;
}

export const PHONE_PAPER_DEFAULT: PhonePaperSize = {
    paperW: 0.75,
    paperH: 0.75,
    fontScale: 1.5,
};

export const ALL_PAPER_KINDS = Object.keys(PAPER_KIND_LABEL) as PaperKind[];

/** 图片类纸种：手机端按图片单独算大小，不吃文字材料的预设（2026-12-26 用户：照片/监控截图不用动） */
export const PHONE_IMAGE_KINDS: PaperKind[] = ["photo", "cctv_frame"];

/**
 * 2026-12-26 用户批量定的预设：首尔中央地方检察厅 + 首尔警察署的**文字材料**统一用
 * 纸宽 82% / 纸高 76% / 字 155%（她截图里试出来的那套）。按 ORG_KINDS 自动取，以后加纸种也跟着走。
 * 法院 / 医院 / 通用那几组还没定，继续用 PHONE_PAPER_DEFAULT。
 */
export const PHONE_PAPER_PRESETS: Partial<Record<PaperKind, PhonePaperSize>> = (() => {
    const v: PhonePaperSize = { paperW: 0.82, paperH: 0.76, fontScale: 1.55 };
    const out: Partial<Record<PaperKind, PhonePaperSize>> = {};
    for (const org of ["prosecution", "police"] as const) {
        for (const k of ORG_KINDS[org]) {
            if (PHONE_IMAGE_KINDS.includes(k)) continue;
            out[k] = { ...v };
        }
    }
    return out;
})();

/** 某个纸种的出厂预设（有机构预设就用机构的，没有就用 PHONE_PAPER_DEFAULT） */
export function presetPaperOf(kind?: string): PhonePaperSize {
    const p = kind ? PHONE_PAPER_PRESETS[kind as PaperKind] : undefined;
    return p ? { ...p } : { ...PHONE_PAPER_DEFAULT };
}

export interface PhoneLayout {
    /** 手机端板子宽度占屏幕宽的比例（1 = 铺满屏宽）。预设 0.70 —— 按用户截图量的 676/960 */
    boardWidthRatio: number;
    /**
     * 手机端板子在呈现窗口里的上下位置（2026-12-27 用户定）：
     * 0 = 贴顶（板子上沿 / 列头全露）· 1 = 贴底 · 0.5 = 上下居中。
     * 没填 = 上下居中（老数据行为不变）。在电脑制版台「手机端预览」里按住空白上下拖来定，
     * 手机端只读、照这个位置摆（背景图固定铺在窗口上，不跟着挪）。
     */
    boardTop?: number;
    /** 按纸种各一套纸尺寸；没配过的纸种用 PHONE_PAPER_DEFAULT */
    papers: Partial<Record<PaperKind, PhonePaperSize>>;
}

export const PHONE_LAYOUT_DEFAULT: PhoneLayout = {
    boardWidthRatio: 0.7,
    papers: {},
};

export const PHONE_LAYOUT_KEY = "board-studio:phone-layout:v2";
const PHONE_LAYOUT_KEY_V1 = "board-studio:phone-layout:v1";

const clampNum = (v: unknown, lo: number, hi: number, fallback: number): number => {
    const n = typeof v === "number" && Number.isFinite(v) ? v : fallback;
    return Math.min(hi, Math.max(lo, n));
};

function normPaper(raw: unknown): PhonePaperSize {
    const r = (raw && typeof raw === "object" ? raw : {}) as Partial<PhonePaperSize>;
    return {
        paperW: clampNum(r.paperW, 0.4, 1.4, PHONE_PAPER_DEFAULT.paperW),
        paperH: clampNum(r.paperH, 0.4, 1.4, PHONE_PAPER_DEFAULT.paperH),
        fontScale: clampNum(r.fontScale, 1, 3, PHONE_PAPER_DEFAULT.fontScale),
    };
}

/** 某个纸种在手机端的纸尺寸；自己调过 = 用调的，没调过 = 该纸种的预设 */
export function phonePaperOf(pl: PhoneLayout | null | undefined, kind?: string): PhonePaperSize {
    const p = kind ? pl?.papers?.[kind as PaperKind] : undefined;
    return p ? p : presetPaperOf(kind);
}

/**
 * 归一化：老版本是「全局一套 paperW/paperH/fontScale」，读到就摊给每种纸（之后各调各的）；
 * 越界钳回来，脏数据不崩。
 */
export function normalizePhoneLayout(raw: unknown): PhoneLayout {
    const r = (raw && typeof raw === "object" ? raw : {}) as Partial<PhoneLayout> & Partial<PhonePaperSize>;
    const boardWidthRatio = clampNum(r.boardWidthRatio, 0.4, 1.2, PHONE_LAYOUT_DEFAULT.boardWidthRatio);
    const papers: Partial<Record<PaperKind, PhonePaperSize>> = {};
    if (r.papers && typeof r.papers === "object") {
        for (const k of Object.keys(r.papers)) papers[k as PaperKind] = normPaper(r.papers[k as PaperKind]);
    } else if (typeof r.paperW === "number" || typeof r.paperH === "number" || typeof r.fontScale === "number") {
        const flat = normPaper(r);
        for (const k of ALL_PAPER_KINDS) papers[k] = { ...flat };
    }
    const layout: PhoneLayout = { boardWidthRatio, papers };
    // 上下位置：可选字段，没填就保持「上下居中」；脏值钳回 0~1
    if (typeof r.boardTop === "number" && Number.isFinite(r.boardTop)) {
        layout.boardTop = clampNum(r.boardTop, 0, 1, 0.5);
    }
    return layout;
}

export function loadPhoneLayout(): PhoneLayout {
    try {
        const ls = window.localStorage;
        const raw2 = ls.getItem(PHONE_LAYOUT_KEY);
        if (raw2) return normalizePhoneLayout(JSON.parse(raw2));
        const raw1 = ls.getItem(PHONE_LAYOUT_KEY_V1);
        if (!raw1) return PHONE_LAYOUT_DEFAULT;
        // 老版（v1）：先把「全局一套」摊成每种纸一样的值 → 这批值和新的机构预设打架，
        // 所以预设覆盖的纸种（检察厅 / 警察署的文字材料）丢掉，改用预设；其他纸种你之前调过的照旧留着。
        const old = normalizePhoneLayout(JSON.parse(raw1));
        const layout: PhoneLayout = {
            boardWidthRatio: old.boardWidthRatio,
            papers: { ...old.papers },
        };
        for (const k of Object.keys(PHONE_PAPER_PRESETS)) delete layout.papers[k as PaperKind];
        savePhoneLayout(layout);
        return layout;
    } catch {
        return PHONE_LAYOUT_DEFAULT;
    }
}

export function savePhoneLayout(l: PhoneLayout) {
    try {
        window.localStorage.setItem(PHONE_LAYOUT_KEY, JSON.stringify(normalizePhoneLayout(l)));
    } catch {
        /* 存不上就算了，不挡人调 */
    }
}
