// lib/case-engine/board.ts
// 证据板：一块板 = 一个案子。AI 只决定「这份材料在谁手上、进哪个槽」，坐标全部由规则算。
// 纯函数，不碰存储、不碰 React（可自测）。

import type { BoardCard, BoardSlot, CaseBoard, CaseEvidence, CaseIdentity, CaseSession } from "./types";

/** 画布（横屏）：1400 × 1000 单位 */
export const BOARD_W = 1400;
export const BOARD_H = 1000;

export const IDENTITIES: CaseIdentity[] = ["wolinyu", "pi", "kim"];

/** 三列的左边界（第 4 块留给共识带） */
export function columnX(owner: CaseIdentity): number {
    return 36 + IDENTITIES.indexOf(owner) * 314;
}
export const COL_W = 300;
export const SHARED_X = 980;
export const SHARED_W = 384;

export const CARD_W = 190;
export const CARD_H = 260;

/** 每个槽在该列里的起点 y（同一槽内叠着排） */
const SLOT_Y: Record<BoardSlot, number> = {
    intake: 128,
    reading: 356,
    conclusion: 596,
    shared: 150,
    archive: 840,
};

/** 叠放：每张错开一点，看起来像一堆纸而不是列表 */
export function cardPosition(card: BoardCard): { x: number; y: number; rotate: number } {
    if (card.slot === "shared") {
        return { x: SHARED_X + (card.order % 2) * 150, y: SLOT_Y.shared + Math.floor(card.order / 2) * 96, rotate: 0 };
    }
    if (card.slot === "archive") {
        return { x: BOARD_W - 250 + (card.order % 3) * 14, y: SLOT_Y.archive + Math.floor(card.order / 3) * 30, rotate: 0 };
    }
    const base = columnX(card.owner) + 24;
    const step = card.slot === "reading" ? 18 : 10;
    const n = card.order % 3;
    return {
        x: base + n * step,
        y: SLOT_Y[card.slot] + n * 8,
        rotate: card.slot === "reading" ? 1.5 : 0,
    };
}

/** 材料五态 → 板上的槽（打回、未授权一律不上板） */
export function slotOf(state: string | undefined): BoardSlot | null {
    if (state === "held") return "intake";
    if (state === "opened") return "reading";
    if (state === "archived") return "archive";
    return null;
}

/** 从当前 session 的材料里算出一个人的卡 */
export function cardsFor(
    pkg: { evidence: CaseEvidence[] },
    session: CaseSession,
    owner: CaseIdentity,
): BoardCard[] {
    const out: BoardCard[] = [];
    let order = 0;
    for (const ev of pkg.evidence) {
        const m = session.materials[ev.id];
        if (!m) continue;
        const slot = slotOf(m.state);
        if (!slot) continue;
        out.push({ evidenceId: ev.id, owner, slot, order: order++ });
    }
    return out;
}

/** 三个人都读过的材料 → 共识带 */
export function sharedCards(pkg: { evidence: CaseEvidence[] }, session: CaseSession, revealed: CaseIdentity[]): BoardCard[] {
    const out: BoardCard[] = [];
    let order = 0;
    if (revealed.length < 2) return out;
    // 目前只有玩家自己的账本是真的；等别人的账本接进来，这里改成三份取交集
    for (const ev of pkg.evidence) {
        const m = session.materials[ev.id];
        if (!m || m.state !== "opened") continue;
        out.push({ evidenceId: ev.id, owner: "wolinyu", slot: "shared", order: order++ });
    }
    return out;
}

export function createBoard(caseId: string, now: number = Date.now()): CaseBoard {
    return {
        id: `board-${caseId}-${now}`,
        caseId,
        status: "active",
        theme: { preset: 1, pin: "red", line: "crimson" },
        cards: [],
        links: [],
        revealed: ["wolinyu"],
        createdAt: now,
    };
}

/** 没有板就补一块（老存档也能直接进板） */
export function ensureBoard(session: CaseSession, now: number = Date.now()): CaseSession {
    if (session.board) return session;
    return { ...session, board: createBoard(session.caseId, now), updatedAt: now };
}

/** 重新算一遍三个人各自的卡 */
export function rebuildBoard(pkg: { evidence: CaseEvidence[] }, session: CaseSession): CaseBoard {
    const board = session.board ?? createBoard(session.caseId);
    const revealed: CaseIdentity[] = board.revealed.length ? board.revealed : ["wolinyu"];
    const next: BoardCard[] = [];
    for (const who of IDENTITIES) {
        if (!revealed.includes(who)) continue;
        next.push(...cardsFor(pkg, session, who));
    }
    next.push(...sharedCards(pkg, session, revealed));
    return { ...board, cards: next };
}

/** 某个人是否已向玩家公开（单向：只挡玩家这一侧） */
export function isRevealed(board: CaseBoard | undefined, who: CaseIdentity): boolean {
    if (!board) return who === "wolinyu";
    return board.revealed.includes(who);
}
