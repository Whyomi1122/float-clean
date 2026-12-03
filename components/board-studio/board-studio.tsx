// components/board-studio/board-studio.tsx
// 板面：左边旋钮，右边实时预览。只调“气质”，不调“板上有什么”。

"use client";

import { useEffect, useMemo, useState } from "react";
import {
    DEFAULT_DESIGN,
    PRESETS,
    boardColor,
    boardInk,
    lineColor,
    loadDesign,
    paperColor,
    pinColor,
    saveDesign,
    type BoardDesign,
    type BoardPresetId,
    type LineId,
    type PinId,
} from "@/lib/board-design";
import "./board-studio.css";

const SAMPLE = [
    { id: "E-01", name: "CCTV 节选帧 23:41:12", x: 8, y: 12, w: 150, h: 196 },
    { id: "E-02", name: "西大门署现场笔录", x: 27, y: 22, w: 158, h: 208 },
    { id: "E-03", name: "第一次讯问录像", x: 50, y: 14, w: 146, h: 190 },
    { id: "E-04", name: "值班表（节选）", x: 68, y: 34, w: 150, h: 198 },
    { id: "E-05", name: "证人陈述要点", x: 16, y: 46, w: 152, h: 200 },
    { id: "E-06", name: "通话记录", x: 42, y: 50, w: 144, h: 188 },
];

export function BoardStudio() {
    const [d, setD] = useState<BoardDesign>(DEFAULT_DESIGN);
    const [saved, setSaved] = useState("");

    useEffect(() => {
        setD(loadDesign());
    }, []);

    const patch = (part: Partial<BoardDesign>) => {
        setD((prev) => {
            const next = { ...prev, ...part };
            saveDesign(next);
            return next;
        });
    };

    const pickPreset = (id: BoardPresetId) => {
        const base = PRESETS[id].base;
        setD(base);
        saveDesign(base);
        setSaved(`已换成「${PRESETS[id].name}」`);
    };

    const bg = boardColor(d.preset, d.opacity);
    const ink = boardInk(d.preset);
    const paper = paperColor(d.tint);
    const line = lineColor(d.line);
    const pin = pinColor(d.pin);

    const shadow = useMemo(
        () => `0 ${Math.round(6 + d.shadow * 18)}px ${Math.round(10 + d.shadow * 26)}px rgba(0,0,0,${0.25 + d.shadow * 0.4})`,
        [d.shadow],
    );

    return (
        <div className="bs-wrap">
            <div className="bs-left">
                <h1>板面</h1>
                <p className="bs-sub">证据板的气质在这里定。只改光、色、钉、线，不改板上有什么。</p>

                <div className="bs-presets">
                    {([1, 2, 3, 4] as BoardPresetId[]).map((id) => (
                        <button
                            key={id}
                            type="button"
                            className={d.preset === id ? "on" : ""}
                            onClick={() => pickPreset(id)}
                        >
                            <b>{PRESETS[id].name}</b>
                            <span>{PRESETS[id].note}</span>
                        </button>
                    ))}
                </div>

                <Row label="底不透明度" value={`${Math.round(d.opacity * 100)}%`}>
                    <input type="range" min={0.55} max={0.98} step={0.01} value={d.opacity} onChange={(e) => patch({ opacity: Number(e.target.value) })} />
                </Row>
                <Row label="背景模糊" value={`${d.blur}`}>
                    <input type="range" min={0} max={14} step={1} value={d.blur} onChange={(e) => patch({ blur: Number(e.target.value) })} />
                </Row>
                <Row label="投影强度" value={`${Math.round(d.shadow * 100)}%`}>
                    <input type="range" min={0} max={1} step={0.05} value={d.shadow} onChange={(e) => patch({ shadow: Number(e.target.value) })} />
                </Row>
                <Row label="纸的黄度" value={`${Math.round(d.tint * 100)}%`}>
                    <input type="range" min={0} max={1} step={0.02} value={d.tint} onChange={(e) => patch({ tint: Number(e.target.value) })} />
                </Row>
                <Row label="纸的倾斜" value={`${d.tilt.toFixed(1)}°`}>
                    <input type="range" min={0} max={2.5} step={0.1} value={d.tilt} onChange={(e) => patch({ tilt: Number(e.target.value) })} />
                </Row>
                <Row label="划痕颗粒" value={`${Math.round(d.grain * 100)}%`}>
                    <input type="range" min={0} max={1} step={0.02} value={d.grain} onChange={(e) => patch({ grain: Number(e.target.value) })} />
                </Row>

                <div className="bs-line">
                    <span>图钉</span>
                    <div className="bs-opts">
                        {(["red", "black", "silver", "amber"] as PinId[]).map((p) => (
                            <button key={p} type="button" className={d.pin === p ? "on" : ""} onClick={() => patch({ pin: p })}>
                                <i style={{ background: pinColor(p) }} />
                                {{ red: "红", black: "黑", silver: "银", amber: "黄" }[p]}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="bs-line">
                    <span>线的颜色</span>
                    <div className="bs-opts">
                        {(["crimson", "white", "yellow"] as LineId[]).map((l) => (
                            <button key={l} type="button" className={d.line === l ? "on" : ""} onClick={() => patch({ line: l })}>
                                <i style={{ background: lineColor(l) }} />
                                {{ crimson: "暗红", white: "白", yellow: "黄" }[l]}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="bs-line">
                    <span>光源</span>
                    <div className="bs-opts">
                        <button type="button" className={d.light === "tl" ? "on" : ""} onClick={() => patch({ light: "tl" })}>
                            左上
                        </button>
                        <button type="button" className={d.light === "tr" ? "on" : ""} onClick={() => patch({ light: "tr" })}>
                            右上
                        </button>
                    </div>
                </div>

                <div className="bs-foot">
                    <a href="/paper-studio">‹ 回制版台</a>
                    <span>已存本地 · 证据板会读它</span>
                    {saved && <b>{saved}</b>}
                </div>
            </div>

            <div className="bs-right">
                <div
                    className="bs-preview"
                    style={{
                        background: bg,
                        backdropFilter: `blur(${d.blur}px)`,
                        color: ink,
                    }}
                >
                    <div className={`bs-light ${d.light}`} />
                    <div className="bs-grain" style={{ opacity: d.grain }} />

                    <div className="bs-head">
                        <b>九号出口 · 无效点头</b>
                        <span>2027고합0147 · 证据板</span>
                    </div>

                    <svg className="bs-thread" viewBox="0 0 1000 640" preserveAspectRatio="none">
                        <line x1={200} y1={170} x2={520} y2={210} stroke={line} strokeWidth={2} />
                        <line x1={520} y1={210} x2={700} y2={300} stroke={line} strokeWidth={2} />
                        <circle cx={200} cy={170} r={5} fill={line} />
                        <circle cx={520} cy={210} r={5} fill={line} />
                        <circle cx={700} cy={300} r={5} fill={line} />
                    </svg>

                    {SAMPLE.map((s, i) => (
                        <div
                            key={s.id}
                            className="bs-paper"
                            style={{
                                left: `${s.x}%`,
                                top: `${s.y}%`,
                                width: s.w,
                                height: s.h,
                                background: paper,
                                boxShadow: shadow,
                                transform: `rotate(${(i % 2 === 0 ? 1 : -1) * d.tilt}deg)`,
                            }}
                        >
                            <span className="bs-paper-id">{s.id}</span>
                            <b>{s.name}</b>
                            <span className="bs-paper-mark">节选 · {2027 + (i % 3)}</span>
                            <i className="bs-pin" style={{ background: pin }} />
                        </div>
                    ))}
                </div>
                <div className="bs-note">预览与实际板子同比例；实际画布 1400×1000，手机上适配宽度。</div>
            </div>
        </div>
    );
}

function Row(props: { label: string; value: string; children: React.ReactNode }) {
    return (
        <label className="bs-row">
            <span className="bs-row-head">
                {props.label}
                <b>{props.value}</b>
            </span>
            {props.children}
        </label>
    );
}
