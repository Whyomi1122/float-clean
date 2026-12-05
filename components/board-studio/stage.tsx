// components/board-studio/stage.tsx
// 板面。本轮：线浮在纸上面；卡片尺寸由「纸的种类」推导；板子尺寸固定不动。

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { PaperSheet } from "@/components/paper-studio/paper-sheet";
import "@/components/paper-studio/paper-studio.css";
import { createPaperDoc } from "@/lib/paper-studio/presets";
import type { PaperDoc } from "@/lib/paper-studio/types";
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
    removeLabel,
    type BoardLine,
} from "@/lib/case-engine/board-lines";
import type { CaseIdentity } from "@/lib/case-engine/types";

/** 板子尺寸：固定，不动 */
const W = 1000;
const H = 640;
const COL_X: Record<CaseIdentity, number> = { wolinyu: 16, pi: 264, kim: 512 };
const SHARED_X = 762;
const SLOT_Y: Record<string, number> = { intake: 44, reading: 228, conclusion: 424 };
const NAMES: Record<CaseIdentity | "you", string> = { you: "我", wolinyu: "我", pi: "皮韩宇", kim: "金成帝" };

/** 不同种类的纸，尺寸不同（宽分档，高 = 宽 × 比例） */
const SIZE_BY_KIND: Record<string, { w: number; ratio: number }> = {
    photo: { w: 104, ratio: 0.78 },
    general_sticky: { w: 88, ratio: 1 },
    general_clipping: { w: 96, ratio: 1.2 },
    general_id: { w: 96, ratio: 1.24 },
    general_note: { w: 100, ratio: 1.32 },
    table: { w: 108, ratio: 1.3 },
};
const DEFAULT_SIZE = { w: 100, ratio: 1.414 };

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

/** 真材料：名字、编号、纸都从案件包取 */
const CASE = CASES[0];
const EV_BY_ID: Record<string, (typeof CASE.evidence)[number]> = {};
for (const ev of CASE.evidence) EV_BY_ID[ev.id] = ev;

/** 便签＝制版台的便利贴：同一份纸数据，只换文字 */
const STICKY_DOC = createPaperDoc("general_sticky");
function noteDoc(text: string): PaperDoc {
    return {
        ...STICKY_DOC,
        blocks: text
            .split("\n")
            .map((line) => line.trim())
            .filter(Boolean)
            .map((line) => ({ type: "p" as const, text: line })),
    };
}

/** 卡片尺寸：由纸的种类推导（数字照着 board-studio-paper-and-notes.md 的尺寸表） */
function cardSize(evidenceId: string): { w: number; h: number } {
    const ev = EV_BY_ID[evidenceId];
    const kind = ev?.paper?.kind;
    if (kind === "cctv_frame") return { w: 126, h: 72 };
    if (kind === "photo") return { w: 104, h: 81 };
    if (kind === "general_sticky") return { w: 64, h: 64 };
    if (kind === "general_clipping") return { w: 96, h: 115 };
    if (kind === "general_id") return { w: 96, h: 119 };
    if (kind === "general_note") return { w: 100, h: 132 };
    if (kind === "general_fax") return { w: 108, h: 140 };
    return { w: 100, h: 141 };
}

/** 从卡片中心向 toward 方向，落在矩形边上的点 */
function edgePoint(c: { x: number; y: number }, s: { w: number; h: number }, toward: { x: number; y: number }) {
    const cx = c.x + s.w / 2;
    const cy = c.y + s.h / 2;
    const dx = toward.x - cx;
    const dy = toward.y - cy;
    if (!dx && !dy) return { x: cx, y: cy };
    const tx = dx ? s.w / 2 / Math.abs(dx) : Number.POSITIVE_INFINITY;
    const ty = dy ? s.h / 2 / Math.abs(dy) : Number.POSITIVE_INFINITY;
    const t = Math.min(tx, ty);
    return { x: cx + dx * t, y: cy + dy * t };
}

/** 钉子位置（纸的右上角内侧） */
function pinPos(c: { x: number; y: number }, s: { w: number }) {
    return { x: c.x + s.w - 12, y: c.y + 12 };
}

function buildCards(): StageCard[] {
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
            y: SLOT_Y[it.slot] + n * 14,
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
    | { kind: "line"; id: string; x: number; y: number }
    | { kind: "label"; id: string; lineId: string; x: number; y: number };

export function BoardStage(props: { design: BoardDesign }) {
    const { design } = props;
    const [cards, setCards] = useState<StageCard[]>(buildCards);
    const [lines, setLines] = useState<BoardLine[]>(INITIAL_LINES);
    const [merged, setMerged] = useState<Record<string, boolean>>({});
    const [notes, setNotes] = useState<Array<{ id: string; cardKey: string; dx: number; dy: number; text: string }>>([
        { id: "n1", cardKey: "pi:E-05", dx: 10, dy: 4, text: "9 号出口的监控\n去问大厦管理处" },
    ]);
    const [selCard, setSelCard] = useState<string | null>(null);
    const [reader, setReader] = useState<string | null>(null);
    const [menu, setMenu] = useState<Menu | null>(null);
    const [draft, setDraft] = useState("");
    const [noteDraft, setNoteDraft] = useState("");
    const [showHidden, setShowHidden] = useState(false);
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
                prev.map((c) => {
                    if (c.key !== d.key) return c;
                    const s = cardSize(c.evidenceId);
                    return {
                        ...c,
                        x: clamp(d.ox + dx, -20, W - s.w + 20),
                        y: clamp(d.oy + dy, -10, H - s.h + 10),
                        pinned: true,
                    };
                }),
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
            lines
                .map((line) => {
                    const ms = line.members.map((k) => cardByKey[k]).filter(Boolean) as StageCard[];
                    const anchor = ms.length
                        ? {
                              x: ms.reduce((s, c) => s + c.x + cardSize(c.evidenceId).w / 2, 0) / ms.length,
                              y: ms.reduce((s, c) => s + c.y + cardSize(c.evidenceId).h / 2, 0) / ms.length,
                          }
                        : { x: 0, y: 0 };
                    return { line, ms, anchor };
                })
                .filter((g) => g.ms.some((c) => !merged[c.evidenceId])),
        [lines, cardByKey, merged],
    );

    const hiddenEvs = Object.keys(merged).filter((k) => merged[k]);
    const visible = cards.filter((c) => !merged[c.evidenceId]);
    const consensus = hiddenEvs.map((ev, i) => ({
        ev,
        title: cards.find((c) => c.evidenceId === ev)?.title ?? "",
        y: SLOT_Y.intake + i * 26,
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
        setNoteDraft("");
    };

    /** 在阅读层写一句话，夹到这张纸上（便签只记短句） */
    const addNote = (cardKey: string) => {
        const text = noteDraft.trim();
        if (!text) return;
        const n = notes.filter((x) => x.cardKey === cardKey).length;
        setNotes((prev) => [
            ...prev,
            { id: `n-${Date.now()}`, cardKey, dx: 4 + n * 4, dy: 8 + n * 14, text },
        ]);
        setNoteDraft("");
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
        setMenu({ kind: "label", id: labelId, lineId, x: ax + 12, y: ay + 12 });
    };

    const saveNewLabel = () => {
        if (menu?.kind !== "line") return;
        const { text } = normalizeLabel(draft);
        if (!text) return;
        setLines((prev) => prev.map((l) => (l.id === menu.id ? addLabel(l, draft, "you") : l)));
        setDraft("");
        setMenu(null);
    };

    const saveEditLabel = () => {
        if (menu?.kind !== "label") return;
        const { text } = normalizeLabel(draft);
        if (!text) return;
        setLines((prev) =>
            prev.map((l) =>
                l.id === menu.lineId ? { ...l, labels: l.labels.map((lb) => (lb.id === menu.id ? { ...lb, text } : lb)) } : l,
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
        // 并入共识：原来拉在这几张上的线自动删除
        if (!merged[ev]) {
            setLines((prev) => prev.filter((l) => !l.members.every((k) => cardByKey[k]?.evidenceId === ev)));
        }
        setMenu(null);
    };

    return (
        <div className="bst-wrap">
            <div className="bst-bar">
                <b>九号出口 · 无效点头</b>
                <span>2027고합0147</span>
                <button type="button" className="bst-organize" onClick={() => setCards(buildCards())}>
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

                    {visible.map((c) => {
                        const s = cardSize(c.evidenceId);
                        const rev = EV_BY_ID[c.evidenceId];
                        return (
                            <div
                                key={c.key}
                                className={[
                                    "bst-card",
                                    c.slot === "intake" ? "sealed" : "",
                                    selCard ? (groupKeys.has(c.key) ? "sib" : "dim") : "",
                                    dragKey === c.key ? "drag" : "",
                                ].join(" ")}
                                onPointerDown={(e) => {
                                    dragRef.current = { key: c.key, sx: e.clientX, sy: e.clientY, ox: c.x, oy: c.y, moved: false };
                                    setDragKey(c.key);
                                }}
                                onClick={() => openCard(c.key)}
                                style={{
                                    left: c.x,
                                    top: c.y,
                                    width: s.w,
                                    height: s.h,
                                    background: paper,
                                    boxShadow: shadow,
                                    transform: `rotate(${c.slot === "reading" ? 1.1 : 0}deg)`,
                                }}
                            >
                                {c.slot === "intake" ? (
                                    <>
                                        <span className="bst-card-id">{c.evidenceId}</span>
                                        <b>未拆封</b>
                                        <span className="bst-card-owner">{NAMES[c.owner]}</span>
                                    </>
                                ) : rev?.paper ? (
                                    <div className="bst-paper-wrap">
                                        <div className="bst-paper-scale" style={{ width: 462, transform: `scale(${s.w / 462})`, transformOrigin: "top left" }}>
                                            <PaperSheet doc={rev.paper} />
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
                            </div>
                        );
                    })}

                    {/* 便签：夹在材料边上，可拖动 */}
                    {visible.map((c) => {
                        const s = cardSize(c.evidenceId);
                        return notes
                            .filter((n) => n.cardKey === c.key)
                            .map((n, i) => (
                                <div
                                    key={n.id}
                                    className="bst-note"
                                    style={{ left: c.x + s.w + 2 + n.dx, top: c.y + 8 + n.dy + i * 6 }}
                                    onPointerDown={(e) => {
                                        e.stopPropagation();
                                        const el = e.currentTarget;
                                        const sx = e.clientX;
                                        const sy = e.clientY;
                                        const ox = n.dx;
                                        const oy = n.dy;
                                        const mv = (ev: PointerEvent) => {
                                            const dx = (ev.clientX - sx) / scale;
                                            const dy = (ev.clientY - sy) / scale;
                                            el.style.transform = `translate(${dx}px, ${dy}px) rotate(2deg)`;
                                        };
                                        const up = (ev: PointerEvent) => {
                                            window.removeEventListener("pointermove", mv);
                                            window.removeEventListener("pointerup", up);
                                            const dx = (ev.clientX - sx) / scale;
                                            const dy = (ev.clientY - sy) / scale;
                                            setNotes((prev) => prev.map((x) => (x.id === n.id ? { ...x, dx: ox + dx, dy: oy + dy } : x)));
                                        };
                                        window.addEventListener("pointermove", mv);
                                        window.addEventListener("pointerup", up);
                                    }}
                                >
                                    <i className="bst-clip" />
                                    <PaperSheet doc={noteDoc(n.text)} />
                                </div>
                            ));
                    })}

                    {/* 卡上的钉子（每张纸右上角）；线交汇处不再有任何结节或钉 */}
                    {visible.map((c) => {
                        const s = cardSize(c.evidenceId);
                        const p = pinPos(c, s);
                        return <i key={`pin-${c.key}`} className="bst-pin" style={{ left: p.x - 5, top: p.y - 5, background: pin }} />;
                    })}

                    {/* 线：浮在纸的上面 */}
                    <svg className="bst-thread" width={W} height={H}>
                        {lineGeom.map(({ line, ms }) => {
                            const pts: Array<{ a: StageCard; b: StageCard }> = [];
                            for (let i = 0; i < ms.length - 1; i += 1) pts.push({ a: ms[i], b: ms[i + 1] });
                            if (ms.length > 2) pts.push({ a: ms[0], b: ms[ms.length - 1] });
                            return pts.map(({ a, b }) => {
                                const sa = cardSize(a.evidenceId);
                                const sb = cardSize(b.evidenceId);
                                const ca = { x: a.x + sa.w / 2, y: a.y + sa.h / 2 };
                                const cb = { x: b.x + sb.w / 2, y: b.y + sb.h / 2 };
                                const p1 = edgePoint(a, sa, cb);
                                const p2 = edgePoint(b, sb, ca);
                                const d = `M ${p1.x} ${p1.y} L ${p2.x} ${p2.y}`;
                                return (
                                    <g key={`${line.id}-${a.key}-${b.key}`}>
                                        <path d={d} fill="none" stroke={stroke} strokeWidth={1.8} strokeLinecap="round" opacity={0.9} />
                                        <path
                                            d={d}
                                            fill="none"
                                            stroke="transparent"
                                            strokeWidth={16}
                                            style={{ pointerEvents: "stroke", cursor: "pointer" }}
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                openLine(line.id, p1.x, p1.y);
                                            }}
                                        />
                                    </g>
                                );
                            });
                        })}
                        {/* 无结节 */}
                    </svg>

                    {consensus.map((cs) => {
                        const s = cardSize(cs.ev);
                        const srcs = cards.filter((c) => c.evidenceId === cs.ev);
                        return (
                            <div key={`cs-${cs.ev}`} className="bst-consensus-block" style={{ left: SHARED_X, top: cs.y }}>
                                <div className="bst-card consensus" style={{ width: s.w, height: s.h, background: paper, boxShadow: shadow }}>
                                    <span className="bst-card-id">{cs.ev}</span>
                                    <b>{cs.title}</b>
                                    <span className="bst-card-owner">共识</span>
                                    <i className="bst-pin" style={{ left: s.w - 22, top: 5, background: pin }} />
                                </div>
                                <div className="bst-branches">
                                    {srcs.map((c) => (
                                        <button
                                            key={`br-${c.key}`}
                                            type="button"
                                            className="bst-branch"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setReader(c.key);
                                            }}
                                        >
                                            {NAMES[c.owner]}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        );
                    })}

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
                                        onClick={() => openLabel(line.id, l.id, anchor.x, anchor.y)}
                                    >
                                        {l.text.split("\n").map((t, idx) => (
                                            <span key={idx}>{t}</span>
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
                                    <p className="bst-menu-note">线只表示有关系；要说话就夹一张便签。</p>
                                    <div className="bst-menu-row">
                                        <button type="button" className="ghost" onClick={cutLine}>
                                            断开
                                        </button>
                                    </div>
                                </>
                            )}

                            {menu.kind === "label" && (
                                <>
                                    <input className="bst-input" autoFocus value={draft} maxLength={20} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === "Enter" && saveEditLabel()} />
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

                {false && hiddenEvs.length > 0 && (
                    <div className="bst-hidden">
                        <button type="button" onClick={() => setShowHidden((v) => !v)}>
                            已隐藏 {hiddenEvs.length}
                        </button>
                        {showHidden && (
                            <div className="bst-hidden-list">
                                {consensus.map((cs) => (
                                    <div key={`h-${cs.ev}`} className="bst-hidden-row">
                                        <span>
                                            {cs.ev} · {cs.title}
                                        </span>
                                        <button type="button" onClick={() => toggleMerge(cs.ev)}>
                                            拿出来
                                        </button>
                                    </div>
                                ))}
                                <p className="bst-hidden-note">拿出来就回原位，共识带里那条也跟着消失。</p>
                            </div>
                        )}
                    </div>
                )}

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
                                    <label className="bst-read-new">
                                        <input
                                            className="bst-read-input"
                                            maxLength={24}
                                            placeholder="夹一张便签：一句话"
                                            value={noteDraft}
                                            onChange={(e) => setNoteDraft(e.target.value)}
                                            onKeyDown={(e) => {
                                                if (e.key === "Enter") addNote(rc.key);
                                            }}
                                        />
                                        <button type="button" onClick={() => addNote(rc.key)} disabled={!noteDraft.trim()}>
                                            夹上去
                                        </button>
                                    </label>
                                    {group.length > 1 && (
                                        <button type="button" onClick={() => toggleMerge(rc.evidenceId)}>
                                            {merged[rc.evidenceId] ? "撤出共识" : "并入共识"}
                                        </button>
                                    )}
                                </div>
                                {notes.some((n) => n.cardKey === rc.key) && (
                                    <p className="bst-read-notehint">
                                        这张纸上夹了 {notes.filter((n) => n.cardKey === rc.key).length} 张便签，合上就看得见。
                                    </p>
                                )}
                            </div>
                        </div>
                    );
                })()}
            </div>
        </div>
    );
}
