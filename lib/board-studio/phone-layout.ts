// lib/board-studio/phone-layout.ts
// 手机端板面的尺寸（2026-12-26 用户定）：手机端自己一版尺寸，纸里的文字内容跟电脑端是同一份。
// 这一套只在手机端生效，在电脑制版台的「手机端」页签里调；电脑端板面完全不受影响。
// 预设值按用户给的手机截图量的：板子占屏宽 70%（676/960），纸宽高各 0.75，字放 1.5 倍。

export interface PhoneLayout {
    /** 手机端板子宽度占屏幕宽的比例（1 = 铺满屏宽）。预设 0.70 */
    boardWidthRatio: number;
    /** 纸宽系数（1 = 电脑端那张纸的宽）。预设 0.75 */
    paperW: number;
    /** 纸高系数（1 = 电脑端那张纸的高）。预设 0.75 */
    paperH: number;
    /** 纸里的字相对放大（1 = 电脑端一样）。预设 1.5 */
    fontScale: number;
}

export const PHONE_LAYOUT_DEFAULT: PhoneLayout = {
    boardWidthRatio: 0.7,
    paperW: 0.75,
    paperH: 0.75,
    fontScale: 1.5,
};

export const PHONE_LAYOUT_KEY = "board-studio:phone-layout:v1";

const clampNum = (v: unknown, lo: number, hi: number, fallback: number): number => {
    const n = typeof v === "number" && Number.isFinite(v) ? v : fallback;
    return Math.min(hi, Math.max(lo, n));
};

/** 归一化：新字段一律可选，读不到就用预设，越界钳回来（旧数据 / 手改过的文件都能读） */
export function normalizePhoneLayout(raw: Partial<PhoneLayout> | null | undefined): PhoneLayout {
    const d = PHONE_LAYOUT_DEFAULT;
    return {
        boardWidthRatio: clampNum(raw?.boardWidthRatio, 0.4, 1.2, d.boardWidthRatio),
        paperW: clampNum(raw?.paperW, 0.4, 1.4, d.paperW),
        paperH: clampNum(raw?.paperH, 0.4, 1.4, d.paperH),
        fontScale: clampNum(raw?.fontScale, 1, 3, d.fontScale),
    };
}

export function loadPhoneLayout(): PhoneLayout {
    try {
        const raw = window.localStorage.getItem(PHONE_LAYOUT_KEY);
        if (!raw) return PHONE_LAYOUT_DEFAULT;
        return normalizePhoneLayout(JSON.parse(raw) as Partial<PhoneLayout>);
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
