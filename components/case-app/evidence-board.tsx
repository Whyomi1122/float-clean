// components/case-app/evidence-board.tsx
// 证据板：一块虚拟画布（1400×1000）。规则算坐标，AI 只给槽位。
// 横屏：整块画布适配宽度；竖屏：折成三排（照样能用）。

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
    BOARD_H,
    BOARD_W,
    CARD_H,
    CARD_W,
    IDENTITIES,
    SHARED_W,
    SHARED_X,
    cardPosition,
    columnX,
    isRevealed,
    rebuildBoard,
} from "@/lib/case-engine/board";
import type { BoardCard, CaseEvidence, CaseIdentity, CasePackage, CaseSession } from "@/lib/case-engine/types";

const SLOT_LABEL: Record<string, string> = {
    intake: "刚拿到",
    reading: "在看",
    conclusion: "结论",
    shared: "共识",
    archive: "归档",
};

export function EvidenceBoard(props: {
    pkg: CasePackage;
    session: CaseSession;
    identity: CaseIdentity;
    labels: Record<CaseIdentity, string>;
    onOpenCard: (evidenceId: string) => void;
    onClose: () => void;
}) {
    const { pkg, session, identity, labels } = props;
    const board = useMemo(() => rebuildBoard(pkg, session), [pkg, session]);
    const wrapRef = useRef<HTMLDivElement | null>(null);
    const [scale, setScale] = useState(0.5);
    const [portrait, setPortrait] = useState(false);
    const [askTurn, setAskTurn] = useState(false);
    const [mode, setMode] = useState("浏览器");

    useEffect(() => {
        try {
            setMode(window.matchMedia("(display-mode: standalone)").matches ? "PWA" : "浏览器");
        } catch {
            /* ignore */
        }
    }, []);

    useEffect(() => {
        const measure = () => {
            const w = wrapRef.current?.clientWidth ?? 360;
            const h = wrapRef.current?.clientHeight ?? 640;
            const isPortrait = h > w;
            setPortrait(isPortrait);
            setScale(isPortrait ? Math.min(w / BOARD_W, 0.42) : Math.min(w / BOARD_W, h / BOARD_H));
        };
        measure();
        window.addEventListener("resize", measure);
        return () => window.removeEventListener("resize", measure);
    }, []);

    useEffect(() => {
        try {
            if (localStorage.getItem("case-board-orient") === null) setAskTurn(true);
        } catch {
            /* 没有 localStorage 就算了，不提示 */
        }
    }, []);

    const goLandscape = async () => {
        setAskTurn(false);
        try {
            localStorage.setItem("case-board-orient", "landscape");
        } catch {
            /* ignore */
        }
        try {
            const el = document.documentElement as HTMLElement & { requestFullscreen?: () => Promise<void> };
            await el.requestFullscreen?.();
            const so = (window.screen as Screen & { orientation?: { lock?: (o: string) => Promise<void> } }).orientation;
            await so?.lock?.("landscape");
        } catch {
            /* 安卓以外的设备锁不住，安静地算了 */
        }
    };

    const dismissAsk = () => {
        setAskTurn(false);
        try {
            localStorage.setItem("case-board-orient", "portrait");
        } catch {
            /* ignore */
        }
    };

    const byId = (id: string): CaseEvidence | undefined => pkg.evidence.find((e) => e.id === id);
    const shared = board.cards.filter((c) => c.slot === "shared");

    return (
        <div className="board-veil">
            <div className="board-top">
                <div className="board-title">
                    <b>{pkg.title}</b>
                    <span>
                        {pkg.caseNo} · 证据板
                    </span>
                </div>
                <div className="board-tabs">
                    <button type="button" className="on">
                        证据板
                    </button>
                    <button type="button" disabled title="网站面板下一批接上">
                        网站
                    </button>
                    <button type="button" onClick={props.onClose}>
                        关闭
                    </button>
                </div>
            </div>

            {askTurn && portrait && (
                <div className="board-ask">
                    <span>横过来看更清楚</span>
                    <b onClick={goLandscape}>横屏</b>
                    <b className="mut" onClick={dismissAsk}>
                        就这样
                    </b>
                </div>
            )}

            <div className="board-body" ref={wrapRef}>
                {portrait ? (
                    <div className="board-rows">
                        {IDENTITIES.map((who) => (
                            <BoardRow
                                key={who}
                                who={who}
                                label={labels[who]}
                                mine={who === identity}
                                revealed={isRevealed(board, who)}
                                cards={board.cards.filter((c) => c.owner === who && c.slot !== "shared")}
                                byId={byId}
                                onOpen={props.onOpenCard}
                            />
                        ))}
                        <div className="board-row">
                            <div className="board-rowhead">
                                <b>共识带</b>
                                <span>三个人都看过的</span>
                            </div>
                            <div className="board-strip">
                                {shared.map((c) => (
                                    <MiniCard key={c.evidenceId} card={c} ev={byId(c.evidenceId)} onOpen={props.onOpenCard} />
                                ))}
                                {shared.length === 0 && <span className="board-empty">还没有共同的结论</span>}
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="board-canvas" style={{ width: BOARD_W, height: BOARD_H, transform: `scale(${scale})` }}>
                        {IDENTITIES.map((who) => {
                            const revealed = isRevealed(board, who);
                            return (
                                <div key={who} className="board-col" style={{ left: columnX(who), top: 64 }}>
                                    <div className="board-colhead">
                                        <b>{labels[who]}</b>
                                        <span>{who === identity ? "我" : revealed ? "已公开" : "未授权"}</span>
                                    </div>
                                    {!revealed && <div className="board-locked">未授权</div>}
                                </div>
                            );
                        })}

                        <div className="board-col" style={{ left: SHARED_X, top: 64, width: SHARED_W }}>
                            <div className="board-colhead">
                                <b>共识带</b>
                                <span>三个人都看过的</span>
                            </div>
                        </div>

                        {board.cards.map((card) => {
                            const pos = cardPosition(card);
                            const ev = byId(card.evidenceId);
                            const sealed = card.slot === "intake";
                            return (
                                <button
                                    key={`${card.owner}-${card.evidenceId}-${card.slot}`}
                                    type="button"
                                    className={`board-card${sealed ? " sealed" : ""}`}
                                    style={{
                                        left: pos.x + (card.dx ?? 0),
                                        top: pos.y + (card.dy ?? 0),
                                        width: CARD_W,
                                        height: CARD_H,
                                        transform: `rotate(${pos.rotate}deg)`,
                                    }}
                                    onClick={() => props.onOpenCard(card.evidenceId)}
                                >
                                    <i className="board-pin" />
                                    <span className="board-card-id">{ev?.id ?? card.evidenceId}</span>
                                    <b>{sealed ? "未拆封" : ev?.name ?? ""}</b>
                                    <span className="board-card-mark">{ev?.sectionMark ?? ""}</span>
                                </button>
                            );
                        })}
                    </div>
                )}
            </div>

            <div className="board-foot">
                <span>{SLOT_LABEL.conclusion} · 三个人的桌面都在上面，谁都可以往上写</span>
                <span className="board-dbg">
                    {mode} · {portrait ? "竖" : "横"}
                </span>
            </div>
        </div>
    );
}

function BoardRow(props: {
    who: CaseIdentity;
    label: string;
    mine: boolean;
    revealed: boolean;
    cards: BoardCard[];
    byId: (id: string) => CaseEvidence | undefined;
    onOpen: (id: string) => void;
}) {
    return (
        <div className="board-row">
            <div className="board-rowhead">
                <b>{props.label}</b>
                <span>{props.mine ? "我" : props.revealed ? "已公开" : "未授权"}</span>
            </div>
            {!props.revealed ? (
                <div className="board-locked row">未授权</div>
            ) : (
                <div className="board-strip">
                    {props.cards.map((c) => (
                        <MiniCard key={c.evidenceId} card={c} ev={props.byId(c.evidenceId)} onOpen={props.onOpen} />
                    ))}
                    {props.cards.length === 0 && <span className="board-empty">还没东西</span>}
                </div>
            )}
        </div>
    );
}

function MiniCard(props: { card: BoardCard; ev?: CaseEvidence; onOpen: (id: string) => void }) {
    const sealed = props.card.slot === "intake";
    return (
        <button type="button" className={`board-mini${sealed ? " sealed" : ""}`} onClick={() => props.onOpen(props.card.evidenceId)}>
            <span>{props.ev?.id ?? props.card.evidenceId}</span>
            <b>{sealed ? "未拆封" : props.ev?.name ?? ""}</b>
        </button>
    );
}
