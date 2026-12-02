/**
 * 手写笔迹 —— 纯粹是「谁的字」，纯展示用。
 * 这些字体永远不进提示词、不参与剧情，只是让署名看起来像不同的人写的。
 *
 * 字库已经子集化（常用韩文音节 + 拉丁 + 标点），放在 public/fonts/hand-*.woff2，
 * 只有真的渲染到署名时浏览器才下载。
 */
export type HandFontId = "other" | "yerin" | "seongje" | "hanwoo";

export interface HandFontSpec {
    id: HandFontId;
    /** 制版台下拉里显示的名字 */
    label: string;
    /** 原字体名，方便以后换字库时对照 */
    owner: string;
    /** 对应的 CSS 类（每类在 paper-studio.css 里绑一个 hand-*.woff2） */
    className: string;
}

/**
 * 2026-12-02 按用户口径重排（只影响制版台署名，跟剧情无关）：
 *   皮韩宇 = SimKyungha / 金成帝 = ANDONG 264 /
 *   岳霖玉（反80） = gangwoneduhyeonokt / 通用 = Cafe24Shiningstar
 * 字库文件本身没换，只是“谁用哪一款”换回来了。
 */
export const HAND_FONTS: HandFontSpec[] = [
    { id: "other", label: "通用（其他人）", owner: "Cafe24Shiningstar", className: "ps-hand-seongje" },
    {
        id: "yerin",
        label: "岳霖玉（反80）",
        owner: "gangwoneduhyeonokt（강원교육현옥샘）",
        className: "ps-hand-yerin",
    },
    { id: "seongje", label: "金成帝", owner: "ANDONG 264", className: "ps-hand-other" },
    { id: "hanwoo", label: "皮韩宇", owner: "SimKyungha（심경하）", className: "ps-hand-hanwoo" },
];

/** 取完整规格（制版台下拉、渲染都用它） */
export function resolveHandFontSpec(font?: string): HandFontSpec {
    return HAND_FONTS.find((item) => item.id === font) ?? HAND_FONTS[0];
}

/** 只要 id 时用这个 */
export function resolveHandFont(font?: string): HandFontId {
    return resolveHandFontSpec(font).id;
}

export function handFontClass(font?: string): string {
    return resolveHandFontSpec(font).className;
}
