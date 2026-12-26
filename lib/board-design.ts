// lib/board-design.ts
// 板面装裱：两款（透明 / 现场）。制版台里调，存本地；以后证据板直接读它。
// 只改“气质”（光、色、钉、线、纸的歪度），不改“板上有什么”。

/** 1 = 透明（背后透出房间照片）· 2 = 现场（透黑，背后看不见） */
export type BoardPresetId = 1 | 2;
export type PinId = "red" | "black" | "silver" | "amber";
export type LineId = "crimson" | "white" | "yellow";

/** 透明款背后的房间照片（public 下：暗室 + 吊灯 + 桌面） */
export const SCENE_SRC = "/board-scene.jpg";
/**
 * 手机端那张：按手机板子「可见那一条」的比例（约 2.2:1）从原图重裁 —— 完整吊灯 +
 * 完整 DETECTIVE 字母 + 桌面打字机上半截（原图 y=80 起，1754×797）。电脑端继续用原图。
 */
export const PHONE_SCENE_SRC = "/board-scene-phone.jpg";
/** 纸上的指印素材（public 下：整枚完整椭圆指纹，透明底、暗红墨；v2 换过文件，避开旧图缓存） */
export const PAPER_FINGERPRINT_SRC = "/paper-fingerprint-v2.png";

export interface BoardDesign {
    preset: BoardPresetId;
    /** 板底不透明度 0.55~0.95 */
    opacity: number;
    /** 背景模糊 0~14 */
    blur: number;
    /** 纸的投影强度 0~1 */
    shadow: number;
    /** 纸的倾斜幅度：固定 2.2 度（2026-12-15 用户定，不再给滑块） */
    tilt: number;
    /** 划痕/颗粒 0~1 */
    grain: number;
    /** 纸的黄度：固定暖白（2026-12-15 用户定，不再给滑块） */
    tint: number;
    pin: PinId;
    line: LineId;
    light: "tl" | "tr";
}

/** 固定值（2026-12-15 用户定）：暖白纸 + 2.2 度倾斜，两款预设共用 */
export const FIXED_TILT = 2.2;
export const FIXED_TINT = 0.1;

export const PRESETS: Record<BoardPresetId, { name: string; note: string; base: BoardDesign }> = {
    1: {
        name: "透明",
        note: "玻璃板 · 透出背后的房间 · 暖光",
        base: { preset: 1, opacity: 0.46, blur: 20, shadow: 0.62, tilt: FIXED_TILT, grain: 0.16, tint: FIXED_TINT, pin: "red", line: "crimson", light: "tl" },
    },
    2: {
        name: "现场",
        note: "透黑 · 背后看不见 · 纸最沉",
        base: { preset: 2, opacity: 0.93, blur: 2, shadow: 0.7, tilt: FIXED_TILT, grain: 0.28, tint: FIXED_TINT, pin: "red", line: "crimson", light: "tl" },
    },
};

export const DEFAULT_DESIGN: BoardDesign = PRESETS[1].base;

/**
 * 手机端默认款式（2026-12-26 用户报数）：照用户电脑上「透明」款调好的三项抄一份——
 * 底不透明度 30%、背景模糊 1px、投影强度 55%。电脑端不受影响（那边读制版台存在本机的款式）。
 */
export const PHONE_DESIGN: BoardDesign = { ...PRESETS[1].base, opacity: 0.3, blur: 1, shadow: 0.55 };

export const STORAGE_KEY = "board-design-v1";

/** 手机端读款式：本机没存过（手机上不能改制版台）就用 PHONE_DESIGN，存过就照存的来 */
export function loadPhoneDesign(): BoardDesign {
    try {
        if (!window.localStorage.getItem(STORAGE_KEY)) return PHONE_DESIGN;
    } catch {
        return PHONE_DESIGN;
    }
    return loadDesign();
}

export function loadDesign(): BoardDesign {
    try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (!raw) return DEFAULT_DESIGN;
        const parsed = JSON.parse(raw) as Partial<BoardDesign>;
        // 旧数据里存过 3 / 4 款（已砍掉）：不报错，归回透明款
        const preset: BoardPresetId = parsed.preset === 2 ? 2 : 1;
        // 黄度 / 倾斜已固定：旧本地数据里存过的值不认，一律归到固定值
        return { ...DEFAULT_DESIGN, ...parsed, preset, tilt: FIXED_TILT, tint: FIXED_TINT };
    } catch {
        return DEFAULT_DESIGN;
    }
}

export function saveDesign(d: BoardDesign) {
    try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(d));
    } catch {
        /* 存不上就算了，不挡人调 */
    }
}

/** 板底颜色：透明款是深灰玻璃，现场款透黑（返回 rgba） */
export function boardColor(preset: BoardPresetId, opacity: number): string {
    const rgb = preset === 2 ? "8,10,12" : "18,21,24";
    return `rgba(${rgb}, ${opacity})`;
}

/** 板上字色：两款都是深底，一律浅字 */
export function boardInk(_preset: BoardPresetId): string {
    return "#eef0ee";
}

export function lineColor(id: LineId): string {
    if (id === "white") return "rgba(240,242,244,0.72)";
    if (id === "yellow") return "rgba(226,188,84,0.85)";
    return "rgba(158,52,44,0.9)";
}

export function pinColor(id: PinId): string {
    if (id === "black") return "radial-gradient(circle at 34% 30%, #6d6f72, #1c1d1f 70%)";
    if (id === "silver") return "radial-gradient(circle at 34% 30%, #f2f4f4, #8d9295 70%)";
    if (id === "amber") return "radial-gradient(circle at 34% 30%, #ffd48a, #a86a12 70%)";
    return "radial-gradient(circle at 34% 30%, #ff8b7a, #a3271c 70%)";
}

/** 纸色：黄度 0~1 → 从冷白到牛皮 */
export function paperColor(tint: number): string {
    const r = Math.round(250 - tint * 22);
    const g = Math.round(248 - tint * 34);
    const b = Math.round(242 - tint * 66);
    return `rgb(${r}, ${g}, ${b})`;
}
