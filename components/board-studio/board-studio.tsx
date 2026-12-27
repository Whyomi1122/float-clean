// components/board-studio/board-studio.tsx
// 板面：左边旋钮、右边真板（与手机端同一套）。制版台里直接开浮层，不跳页。

"use client";

import { useEffect, useRef, useState } from "react";
import {
    DEFAULT_DESIGN,
    PRESETS,
    loadDesign,
    saveDesign,
    type BoardDesign,
    type BoardPresetId,
} from "@/lib/board-design";
import { buildBoardSyncPack, importBoardSyncPack, parseBoardSyncPack } from "@/lib/board-studio/paper-edit";
import { PHONE_LAYOUT_DEFAULT, loadPhoneLayout, savePhoneLayout, type PhoneLayout } from "@/lib/board-studio/phone-layout";
import { BoardStage } from "./stage";
import "./board-studio.css";

export function BoardStudio(props: { onClose?: () => void }) {
    const [d, setD] = useState<BoardDesign>(DEFAULT_DESIGN);
    const [dirty, setDirty] = useState(false);
    const [savedAt, setSavedAt] = useState("");
    /** 右边看电脑端还是手机端（手机端只是预览，不改电脑端的任何东西） */
    const [side, setSide] = useState<"pc" | "phone">("pc");
    /** 手机端尺寸：手机端自己一版尺寸，文字内容跟电脑端同一份 */
    const [pl, setPl] = useState<PhoneLayout>(PHONE_LAYOUT_DEFAULT);
    const [plDirty, setPlDirty] = useState(false);
    const [plSavedAt, setPlSavedAt] = useState("");

    useEffect(() => {
        setD({ ...loadDesign(), pin: "red", line: "crimson", light: "tl" });
        setPl(loadPhoneLayout());
    }, []);

    const patchPhone = (part: Partial<PhoneLayout>) => {
        setPl((prev) => ({ ...prev, ...part }));
        setPlDirty(true);
    };

    /** 手机端预览里拖出来的上下位置：拖一下就立刻存（跟做纸页的尺寸滑杆一样，不靠「保存手机端」） */
    const patchPhoneSave = (part: Partial<PhoneLayout>) => {
        const next = { ...pl, ...part };
        setPl(next);
        savePhoneLayout(next);
        setPlDirty(false);
        const now = new Date();
        setPlSavedAt(`${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`);
    };

    const doSavePhone = () => {
        savePhoneLayout(pl);
        setPlDirty(false);
        const now = new Date();
        setPlSavedAt(`${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`);
    };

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

    /** 互通：导出改过的纸 + 划线注释成一个文件；导入时先认格式，认不出就不动 */
    const fileRef = useRef<HTMLInputElement | null>(null);
    const [syncMsg, setSyncMsg] = useState("");
    const exportSync = () => {
        const pack = buildBoardSyncPack();
        const n = Object.keys(pack.overrides).length;
        const m = Object.keys(pack.edits).length;
        if (!n && !m && !pack.boardState) {
            setSyncMsg("这台机器还没有改过的纸、划线注释或板面布局");
            return;
        }
        const text = JSON.stringify(pack, null, 2);
        const blob = new Blob([text], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `float-board-sync-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        setSyncMsg(`已导出：改过的纸 ${n} 张 · 划线注释 ${m} 张纸${pack.boardState ? " · 板面布局 1 份" : ""}`);
    };
    const importSync = async (file: File) => {
        try {
            const text = await file.text();
            const pack = parseBoardSyncPack(text);
            if (!pack) {
                setSyncMsg("这个文件不是互通包（认不出格式），没有动本机数据");
                return;
            }
            const got = importBoardSyncPack(pack);
            // 板面那边监听 localStorage 变化不会自己刷新，直接重新读一遍（纸 + 布局各喊一次）
            window.dispatchEvent(new StorageEvent("storage", { key: "board-studio:paper-overrides:v1" }));
            if (got.boardState) {
                window.dispatchEvent(new StorageEvent("storage", { key: "board-studio:board-state:v1" }));
            }
            setSyncMsg(
                `已导入：改过的纸 ${got.overrides} 张 · 划线注释 ${got.edits} 张纸${got.boardState ? " · 板面布局已整份覆盖本机" : "（这份包没带板面布局）"}`,
            );
        } catch {
            setSyncMsg("读不了这个文件");
        }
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

                <div className="bs-phone">
                    <b>手机端 · 板子</b>
                    <p>
                        板面这边只管「板子占屏宽」这一件（手机端适配）。纸的宽高、字大小做在制版台做纸那边（制版台 → 右列「手机端尺寸」），两边的纸、文字、划线注释都是同一份。调完点右边的「手机端」看效果。
                    </p>
                    <Row label="板子占屏宽" value={`${Math.round(pl.boardWidthRatio * 100)}%`}>
                        <input
                            type="range"
                            min={0.4}
                            max={1.1}
                            step={0.01}
                            value={pl.boardWidthRatio}
                            onChange={(e) => patchPhone({ boardWidthRatio: Number(e.target.value) })}
                        />
                    </Row>
                    <div className="bs-actions">
                        <button type="button" className={`bs-save${plDirty ? " dirty" : ""}`} onClick={doSavePhone}>
                            {plDirty ? "保存手机端" : "已保存"}
                        </button>
                        <button
                            type="button"
                            className="bs-reset"
                            onClick={() => {
                                setPl({ ...loadPhoneLayout(), boardWidthRatio: PHONE_LAYOUT_DEFAULT.boardWidthRatio });
                                setPlDirty(true);
                            }}
                        >
                            还原默认
                        </button>
                    </div>
                    <div className="bs-foot">
                        <span className={plDirty ? "dirty" : ""}>
                            {plDirty ? "有改动未保存" : plSavedAt ? `已存本地 · ${plSavedAt}` : "已存本地"}
                        </span>
                    </div>
                </div>

                <div className="bs-sync">
                    <b>互通</b>
                    <p>把这台机器上「改过的纸 + 划线注释 + 板面布局」打成一个文件；另一台（手机 / 电脑）点导入就搬过去。导入的那份说了算。</p>
                    <div className="bs-sync-row">
                        <button type="button" className="bs-sync-btn" onClick={exportSync}>
                            导出改过的纸
                        </button>
                        <button type="button" className="bs-sync-btn" onClick={() => fileRef.current?.click()}>
                            导入
                        </button>
                        <input
                            ref={fileRef}
                            type="file"
                            accept="application/json,.json"
                            style={{ display: "none" }}
                            onChange={(e) => {
                                const f = e.target.files?.[0];
                                e.target.value = "";
                                if (f) void importSync(f);
                            }}
                        />
                    </div>
                    {syncMsg ? <p className="bs-sync-msg">{syncMsg}</p> : null}
                </div>
            </div>

            <div className="bs-right">
                <div className="bs-tabs">
                    <button type="button" className={side === "pc" ? "on" : ""} onClick={() => setSide("pc")}>
                        电脑端
                    </button>
                    <button type="button" className={side === "phone" ? "on" : ""} onClick={() => setSide("phone")}>
                        手机端
                    </button>
                </div>
                {side === "pc" ? (
                    <div className="bs-stage-pc">
                        <BoardStage design={d} />
                    </div>
                ) : (
                    <div className="bs-phone-view">
                        {/* 手机横屏（960×432）按比例预览：板子 / 纸 / 字都按左边「手机端尺寸」当前的值画 */}
                        <div className="bs-phone-screen">
                            <BoardStage design={d} mobile phone={pl} phoneEdit onPhoneTop={(t) => patchPhoneSave({ boardTop: t })} />
                        </div>
                        <div className="bs-phone-hintrow">
                            <p className="bs-phone-hint">
                                手机端预览 · 板子占屏宽 {Math.round(pl.boardWidthRatio * 100)}% · 上下位置 {Math.round((pl.boardTop ?? 0.5) * 100)}%（0 贴顶 / 50 居中 / 100 贴底）
                                <br />
                                纸的宽高 / 字大小在制版台「做纸」页右列调；在预览里按住空白上下拖可挪板子（背景图不动），拖完立刻记住，手机端照这个位置摆
                            </p>
                            <button type="button" className="bs-phone-reset" onClick={() => patchPhoneSave({ boardTop: 0.5 })}>
                                回中
                            </button>
                        </div>
                    </div>
                )}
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
