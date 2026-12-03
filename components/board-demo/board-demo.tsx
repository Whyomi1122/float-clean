// components/board-demo/board-demo.tsx
// 证据板 · 可点原型（假数据，只为把规则点一遍）
// 规则：线 = 一组关系；标签挂在线中段，颜色 = 署名；点纸 → 同源一起浮起 → 并入共识（可撕）。

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
    DEFAULT_DESIGN,
    boardColor,
    boardInk,
    lineColor,
    loadDesign,
    paperColor,
    pinColor,
    type BoardDesign,
} from "@/lib/board-design";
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
import "./board-demo.css";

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

interface Card {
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
    { ev: "E-01", title: "CCTV 节选帧 23:41", owner: "wolinyu", slot: "reading" },
    { ev: "E-01", title: "CCTV 节选帧 23:41", owner: "pi", slot: "reading" },
    { ev: "E-01", title: "CCTV 节选帧 23:41", owner: "kim", slot: "reading" },
    { ev: "E-03", title: "第一次讯问录像", owner: "wolinyu", slot: "intake" },
    { ev: "E-03", title: "第一次讯问录像", owner: "pi", slot: "reading" },
    { ev: "E-05", title: "证人陈述要点", owner: "kim", slot: "reading" },
    { ev: "E-07", title: "值班表（节选）", owner: "wolinyu", slot: "conclusion" },
    { ev: "E-09", title: "通话记录", owner: "pi", slot: "conclusion" },
];

function initialCards(): Card[] {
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
    { id: "auto:E-03", kind: "auto", members: ["wolinyu:E-03", "pi:E-03"], labels: [] },
    {
        id: "m1",
        kind: "manual",
        members: ["kim:E-05", "wolinyu:E-07"],
        labels: [
            { id: "l1", text: "同一天\n出警", author: "you", at: 0 },
            { id: "l2", text: "他说不像", author: "pi", at: 0 },
        ],
    },
];

export function BoardDemo() {
    const [cards, setCards] = useState<Card[]>(initialCards);
    const [lines, setLines] = useState<BoardLine[]>(INITIAL_LINES);
    const [merged, setMerged] = useState<Record<string, boolean>>({});
    const [selCard, setSelCard] = useState<string | null>(null);
    const [selLine, setSelLine] = useState<string | null>(null);
    const [adding, setAdding] = useState(false);
    const [draft, setDraft] = useState("");
    const [author, setAuthor] = useState<CaseIdentity | "you">("you");
    const [hint, setHint] = useState("");
    const [design, setDesign] = useState<BoardDesign>(DEFAULT_DESIGN);
    const [scale, setScale] = useState(0.8);
    const [dragKey, setDragKey] = useState<string | null>(null);

    const stageRef = useRef<HTMLDivElement | null>(null);
    const dragRef = useRef<{ key: string; sx: number; sy: number; ox: number; oy: number; moved: boolean } | null>(null);
    const lastMoved = useRef(false);

    useEffect(() => {
        setDesign({ ...loadDesign(), pin: "red", line: "crimson", light: "tl" });
    }, []);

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
        const m: Record<string, Card> = {};
        for (const c of cards) m[c.key] = c;
        return m;
    }, [cards]);

    const lineGeom = useMemo(
        () =>
            lines.map((line) => {
                const ms = line.members.map((k) => cardByKey[k]).filter(Boolean) as Card[];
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
    const consensus = mergedEvs.map((ev, i) => ({ ev, title: cards.find((c) => c.evidenceId === ev)?.title ?? "", y: SLOT_Y.intake + i * 34 }));

    const selCardObj = selCard ? cardByKey[selCard] : undefined;
    const group = selCardObj ? cards.filter((c) => c.evidenceId === selCardObj.evidenceId) : [];
    const groupKeys = new Set(group.map((c) => c.key));
    const selLineObj = selLine ? lines.find((l) => l.id === selLine) : undefined;

    const bg = boardColor(design.preset, design.opacity);
    const ink = boardInk(design.preset);
    const paper = paperColor(design.tint);
    const stroke = lineColor("crimson");
    const pin = pinColor("red");
    const shadow = `0 ${Math.round(6 + design.shadow * 18)}px ${Math.round(10 + design.shadow * 26)}px rgba(0,0,0,${0.25 + design.shadow * 0.4})`;

    const pickLine = (id: string) => {
        setSelLine(id);
        setSelCard(null);
        setAdding(false);
        setDraft("");
    };

    const pickCard = (key: string) => {
        if (lastMoved.current) {
            lastMoved.current = false;
            return;
        }
        setSelCard(key);
        setSelLine(null);
        setAdding(false);
    };

    const toggleMerge = (ev: string) => {
        setMerged((prev) => ({ ...prev, [ev]: !prev[ev] }));
        setHint(prev0(ev));
    };

    const prev0 = (ev: string) => (merged[ev] ? "已从共识带撤出，原件归位" : "已并入共识带；原来件淡化保留，角上标「→ 共识」");

    const saveLabel = () => {
        if (!selLine) return;
        const { text } = normalizeLabel(draft);
        if (!text) return;
        setLines((prev) => prev.map((l) => (l.id === selLine ? addLabel(l, draft, author) : l)));
        setDraft("");
        setAdding(false);
        setHint("标签贴上去了；同一束线最多同时显示 3 张");
    };

    const delLabel = (labelId: string) => {
        if (!selLine) return;
        setLines((prev) => prev.map((l) => (l.id === selLine ? removeLabel(l, labelId) : l)));
    };

    const confirmLine = () => {
        if (!selLine) return;
        setLines((prev) => prev.map((l) => (l.id === selLine ? { ...l, confirmed: true } : l)));
        setHint("确认后变实线：这条关系算你的判断");
    };

    const cutLine = () => {
        if (!selLine) return;
        setLines((prev) => prev.filter((l) => l.id !== selLine));
        setSelLine(null);
        setHint("线已断开（只断关系，不动纸）");
    };

    const doOrganize = () => {
        const pinnedCount = cards.filter((c) => c.pinned).length;
        setCards((prev) => organize(prev, COL_X, SLOT_Y));
        setHint(`按槽整理完成，跳过你拖过的 ${pinnedCount} 张（不花 token）`);
    };

    return (
        <div className="bdm-wrap">
            <div className="bdm-head">
                <div className="bdm-title">
                    <b>证据板 · 可点原型</b>
                    <span>{hint || "点纸 → 同源一起浮起；点线中段的圆点 → 加标签 / 断开 / 确认"}</span>
                </div>
                <div className="bdm-tools">
                    <a href="/paper-studio">‹ 制版台</a>
                    <a href="/board-studio">板面 ›</a>
                    <button type="button" onClick={doOrganize}>
                        整理
                    </button>
                </div>
            </div>

            <div className="bdm-stage" ref={stageRef}>
                <div
                    className="bdm-canvas"
                    style={{
                        width: W,
                        height: H,
                        transform: `scale(${scale})`,
                        background: bg,
                        backdropFilter: `blur(${design.blur}px)`,
                        color: ink,
                    }}
                >
                    <div className={`bs-light ${design.light}`} />
                    <div className="bs-grain" style={{ opacity: design.grain }} />

                    <div className="bdm-colhead" style={{ left: COL_X.wolinyu }}>
                        <b>岳霖玉</b>
                    </div>
                    <div className="bdm-colhead" style={{ left: COL_X.pi }}>
                        <b>皮韩宇</b>
                    </div>
                    <div className="bdm-colhead" style={{ left: COL_X.kim }}>
                        <b>金成帝</b>
                    </div>
                    <div className="bdm-colhead shared" style={{ left: SHARED_X }}>
                        <b>共识带</b>
                    </div>

                    <svg className="bdm-thread" width={W} height={H}>
                        {lineGeom.map(({ line, ms, anchor }) => {
                            const solid = line.kind !== "auto" || line.confirmed;
                            return (
                                <g key={line.id}>
                                    {ms.map((c) => {
                                        const cx = c.x + CARD_W / 2;
                                        const cy = c.y + CARD_H / 2;
                                        const mx = (anchor.x + cx) / 2;
                                        const my = (anchor.y + cy) / 2 - 16;
                                        return (
                                            <path
                                                key={c.key}
                                                d={`M ${anchor.x} ${anchor.y} Q ${mx} ${my} ${cx} ${cy}`}
                                                fill="none"
                                                stroke={stroke}
                                                strokeWidth={selLine === line.id ? 3 : 1.8}
                                                strokeDasharray={solid ? undefined : "7 5"}
                                                opacity={selLine === line.id ? 1 : 0.72}
                                            />
                                        );
                                    })}
                                </g>
                            );
                        })}
                        {lineGeom.map(({ line, anchor }) => (
                            <g key={`n-${line.id}`}>
                                <circle cx={anchor.x} cy={anchor.y} r={selLine === line.id ? 6 : 4.5} fill={stroke} />
                                <circle
                                    cx={anchor.x}
                                    cy={anchor.y}
                                    r={16}
                                    fill="transparent"
                                    className="bdm-hit"
                                    onClick={() => pickLine(line.id)}
                                />
                            </g>
                        ))}
                    </svg>

                    {cards.map((c) => (
                        <div
                            key={c.key}
                            className={[
                                "bdm-card",
                                selCard ? (groupKeys.has(c.key) ? " sib" : " dim") : "",
                                merged[c.evidenceId] ? " gone" : "",
                                dragKey === c.key ? " drag" : "",
                            ].join(" ")}
                            onPointerDown={(e) => {
                                dragRef.current = { key: c.key, sx: e.clientX, sy: e.clientY, ox: c.x, oy: c.y, moved: false };
                                setDragKey(c.key);
                            }}
                            onClick={() => pickCard(c.key)}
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
                            <span className="bdm-card-id">{c.evidenceId}</span>
                            <b>{c.slot === "intake" ? "未拆封" : c.title}</b>
                            <span className="bdm-card-owner">{NAMES[c.owner]}</span>
                            {merged[c.evidenceId] && <span className="bdm-ctag">→ 共识</span>}
                        </div>
                    ))}

                    {consensus.map((cs) => (
                        <div
                            key={`cs-${cs.ev}`}
                            className="bdm-card consensus"
                            style={{ left: SHARED_X, top: cs.y, width: CARD_W, height: CARD_H, background: paper, boxShadow: shadow }}
                        >
                            <span className="bdm-card-id">{cs.ev}</span>
                            <b>{cs.title}</b>
                            <span className="bdm-card-owner">共识</span>
                        </div>
                    ))}

                    <div className="bdm-pins">
                        {cards.map((c) => (
                            <i key={c.key} className="bdm-pin" style={{ left: c.x + CARD_W - 26, top: c.y + 6, background: pin }} />
                        ))}
                        {consensus.map((cs) => (
                            <i key={`p-${cs.ev}`} className="bdm-pin" style={{ left: SHARED_X + CARD_W - 26, top: cs.y + 6, background: pin }} />
                        ))}
                    </div>

                    {lineGeom.map(({ line, anchor }) => {
                        const { shown, hidden } = labelStack(line.labels);
                        return (
                            <div key={`lb-${line.id}`} className="bdm-labels" style={{ left: anchor.x + 10, top: anchor.y - 4 }}>
                                {shown.map((l) => (
                                    <button
                                        key={l.id}
                                        type="button"
                                        className={`bdm-label${selLine === line.id ? " on" : ""}`}
                                        style={{ background: LABEL_BG[LABEL_COLOR_OF[l.author]], color: LABEL_INK }}
                                        onClick={() => pickLine(line.id)}
                                        title={`${NAMES[l.author]} · ${l.text.replace("\n", " ")}`}
                                    >
                                        {l.text.split("\n").map((t, i) => (
                                            <span key={i}>{t}</span>
                                        ))}
                                    </button>
                                ))}
                                {hidden > 0 && (
                                    <button type="button" className="bdm-label more" onClick={() => pickLine(line.id)}>
                                        +{hidden}
                                    </button>
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>

            <div className="bdm-panel">
                {selLineObj ? (
                    <>
                        <div className="bdm-row">
                            <b>{selLineObj.kind === "auto" ? (selLineObj.confirmed ? "同源线（已确认）" : "自动同源线") : "你拉的线"}</b>
                            <span className="bdm-note">{selLineObj.members.length} 份材料</span>
                            {selLineObj.labels.map((l) => (
                                <em key={l.id} style={{ background: LABEL_BG[LABEL_COLOR_OF[l.author]], color: LABEL_INK }}>
                                    {l.text.replace("\n", " ")}
                                    <i onClick={() => delLabel(l.id)}>×</i>
                                </em>
                            ))}
                            {!adding && (
                                <button type="button" className="bdm-btn" onClick={() => setAdding(true)}>
                                    ＋标签
                                </button>
                            )}
                            {selLineObj.kind === "auto" && !selLineObj.confirmed && (
                                <button type="button" className="bdm-btn" onClick={confirmLine}>
                                    确认（变实线）
                                </button>
                            )}
                            <button type="button" className="bdm-btn ghost" onClick={cutLine}>
                                断开
                            </button>
                            <button type="button" className="bdm-btn ghost" onClick={() => setSelLine(null)}>
                                收起
                            </button>
                        </div>
                        {adding && (
                            <div className="bdm-row">
                                <input
                                    className="bdm-input"
                                    value={draft}
                                    maxLength={20}
                                    placeholder="一行 6 字，最多两行"
                                    onChange={(e) => setDraft(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === "Enter") saveLabel();
                                    }}
                                />
                                <span className="bdm-note">署名：</span>
                                {AUTHORS.map((a) => (
                                    <button
                                        key={a}
                                        type="button"
                                        className={`bdm-auth${author === a ? " on" : ""}`}
                                        style={{ background: LABEL_BG[LABEL_COLOR_OF[a]] }}
                                        onClick={() => setAuthor(a)}
                                    >
                                        {NAMES[a]}
                                    </button>
                                ))}
                                <button type="button" className="bdm-btn" onClick={saveLabel}>
                                    贴上
                                </button>
                                <button
                                    type="button"
                                    className="bdm-btn ghost"
                                    onClick={() => {
                                        setAdding(false);
                                        setDraft("");
                                    }}
                                >
                                    取消
                                </button>
                                {draft && normalizeLabel(draft).truncated && <span className="bdm-warn">超过 12 字，会被截断</span>}
                            </div>
                        )}
                    </>
                ) : selCardObj ? (
                    <div className="bdm-row">
                        <b>{selCardObj.title}</b>
                        <span className="bdm-note">
                            {NAMES[selCardObj.owner]} · {selCardObj.evidenceId}
                        </span>
                        {group.length > 1 ? (
                            <span className="bdm-note">同源 {group.length} 份：{group.map((c) => NAMES[c.owner]).join(" / ")}</span>
                        ) : (
                            <span className="bdm-note">只有这一份</span>
                        )}
                        {group.length > 1 && (
                            <button type="button" className="bdm-btn" onClick={() => toggleMerge(selCardObj.evidenceId)}>
                                {merged[selCardObj.evidenceId] ? "撤出共识" : "并入共识带"}
                            </button>
                        )}
                        <button type="button" className="bdm-btn ghost" onClick={() => setHint("先放着：只本次高亮，不写数据，下次点还会浮")}>
                            暂时放着
                        </button>
                        <button type="button" className="bdm-btn ghost" onClick={() => setSelCard(null)}>
                            取消选择
                        </button>
                    </div>
                ) : (
                    <div className="bdm-row">
                        <span className="bdm-note">点一张纸 → 同源的同时浮起（其余变暗）；点线中段的圆点 → 标签、确认、断开。纸能拖，拖过的位置「整理」不碰。</span>
                    </div>
                )}
            </div>
        </div>
    );
}
