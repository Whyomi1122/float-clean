// lib/board-design.ts
// 板面款式：四个款 + 六个旋钮。制版台里调，存本地；以后证据板直接读它。
// 只改“气质”（光、色、钉、线、纸的歪度），不改“板上有什么”。

export type BoardPresetId = 1 | 2 | 3 | 4;
export type PinId = "red" | "black" | "silver" | "amber";
export type LineId = "crimson" | "white" | "yellow";

export interface BoardDesign {
    preset: BoardPresetId;
    /** 板底不透明度 0.55~0.95 */
    opacity: number;
    /** 背景模糊 0~14 */
    blur: number;
    /** 纸的投影强度 0~1 */
    shadow: number;
    /** 纸的倾斜幅度 0~2.5 度 */
    tilt: number;
    /** 划痕/颗粒 0~1 */
    grain: number;
    /** 纸的黄度 0~1 */
    tint: number;
    pin: PinId;
    line: LineId;
    light: "tl" | "tr";
}

export const PRESETS: Record<BoardPresetId, { name: string; note: string; base: BoardDesign }> = {
    1: {
        name: "夜班",
        note: "深灰玻璃 · 冷白 · 暗红",
        base: { preset: 1, opacity: 0.78, blur: 6, shadow: 0.55, tilt: 1.5, grain: 0.18, tint: 0.12, pin: "red", line: "crimson", light: "tl" },
    },
    2: {
        name: "现场",
        note: "钢灰哑光 · 平光 · 白线",
        base: { preset: 2, opacity: 0.88, blur: 2, shadow: 0.28, tilt: 0.8, grain: 0.32, tint: 0.06, pin: "silver", line: "white", light: "tl" },
    },
    3: {
        name: "简报",
        note: "浅灰白玻璃 · 均匀亮 · 蓝线",
        base: { preset: 3, opacity: 0.82, blur: 4, shadow: 0.35, tilt: 0.6, grain: 0.08, tint: 0.02, pin: "black", line: "white", light: "tr" },
    },
    4: {
        name: "暗房",
        note: "近黑 · 一束弱光 · 红",
        base: { preset: 4, opacity: 0.94, blur: 2, shadow: 0.7, tilt: 2, grain: 0.24, tint: 0.14, pin: "red", line: "crimson", light: "tl" },
    },
};

export const DEFAULT_DESIGN: BoardDesign = PRESETS[1].base;

export const STORAGE_KEY = "board-design-v1";

export function loadDesign(): BoardDesign {
    try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (!raw) return DEFAULT_DESIGN;
        const parsed = JSON.parse(raw) as Partial<BoardDesign>;
        return { ...DEFAULT_DESIGN, ...parsed };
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

/** 板底颜色：四款各一套（返回 rgba） */
export function boardColor(preset: BoardPresetId, opacity: number): string {
    const rgb = preset === 3 ? "228,230,232" : preset === 2 ? "44,48,52" : preset === 4 ? "8,9,10" : "18,21,24";
    return `rgba(${rgb}, ${opacity})`;
}

/** 板上字色：浅底用深字，其余用浅字 */
export function boardInk(preset: BoardPresetId): string {
    return preset === 3 ? "#1b1c1e" : "#eef0ee";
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
