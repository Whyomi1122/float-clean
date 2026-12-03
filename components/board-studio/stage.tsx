// components/board-studio/stage.tsx
// 板面里的那块真板（电脑端与手机端同一套）。
// 规则：线都是实线（用户逐条确认）；菜单就在点击处弹出；标签宽度随字变，且能改。

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { PaperSheet } from "@/components/paper-studio/paper-sheet";
import "@/components/paper-studio/paper-studio.css";
import { CASES } from "@/lib/case-engine/cases";
import { boardColor, boardInk, lineColor, paperColor, pinColor, type BoardDesign } from "@/lib/board-design";
import {
    LABEL_BG,
    LABEL_COLOR_OF,
    LABEL_INK,
    addLabel,
    clamp,
    labelStack,
    normalizeLabel,
    organize,
    removeLabel,
    type BoardLine,
} from "@/lib/case-engine/board-lines";
import type { CaseIdentity } from "@/lib/case-engine/types";

const W = 1000;
const H = 640;
const CARD_W = 120;
const CARD_H = 150;
const COL_X: Record<CaseIdentity, number> = { wolinyu: 16, pi: 264, kim: 512 };
const SHARED_X = 762;
const SLOT_Y: Record<string, number> = { intake: 56, reading: 236, conclusion: 416 };
const NAMES: Record<CaseIdentity | "you", string> = { you: "我", wolinyu: "岳霖玉", pi: "皮韩宇", kim: "金成帝" };
const AUTHORS: Array<CaseIdentity | "you"> = ["you", "wolinyu", "pi", "kim"];

type Slot = "intake" | "reading" | "conclusion";

export interface StageCard {
    key: string;
    evidenceId: string;
    title: string;
    owner: CaseIdentity;
    slot: Slot;
    x: number;
    y: number;
    pinned?: boolean;
}

const INITIAL: Array<{ ev: string; title: string; owner: CaseIdentity; slot: Slot }> = [
    { ev: "E-02", title: "西大门署现场笔录（节选）", owner: "wolinyu", slot: "reading" },
    { ev: "E-01", title: "CCTV 节选帧 23:41:12", owner: "wolinyu", slot: "reading" },
    { ev: "E-04", title: "车东勋诊断书", owner: "wolinyu", slot: "intake" },
    { ev: "E-06", title: "讯问在场人员记录", owner: "wolinyu", slot: "conclusion" },
    { ev: "E-01", title: "CCTV 节选帧 23:41:12", owner: "pi", slot: "reading" },
    { ev: "E-03", title: "第一次讯问录像", owner: "pi", slot: "reading" },
    { ev: "E-05", title: "吴世理写字板照片", owner: "pi", slot: "conclusion" },
    { ev: "E-01", title: "CCTV 节选帧 23:41:12", owner: "kim", slot: "reading" },
    { ev: "E-06", title: "讯问在场人员记录", owner: "kim", slot: "reading" },
    { ev: "E-05", title: "吴世理写字板照片", owner: "kim", slot: "intake" },
];

/** 真材料：名字、编号、纸都从案件包取，不再自己编 */
const CASE = CASES[0];
const EV_BY_ID: Record<string, (typeof CASE.evidence)[number]> = {};
for (const ev of CASE.evidence) EV_BY_ID[ev.id] = ev;

function initialCards(): StageCard[] {
    const counters: Record<string, number> = {};
    return INITIAL.map((it) => {
        const k = `${it.owner}:${it.slot}`;
        const n = counters[k] ?? 0;
        counters[k] = n + 1;
        return {
            key: `${it.owner}:${it.ev}`,
            evidenceId: it.ev,
            title: it.title,
            owner: it.owner,
            slot: it.slot,
            x: COL_X[it.owner] + n * 10,
            y: SLOT_Y[it.slot] + n * 12,
        };
    });
}

const INITIAL_LINES: BoardLine[] = [
    { id: "auto:E-01", kind: "auto", members: ["wolinyu:E-01", "pi:E-01", "kim:E-01"], labels: [] },
    {
        id: "m1",
        kind: "manual",
        members: ["pi:E-05", "kim:E-05"],
        labels: [{ id: "l1", text: "同一张\n写字板", author: "kim", at: 0 }],
    },
];

type Menu =
    | { kind: "card"; key: string; x: number; y: number }
    | { kind: "line"; id: string; x: number; y: number }
    | { kind: "label"; id: string; lineId: string; x: number; y: number };

export function BoardStage(props: { design: BoardDesign }) {
    const { design } = props;
    const [cards, setCards] = useState<StageCard[]>(initialCards);
    const [lines, setLines] = useState<BoardLine[]>(INITIAL_LINES);
    const [merged, setMerged] = useState<Record<string, boolean>>({});
    const [selCard, setSelCard] = useState<string | null>(null);
    const [reader, setReader] = useState<string | null>(null);
    const [menu, setMenu] = useState<Menu | null>(null);
    const [draft, setDraft] = useState("");
    const [author, setAuthor] = useState<CaseIdentity | "you">("you");
    const [scale, setScale] = useState(0.8);
    const [dragKey, setDragKey] = useState<string | null>(null);

    const stageRef = useRef<HTMLDivElement | null>(null);
    const dragRef = useRef<{ key: string; sx: number; sy: number; ox: number; oy: number; moved: boolean } | null>(null);
    const lastMoved = useRef(false);

    useEffect(() => {
        const measure = () => {
            const r = stageRef.current?.getBoundingClientRect();
            if (!r) return;
            setScale(Math.min(r.width / W, r.height / H));
        };
        measure();
        window.addEventListener("resize", measure);
        return () => window.removeEventListener("resize", measure);
    }, []);

    useEffect(() => {
        const move = (e: PointerEvent) => {
            const d = dragRef.current;
            if (!d) return;
            const dx = (e.clientX - d.sx) / scale;
            const dy = (e.clientY - d.sy) / scale;
            if (Math.abs(dx) > 3 || Math.abs(dy) > 3) d.moved = true;
            setCards((prev) =>
                prev.map((c) =>
                    c.key === d.key
                        ? { ...c, x: clamp(d.ox + dx, -20, W - CARD_W + 20), y: clamp(d.oy + dy, -10, H - CARD_H + 10), pinned: true }
                        : c,
                ),
            );
        };
        const up = () => {
            lastMoved.current = dragRef.current?.moved ?? false;
            dragRef.current = null;
            setDragKey(null);
        };
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", up);
        return () => {
            window.removeEventListener("pointermove", move);
            window.removeEventListener("pointerup", up);
        };
    }, [scale]);

    const cardByKey = useMemo(() => {
        const m: Record<string, StageCard> = {};
        for (const c of cards) m[c.key] = c;
        return m;
    }, [cards]);

    const lineGeom = useMemo(
        () =>
            lines.map((line) => {
                const ms = line.members.map((k) => cardByKey[k]).filter(Boolean) as StageCard[];
                const anchor = ms.length
                    ? {
                          x: ms.reduce((s, c) => s + c.x + CARD_W / 2, 0) / ms.length,
                          y: ms.reduce((s, c) => s + c.y + CARD_H / 2, 0) / ms.length,
                      }
                    : { x: 0, y: 0 };
                return { line, ms, anchor };
            }),
        [lines, cardByKey],
    );

    const mergedEvs = Object.keys(merged).filter((k) => merged[k]);
    const consensus = mergedEvs.map((ev, i) => ({
        ev,
        title: cards.find((c) => c.evidenceId === ev)?.title ?? "",
        y: SLOT_Y.intake + i * 34,
    }));

    const selCardObj = selCard ? cardByKey[selCard] : undefined;
    const group = selCardObj ? cards.filter((c) => c.evidenceId === selCardObj.evidenceId) : [];
    const groupKeys = new Set(group.map((c) => c.key));

    const bg = boardColor(design.preset, design.opacity);
    const ink = boardInk(design.preset);
    const paper = paperColor(design.tint);
    const stroke = lineColor("crimson");
    const pin = pinColor("red");
    const shadow = `0 ${Math.round(6 + design.shadow * 18)}px ${Math.round(10 + design.shadow * 26)}px rgba(0,0,0,${0.25 + design.shadow * 0.4})`;

    const openCard = (key: string) => {
        if (lastMoved.current) {
            lastMoved.current = false;
            return;
        }
        setSelCard(key);
        setMenu(null);
        setReader(key);
    };

    const openLine = (id: string, ax: number, ay: number) => {
        setSelCard(null);
        setDraft("");
        setMenu({ kind: "line", id, x: ax + 12, y: ay + 12 });
    };

    const openLabel = (lineId: string, labelId: string, ax: number, ay: number) => {
        const line = lines.find((l) => l.id === lineId);
        const label = line?.labels.find((l) => l.id === labelId);
        if (!line || !label) return;
        setDraft(label.text.replace("\n", ""));
        setAuthor(label.author);
        setMenu({ kind: "label", id: labelId, lineId, x: ax + 12, y: ay + 12 });
    };

    const saveNewLabel = () => {
        if (menu?.kind !== "line") return;
        const { text } = normalizeLabel(draft);
        if (!text) return;
        setLines((prev) => prev.map((l) => (l.id === menu.id ? addLabel(l, draft, author) : l)));
        setDraft("");
        setMenu(null);
    };

    const saveEditLabel = () => {
        if (menu?.kind !== "label") return;
        const { text } = normalizeLabel(draft);
        if (!text) return;
        setLines((prev) =>
            prev.map((l) =>
                l.id === menu.lineId
                    ? { ...l, labels: l.labels.map((lb) => (lb.id === menu.id ? { ...lb, text, author } : lb)) }
                    : l,
            ),
        );
        setMenu(null);
    };

    const deleteLabel = () => {
        if (menu?.kind !== "label") return;
        setLines((prev) => prev.map((l) => (l.id === menu.lineId ? removeLabel(l, menu.id) : l)));
        setMenu(null);
    };

    const cutLine = () => {
        if (menu?.kind !== "line") return;
        setLines((prev) => prev.filter((l) => l.id !== menu.id));
        setMenu(null);
    };

    const toggleMerge = (ev: string) => {
        setMerged((prev) => ({ ...prev, [ev]: !prev[ev] }));
        setMenu(null);
    };

    return (
        <div className="bst-wrap">
            <div className="bst-bar">
                <b>九号出口 · 无效点头</b>
                <span>2027고합0147</span>
                <button type="button" className="bst-organize" onClick={() => setCards((prev) => organize(prev, COL_X, SLOT_Y))}>
                    整理
                </button>
            </div>

            <div className="bst-stage" ref={stageRef}>
                <div
                    className="bst-canvas"
                    onPointerDown={(e) => {
                        if (e.target === e.currentTarget) {
                            setSelCard(null);
                            setMenu(null);
                        }
                    }}
                    style={{ width: W, height: H, transform: `scale(${scale})`, background: bg, backdropFilter: `blur(${design.blur}px)`, color: ink }}
                >
                    <div className={`bs-light ${design.light}`} />
                    <div className="bs-grain" style={{ opacity: design.grain }} />

                    {(["wolinyu", "pi", "kim"] as CaseIdentity[]).map((who) => (
                        <div key={who} className="bst-colhead" style={{ left: COL_X[who] }}>
                            <b>{NAMES[who]}</b>
                        </div>
                    ))}
                    <div className="bst-colhead shared" style={{ left: SHARED_X }}>
                        <b>共识带</b>
                    </div>

                    <svg className="bst-thread" width={W} height={H}>
                        {lineGeom.map(({ line, ms, anchor }) =>
                            ms.map((c) => {
                                const cx = c.x + CARD_W / 2;
                                const cy = c.y + CARD_H / 2;
                                const mx = (anchor.x + cx) / 2;
                                const my = (anchor.y + cy) / 2 - 16;
                                return (
                                    <path
                                        key={`${line.id}-${c.key}`}
                                        d={`M ${anchor.x} ${anchor.y} Q ${mx} ${my} ${cx} ${cy}`}
                                        fill="none"
                                        stroke={stroke}
                                        strokeWidth={2}
                                        opacity={selCard && groupKeys.has(c.key) ? 1 : 0.78}
                                    />
                                );
                            }),
                        )}
                        {lineGeom.map(({ line, anchor }) => (
                            <g key={`n-${line.id}`}>
                                <circle cx={anchor.x} cy={anchor.y} r={5} fill={stroke} />
                                <circle cx={anchor.x} cy={anchor.y} r={18} fill="transparent" className="bst-hit" onClick={() => openLine(line.id, anchor.x, anchor.y)} />
                            </g>
                        ))}
                    </svg>

                    {cards.map((c) => (
                        <div
                            key={c.key}
                            className={["bst-card", selCard ? (groupKeys.has(c.key) ? "sib" : "dim") : "", merged[c.evidenceId] ? "gone" : "", dragKey === c.key ? "drag" : ""].join(" ")}
                            onPointerDown={(e) => {
                                dragRef.current = { key: c.key, sx: e.clientX, sy: e.clientY, ox: c.x, oy: c.y, moved: false };
                                setDragKey(c.key);
                            }}
                            onClick={() => openCard(c.key)}
                            style={{
                                left: c.x,
                                top: c.y,
                                width: CARD_W,
                                height: CARD_H,
                                background: paper,
                                boxShadow: shadow,
                                transform: `rotate(${c.slot === "reading" ? 1.2 : 0}deg)`,
                            }}
                        >
                            {c.slot === "intake" ? (
                                <>
                                    <span className="bst-card-id">{c.evidenceId}</span>
                                    <b>未拆封</b>
                                    <span className="bst-card-owner">{NAMES[c.owner]}</span>
                                </>
                            ) : EV_BY_ID[c.evidenceId]?.paper ? (
                                <div className="bst-paper-wrap">
                                    <div className="bst-paper-scale">
                                        <PaperSheet doc={EV_BY_ID[c.evidenceId].paper!} />
                                    </div>
                                    <span className="bst-paper-owner">{NAMES[c.owner]}</span>
                                </div>
                            ) : (
                                <>
                                    <span className="bst-card-id">{c.evidenceId}</span>
                                    <b>{c.title}</b>
                                    <span className="bst-card-owner">{NAMES[c.owner]}</span>
                                </>
                            )}
                            {merged[c.evidenceId] && <span className="bst-ctag">→ 共识</span>}
                        </div>
                    ))}

                    {consensus.map((cs) => (
                        <div key={`cs-${cs.ev}`} className="bst-card consensus" style={{ left: SHARED_X, top: cs.y, width: CARD_W, height: CARD_H, background: paper, boxShadow: shadow }}>
                            <span className="bst-card-id">{cs.ev}</span>
                            <b>{cs.title}</b>
                            <span className="bst-card-owner">共识</span>
                        </div>
                    ))}

                    <div className="bst-pins">
                        {cards.map((c) => (
                            <i key={c.key} className="bst-pin" style={{ left: c.x + CARD_W - 26, top: c.y + 6, background: pin }} />
                        ))}
                        {consensus.map((cs) => (
                            <i key={`p-${cs.ev}`} className="bst-pin" style={{ left: SHARED_X + CARD_W - 26, top: cs.y + 6, background: pin }} />
                        ))}
                    </div>

                    {lineGeom.map(({ line, anchor }) => {
                        const { shown, hidden } = labelStack(line.labels);
                        return (
                            <div key={`lb-${line.id}`} className="bst-labels" style={{ left: anchor.x + 8, top: anchor.y - 6 }}>
                                {shown.map((l) => (
                                    <button
                                        key={l.id}
                                        type="button"
                                        className="bst-label"
                                        style={{ background: LABEL_BG[LABEL_COLOR_OF[l.author]], color: LABEL_INK }}
                                        onClick={(e) => openLabel(line.id, l.id, anchor.x, anchor.y)}
                                    >
                                        {l.text.split("\n").map((t, i) => (
                                            <span key={i}>{t}</span>
                                        ))}
                                    </button>
                                ))}
                                {hidden > 0 && (
                                    <button type="button" className="bst-label more" onClick={() => openLine(line.id, anchor.x, anchor.y)}>
                                        +{hidden}
                                    </button>
                                )}
                            </div>
                        );
                    })}

                    {menu && (
                        <div className="bst-menu" style={{ left: menu.x, top: menu.y }}>
                            {menu.kind === "line" && (
                                <>
                                    <b>{lines.find((l) => l.id === menu.id)?.members.length} 份材料</b>
                                    <input className="bst-input" autoFocus value={draft} maxLength={20} placeholder="6 字一行" onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === "Enter" && saveNewLabel()} />
                                    <div className="bst-auths">
                                        {AUTHORS.map((a) => (
                                            <button key={a} type="button" className={`bst-auth${author === a ? " on" : ""}`} style={{ background: LABEL_BG[LABEL_COLOR_OF[a]] }} onClick={() => setAuthor(a)}>
                                                {NAMES[a]}
                                            </button>
                                        ))}
                                    </div>
                                    <div className="bst-menu-row">
                                        <button type="button" onClick={saveNewLabel}>
                                            贴标签
                                        </button>
                                        <button type="button" className="ghost" onClick={cutLine}>
                                            断开
                                        </button>
                                    </div>
                                </>
                            )}

                            {menu.kind === "label" && (
                                <>
                                    <input className="bst-input" autoFocus value={draft} maxLength={20} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === "Enter" && saveEditLabel()} />
                                    <div className="bst-auths">
                                        {AUTHORS.map((a) => (
                                            <button key={a} type="button" className={`bst-auth${author === a ? " on" : ""}`} style={{ background: LABEL_BG[LABEL_COLOR_OF[a]] }} onClick={() => setAuthor(a)}>
                                                {NAMES[a]}
                                            </button>
                                        ))}
                                    </div>
                                    <div className="bst-menu-row">
                                        <button type="button" onClick={saveEditLabel}>
                                            改好
                                        </button>
                                        <button type="button" className="ghost" onClick={deleteLabel}>
                                            删
                                        </button>
                                    </div>
                                </>
                            )}
                        </div>
                    )}
                </div>

                {reader && (() => {
                    const rc = cardByKey[reader];
                    if (!rc) return null;
                    const rev = EV_BY_ID[rc.evidenceId];
                    return (
                        <div
                            className="bst-read"
                            onPointerDown={() => {
                                setReader(null);
                                setSelCard(null);
                            }}
                        >
                            <div className="bst-read-sheet" onPointerDown={(e) => e.stopPropagation()}>
                                <div className="bst-read-head">
                                    <b>{rev?.name ?? rc.title}</b>
                                    <span>
                                        {rc.evidenceId} · {NAMES[rc.owner]}
                                        {group.length > 1 ? ` · 同源 ${group.length} 份` : ""}
                                    </span>
                                </div>
                                <div className="bst-read-paper">
                                    {rev?.paper ? <PaperSheet doc={rev.paper} /> : <p className="bst-read-note">这张还没有版面（案件包里没配纸）</p>}
                                </div>
                                <div className="bst-read-acts">
                                    {group.length > 1 && (
                                        <button type="button" onClick={() => toggleMerge(rc.evidenceId)}>
                                            {merged[rc.evidenceId] ? "撤出共识" : "并入共识"}
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        className="ghost"
                                        onClick={() => {
                                            setReader(null);
                                            setSelCard(null);
                                        }}
                                    >
                                        合上
                                    </button>
                                </div>
                            </div>
                        </div>
                    );
                })()}
            </div>
        </div>
    );
}
