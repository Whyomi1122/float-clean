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
}

export const HAND_FONTS: HandFontSpec[] = [
    { id: "other", label: "其他人（默认）", owner: "ANDONG 264" },
    { id: "yerin", label: "岳霖玉", owner: "강원교육현옥샘" },
    { id: "seongje", label: "金成帝", owner: "카페24 빛나는별" },
    { id: "hanwoo", label: "皮韩宇", owner: "심경하" },
];

/** 没填或者填了个不认识的，一律回到默认那款 */
export function resolveHandFont(font?: string): HandFontId {
    const hit = HAND_FONTS.find((item) => item.id === font);
    return hit ? hit.id : "other";
}

export function handFontClass(font?: string): string {
    return `ps-hand-${resolveHandFont(font)}`;
}
