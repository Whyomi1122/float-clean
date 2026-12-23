// lib/board-studio/paper-seed.ts —— 仓库自带（永久入库）的改过的纸 + 划线注释
//
// 来源：2026-12-23 用户从板面「互通 → 导出改过的纸」导出的 float-board-sync-2026-12-23.json。
// 读法：板面打开时把它垫在本机数据下面（见 paper-edit.ts 的 withSeedEdits / withSeedOverrides），
// 同一张纸 / 同一段本机有字段时以本机为准；要更新这份数据，重新导出互通包替换这里的内容再发版。

import type { BoardSyncPack } from "./paper-edit";

export const BOARD_SYNC_SEED: BoardSyncPack = {
    tag: "float-board-sync",
    version: 1,
    exportedAt: 1798016538112,
    overrides: {},
    edits: {
        "kim:E-06": {
            "0": {
                spans: [
                    { start: 0, end: 21, source: "我" },
                    { start: 0, end: 21, source: "我" },
                    { start: 0, end: 21 },
                    { start: 0, end: 21 },
                ],
            },
            "1": {
                spans: [
                    { start: 0, end: 12, source: "我" },
                    { start: 0, end: 13, source: "我" },
                    { start: 0, end: 13 },
                    { start: 0, end: 13 },
                ],
            },
        },
        "kim:E-02": {
            "2": {
                spans: [{ start: 0, end: 10, source: "我" }],
                notes: [
                    {
                        id: "nmxzngwootwr",
                        start: 0,
                        end: 10,
                        endBlock: 3,
                        endOffset: 6,
                        text: "是否确认",
                        author: "我",
                    },
                ],
            },
            "3": {
                spans: [{ start: 0, end: 6, source: "我" }],
            },
        },
    },
};
