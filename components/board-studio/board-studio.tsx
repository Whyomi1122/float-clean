// components/board-studio/board-studio.tsx
// 板面：左边旋钮、右边真板（与手机端同一套）。制版台里直接开浮层，不跳页。

"use client";

import { useEffect, useState } from "react";
import {
    DEFAULT_DESIGN,
    PRESETS,
    loadDesign,
    saveDesign,
    type BoardDesign,
    type BoardPresetId,
} from "@/lib/board-design";
import { BoardStage } from "./stage";
import "./board-studio.css";

export function BoardStudio(props: { onClose?: () => void }) {
    const [d, setD] = useState<BoardDesign>(DEFAULT_DESIGN);
    const [dirty, setDirty] = useState(false);
    const [savedAt, setSavedAt] = useState("");

    useEffect(() => {
        setD({ ...loadDesign(), pin: "red", line: "crimson", light: "tl" });
    }, []);

    const patch = (part: Partial<BoardDesign>) => {
        setD((prev) => ({ ...prev, ...part }));
        setDirty(true);
    };

    const pickPreset = (id: BoardPresetId) => {
        setD((prev) => ({ ...prev, preset: id }));
        setDirty(true);
    };

    const doSave = () => {
        saveDesign(d);
        setDirty(false);
        const now = new Date();
        setSavedAt(`${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`);
    };

    return (
        <div className="bs-wrap">
            <div className="bs-left">
                <div className="bs-left-head">
                    <h1>板面</h1>
                    {props.onClose && (
                        <button type="button" className="bs-close" onClick={props.onClose}>
                            合上
                        </button>
                    )}
                </div>
                <p className="bs-sub">板就在右边。直接拿手拨——纸能拖、标签能改。不开放的那些（钉、线、光）已经锁死。</p>

                <div className="bs-presets">
                    {([1, 2] as BoardPresetId[]).map((id) => (
                        <button key={id} type="button" className={d.preset === id ? "on" : ""} onClick={() => pickPreset(id)}>
                            <b>{PRESETS[id].name}</b>
                            <span>{PRESETS[id].note}</span>
                        </button>
                    ))}
                </div>

                <Row label="底不透明度" value={`${Math.round(d.opacity * 100)}%`}>
                    <input type="range" min={0.3} max={0.98} step={0.01} value={d.opacity} onChange={(e) => patch({ opacity: Number(e.target.value) })} />
                </Row>
                <Row label="背景模糊" value={`${Math.round(d.blur)}px`}>
                    <input type="range" min={0} max={24} step={1} value={d.blur} onChange={(e) => patch({ blur: Number(e.target.value) })} />
                </Row>
                <Row label="投影强度" value={`${Math.round(d.shadow * 100)}%`}>
                    <input type="range" min={0} max={1} step={0.05} value={d.shadow} onChange={(e) => patch({ shadow: Number(e.target.value) })} />
                </Row>

                <p className="bs-locked">
                    固定：纸暖白 · 纸歪 2.2° · 图钉暗红 · 线暗红（都是实线）· 光左上
                </p>

                <label className="bs-row" style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", cursor: "pointer" }}>
                    <span className="bs-row-head" style={{ marginBottom: 0 }}>指印水印</span>
                    <input
                        type="checkbox"
                        checked={d.fingerprint !== false}
                        onChange={(e) => patch({ fingerprint: e.target.checked })}
                    />
                </label>

                <div className="bs-actions">
                    <button type="button" className={`bs-save${dirty ? " dirty" : ""}`} onClick={doSave}>
                        {dirty ? "保存款式" : "已保存"}
                    </button>
                    <button type="button" className="bs-reset" onClick={() => { setD(PRESETS[d.preset].base); setDirty(true); }}>
                        还原默认
                    </button>
                </div>

                <div className="bs-foot">
                    <span className={dirty ? "dirty" : ""}>{dirty ? "有改动未保存" : savedAt ? `已存本地 · ${savedAt}` : "已存本地"}</span>
                </div>
            </div>

            <div className="bs-right">
                <BoardStage design={d} />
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
