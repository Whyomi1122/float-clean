"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { PaperSheet } from "@/components/paper-studio/paper-sheet";
import { PAPER_ORGS, createPaperDoc } from "@/lib/paper-studio/presets";
import {
    MAX_EXTRA_LINES,
    MAX_EXTRA_LINE_LEN,
    PAPER_KIND_LABEL,
    PAPER_LAYOUT_LABEL,
    PAPER_TONE_LABEL,
    clampExtraLines,
    type OrgId,
    type PaperBlock,
    type PaperBlockType,
    type PaperDoc,
    type PaperKind,
    type PaperLayout,
    type PaperLine,
    type PaperTone,
} from "@/lib/paper-studio/types";

const DRAFT_KEY = "paper-studio:draft:v1";

const KINDS: PaperKind[] = ["court", "police", "prosec", "medical", "photo"];
const TONES: PaperTone[] = ["white", "cream", "dark"];
const LAYOUTS: PaperLayout[] = ["official", "typewriter", "table"];
const ORG_IDS: OrgId[] = ["court", "prosecution", "police", "hospital"];

const BLOCK_LABEL: Record<PaperBlockType, string> = {
    p: "段落",
    hl: "小标题",
    q: "引语",
    time: "时间戳",
    gap: "缺页线",
};

function clone<T>(value: T): T {
    return JSON.parse(JSON.stringify(value)) as T;
}

export function PaperStudio() {
    const [doc, setDoc] = useState<PaperDoc>(() => createPaperDoc("court"));
    const [toast, setToast] = useState("");

    useEffect(() => {
        try {
            const raw = window.localStorage.getItem(DRAFT_KEY);
            if (!raw) return;
            const parsed = JSON.parse(raw) as PaperDoc;
            if (parsed && parsed.version === 1 && parsed.kind) setDoc(parsed);
        } catch {
            /* 草稿坏了就当没有 */
        }
    }, []);

    const flash = useCallback((text: string) => {
        setToast(text);
        window.setTimeout(() => setToast(""), 1600);
    }, []);

    const patch = useCallback((next: Partial<PaperDoc>) => {
        setDoc((prev) => ({ ...prev, ...next }));
    }, []);

    const switchKind = useCallback(
        (kind: PaperKind) => {
            setDoc((prev) => {
                if (prev.kind === kind) return prev;
                return createPaperDoc(kind);
            });
        },
        [],
    );

    const setLineAt = useCallback((field: "meta" | "extras" | "signs", index: number, next: Partial<PaperLine>) => {
        setDoc((prev) => {
            const list = prev[field].map((line, i) => (i === index ? { ...line, ...next } : line));
            return { ...prev, [field]: field === "extras" ? clampExtraLines(list) : list };
        });
    }, []);

    const removeLineAt = useCallback((field: "meta" | "extras" | "signs", index: number) => {
        setDoc((prev) => ({ ...prev, [field]: prev[field].filter((_, i) => i !== index) }));
    }, []);

    const addLine = useCallback((field: "meta" | "extras" | "signs") => {
        setDoc((prev) => {
            if (field === "extras" && prev.extras.length >= MAX_EXTRA_LINES) return prev;
            return { ...prev, [field]: [...prev[field], { k: "", v: "" }] };
        });
    }, []);

    const setBlockAt = useCallback((index: number, next: Partial<PaperBlock>) => {
        setDoc((prev) => ({
            ...prev,
            blocks: prev.blocks.map((block, i) => (i === index ? { ...block, ...next } : block)),
        }));
    }, []);

    const moveBlock = useCallback((index: number, dir: -1 | 1) => {
        setDoc((prev) => {
            const target = index + dir;
            if (target < 0 || target >= prev.blocks.length) return prev;
            const blocks = [...prev.blocks];
            const [item] = blocks.splice(index, 1);
            blocks.splice(target, 0, item);
            return { ...prev, blocks };
        });
    }, []);

    const removeBlock = useCallback((index: number) => {
        setDoc((prev) => ({ ...prev, blocks: prev.blocks.filter((_, i) => i !== index) }));
    }, []);

    const addBlock = useCallback(() => {
        setDoc((prev) => ({ ...prev, blocks: [...prev.blocks, { type: "p", text: "" }] }));
    }, []);

    const saveDraft = useCallback(() => {
        try {
            window.localStorage.setItem(DRAFT_KEY, JSON.stringify(doc));
            flash("已存草稿");
        } catch {
            flash("存不下（浏览器拒绝写入）");
        }
    }, [doc, flash]);

    const copyJson = useCallback(async () => {
        const text = JSON.stringify(doc, null, 2);
        try {
            await navigator.clipboard.writeText(text);
            flash("JSON 已复制");
        } catch {
            const area = document.createElement("textarea");
            area.value = text;
            document.body.appendChild(area);
            area.select();
            document.execCommand("copy");
            area.remove();
            flash("JSON 已复制");
        }
    }, [doc, flash]);

    const loadDraft = useCallback(() => {
        try {
            const raw = window.localStorage.getItem(DRAFT_KEY);
            if (!raw) {
                flash("没有草稿");
                return;
            }
            setDoc(JSON.parse(raw) as PaperDoc);
            flash("已载入草稿");
        } catch {
            flash("草稿读不出来");
        }
    }, [flash]);

    const org = PAPER_ORGS[doc.orgId];
    const extraFull = doc.extras.length >= MAX_EXTRA_LINES;
    const jsonSize = useMemo(() => JSON.stringify(doc).length, [doc]);

    return (
        <div className="studio-root">
            <div className="studio-bar">
                <div className="studio-brand">
                    制版台
                    <small>PAPER STUDIO</small>
                </div>
                <div className="studio-kinds">
                    {KINDS.map((kind) => (
                        <button
                            key={kind}
                            type="button"
                            className={`studio-tab${doc.kind === kind ? " on" : ""}`}
                            onClick={() => switchKind(kind)}
                        >
                            {PAPER_KIND_LABEL[kind]}
                        </button>
                    ))}
                </div>
                <div className="studio-bar-right">
                    <button type="button" className="studio-btn" onClick={loadDraft}>
                        载入草稿
                    </button>
                    <button type="button" className="studio-btn" onClick={saveDraft}>
                        存草稿
                    </button>
                    <button type="button" className="studio-btn primary" onClick={copyJson}>
                        复制 JSON
                    </button>
                </div>
            </div>

            <div className="studio-body">
                {/* 左：内容 */}
                <div className="studio-col left">
                    <div className="studio-group">
                        <h4>抬头</h4>
                        <label className="studio-field">
                            <span>机构</span>
                            <select
                                className="studio-select"
                                value={doc.orgId}
                                onChange={(event) => patch({ orgId: event.target.value as OrgId })}
                            >
                                {ORG_IDS.map((id) => (
                                    <option key={id} value={id}>
                                        {PAPER_ORGS[id].name}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <label className="studio-field">
                            <span>标题</span>
                            <input
                                className="studio-input"
                                value={doc.title}
                                onChange={(event) => patch({ title: event.target.value })}
                            />
                        </label>
                        <label className="studio-field">
                            <span>文号</span>
                            <input
                                className="studio-input"
                                value={doc.no}
                                onChange={(event) => patch({ no: event.target.value })}
                                placeholder={org.noPrefix}
                            />
                        </label>
                        <label className="studio-field">
                            <span>页次 / 角标</span>
                            <input
                                className="studio-input"
                                value={doc.pageLabel}
                                onChange={(event) => patch({ pageLabel: event.target.value })}
                                placeholder="p.2 / 5"
                            />
                        </label>
                    </div>

                    <div className="studio-group">
                        <h4>骨架字段</h4>
                        {doc.meta.map((line, index) => (
                            <div className="studio-line" key={`meta-${index}`}>
                                <input
                                    className="studio-input"
                                    value={line.k}
                                    onChange={(event) => setLineAt("meta", index, { k: event.target.value })}
                                    placeholder="栏名"
                                />
                                <input
                                    className="studio-input"
                                    value={line.v}
                                    onChange={(event) => setLineAt("meta", index, { v: event.target.value })}
                                    placeholder="值（留空 = 灰线）"
                                />
                                <button
                                    type="button"
                                    className="studio-x"
                                    onClick={() => removeLineAt("meta", index)}
                                    title="删除"
                                >
                                    ×
                                </button>
                            </div>
                        ))}
                        <button type="button" className="studio-add" onClick={() => addLine("meta")}>
                            + 加一条骨架字段
                        </button>
                    </div>

                    <div className="studio-group">
                        <h4>正文</h4>
                        {doc.blocks.map((block, index) => (
                            <div className="studio-block" key={`block-${index}`}>
                                <div className="studio-block-top">
                                    <select
                                        className="studio-select"
                                        value={block.type}
                                        onChange={(event) =>
                                            setBlockAt(index, { type: event.target.value as PaperBlockType })
                                        }
                                    >
                                        {(Object.keys(BLOCK_LABEL) as PaperBlockType[]).map((type) => (
                                            <option key={type} value={type}>
                                                {BLOCK_LABEL[type]}
                                            </option>
                                        ))}
                                    </select>
                                    <span style={{ flex: 1 }} />
                                    <button
                                        type="button"
                                        className="studio-mini"
                                        onClick={() => moveBlock(index, -1)}
                                        title="上移"
                                    >
                                        ↑
                                    </button>
                                    <button
                                        type="button"
                                        className="studio-mini"
                                        onClick={() => moveBlock(index, 1)}
                                        title="下移"
                                    >
                                        ↓
                                    </button>
                                    <button
                                        type="button"
                                        className="studio-x"
                                        onClick={() => removeBlock(index)}
                                        title="删除"
                                    >
                                        ×
                                    </button>
                                </div>
                                <textarea
                                    className="studio-textarea"
                                    value={block.text}
                                    onChange={(event) => setBlockAt(index, { text: event.target.value })}
                                />
                            </div>
                        ))}
                        <button type="button" className="studio-add" onClick={addBlock}>
                            + 加一段正文
                        </button>
                    </div>

                    <div className="studio-group">
                        <h4>自定义行（{doc.extras.length}/{MAX_EXTRA_LINES}）</h4>
                        {doc.extras.map((line, index) => (
                            <div className="studio-line" key={`extra-${index}`}>
                                <input
                                    className="studio-input"
                                    value={line.k}
                                    maxLength={MAX_EXTRA_LINE_LEN}
                                    onChange={(event) => setLineAt("extras", index, { k: event.target.value })}
                                    placeholder="栏名"
                                />
                                <input
                                    className="studio-input"
                                    value={line.v}
                                    maxLength={MAX_EXTRA_LINE_LEN}
                                    onChange={(event) => setLineAt("extras", index, { v: event.target.value })}
                                    placeholder="值"
                                />
                                <button
                                    type="button"
                                    className="studio-x"
                                    onClick={() => removeLineAt("extras", index)}
                                    title="删除"
                                >
                                    ×
                                </button>
                            </div>
                        ))}
                        <button type="button" className="studio-add" onClick={() => addLine("extras")} disabled={extraFull}>
                            {extraFull ? "自定义行已到上限" : "+ 加一行"}
                        </button>
                    </div>

                    <div className="studio-group">
                        <h4>签名栏</h4>
                        {doc.signs.map((line, index) => (
                            <div className="studio-line" key={`sign-${index}`}>
                                <input
                                    className="studio-input"
                                    value={line.k}
                                    onChange={(event) => setLineAt("signs", index, { k: event.target.value })}
                                    placeholder="栏名"
                                />
                                <input
                                    className="studio-input"
                                    value={line.v}
                                    onChange={(event) => setLineAt("signs", index, { v: event.target.value })}
                                    placeholder="署名"
                                />
                                <button
                                    type="button"
                                    className="studio-x"
                                    onClick={() => removeLineAt("signs", index)}
                                    title="删除"
                                >
                                    ×
                                </button>
                            </div>
                        ))}
                        <button type="button" className="studio-add" onClick={() => addLine("signs")}>
                            + 加一格签名
                        </button>
                    </div>

                    <div className="studio-group">
                        <h4>落款</h4>
                        <label className="studio-field">
                            <span>日期</span>
                            <input
                                className="studio-input"
                                value={doc.date}
                                onChange={(event) => patch({ date: event.target.value })}
                            />
                        </label>
                        <label className="studio-field">
                            <span>页脚一行</span>
                            <input
                                className="studio-input"
                                value={doc.footer}
                                onChange={(event) => patch({ footer: event.target.value })}
                            />
                        </label>
                    </div>
                </div>

                {/* 中：实时预览 */}
                <div className="studio-col mid">
                    <PaperSheet doc={doc} />
                </div>

                {/* 右：版式 */}
                <div className="studio-col right">
                    <div className="studio-group">
                        <h4>色调</h4>
                        {TONES.map((tone) => (
                            <button
                                key={tone}
                                type="button"
                                className={`studio-tab${doc.tone === tone ? " on" : ""}`}
                                style={{ marginRight: 6, marginBottom: 6 }}
                                onClick={() => patch({ tone })}
                            >
                                {PAPER_TONE_LABEL[tone]}
                            </button>
                        ))}
                    </div>
                    <div className="studio-group">
                        <h4>版式</h4>
                        {LAYOUTS.map((layout) => (
                            <button
                                key={layout}
                                type="button"
                                className={`studio-tab${doc.layout === layout ? " on" : ""}`}
                                style={{ marginRight: 6, marginBottom: 6 }}
                                onClick={() => patch({ layout })}
                            >
                                {PAPER_LAYOUT_LABEL[layout]}
                            </button>
                        ))}
                    </div>
                    <div className="studio-group">
                        <h4>说明</h4>
                        <p className="studio-hint">
                            预览就是实机那张纸，同一套组件，不会走样。
                            <br />
                            空字段会渲染成灰线，不崩版。
                            <br />
                            JSON 约 {jsonSize} 字节。
                        </p>
                    </div>
                    <div className="studio-group">
                        <h4>下一步</h4>
                        <button
                            type="button"
                            className="studio-add"
                            onClick={() => setDoc(createPaperDoc(doc.kind))}
                        >
                            按当前纸型重置
                        </button>
                    </div>
                </div>
            </div>

            {toast ? <div className="studio-toast">{toast}</div> : null}
        </div>
    );
}
