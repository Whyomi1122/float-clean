// lib/board-studio/paper-card-size.ts
// 纸上板之后在板上的尺寸（设计单位，电脑端那套）。按纸种预设，一直藏在本文件之外；
// 2026-12-26 抽出来：制版台做纸页的手机端预览要跟证据板用同一个数，不能各写一份。

export function paperCardSize(kind?: string): { w: number; h: number } {
    if (kind === "cctv_frame") return { w: 126, h: 72 };
    if (kind === "photo") return { w: 122, h: 101 };
    if (kind === "general_sticky") return { w: 64, h: 64 };
    if (kind === "general_clipping") return { w: 96, h: 115 };
    if (kind === "general_id") return { w: 96, h: 119 };
    if (kind === "general_note") return { w: 100, h: 132 };
    if (kind === "general_fax") return { w: 108, h: 140 };
    return { w: 100, h: 141 };
}
