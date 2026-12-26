"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { PaperSeal } from "@/components/paper-studio/paper-seal";
import { PaperSheet } from "@/components/paper-studio/paper-sheet";
import { hasAuxApi, splitByGlossary, translateWithAi } from "@/lib/paper-studio/korean-ai";
import { HAND_FONTS, type HandFontId } from "@/lib/paper-studio/hand-fonts";
import { PAPER_ORGS, createPaperDoc, resolvePaperSeal } from "@/lib/paper-studio/presets";
import { formatDate, formatTitle } from "@/lib/paper-studio/format";
import { readHandoff, saveOverride, type PaperHandoff } from "@/lib/board-studio/paper-edit";
import { PHONE_LAYOUT_DEFAULT, PHONE_PAPER_PRESETS, loadPhoneLayout, phonePaperOf, savePhoneLayout, type PhoneLayout, type PhonePaperSize } from "@/lib/board-studio/phone-layout";
import { paperCardSize } from "@/lib/board-studio/paper-card-size";
import {
    MAX_EXTRA_LINES,
    MAX_EXTRA_LINE_LEN,
    NO_SEAL_KINDS,
    ORG_KINDS,
    PLANNED_KINDS,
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
    type PaperSign,
    type PaperTone,
} from "@/lib/paper-studio/types";

const DRAFT_KEY = "paper-studio:draft:v1";

const TONES: PaperTone[] = ["white", "cream", "dark"];
const LAYOUTS: PaperLayout[] = ["official", "typewriter", "table", "note", "fax"];

const BLOCK_LABEL: Record<PaperBlockType, string> = {
    p: "段落",
    hl: "小标题",
    q: "引语",
    time: "时间戳",
    gap: "缺页线",
    table: "表格",
};

function clone<T>(value: T): T {
    return JSON.parse(JSON.stringify(value)) as T;
}

export function PaperStudio() {
    const [doc, setDoc] = useState<PaperDoc>(() => createPaperDoc("court"));
    const [toast, setToast] = useState("");
    /** 从板面点「改这张纸」进来的：知道在改哪张纸、谁的份 */
    const [handoff, setHandoff] = useState<PaperHandoff | null>(null);
    /** 手机端纸尺寸：按纸种各一套（做纸这边调，板面那边只管板子占屏宽） */
    const [pl, setPl] = useState<PhoneLayout>(PHONE_LAYOUT_DEFAULT);

    useEffect(() => {
        setPl(loadPhoneLayout());
    }, []);

    /** 拖一下就存（不另设保存键，跟「存回板面」互不干扰）；只改当前这个纸种 */
    const patchPhonePaper = (kind: PaperKind, part: Partial<PhonePaperSize>) => {
        setPl((prev) => {
            const cur = phonePaperOf(prev, kind);
            const next: PhoneLayout = { ...prev, papers: { ...prev.papers, [kind]: { ...cur, ...part } } };
            savePhoneLayout(next);
            return next;
        });
    };

    /** 当前纸种这套手机端尺寸还原成预设 */
    const resetPhonePaper = (kind: PaperKind) => {
        setPl((prev) => {
            const papers = { ...prev.papers };
            delete papers[kind];
            const next: PhoneLayout = { ...prev, papers };
            savePhoneLayout(next);
            return next;
        });
    };

    useEffect(() => {
        // 从板面进来的优先：直接载入那张纸，不吃昨天的草稿
        const fromBoard = readHandoff();
        if (fromBoard) {
            setHandoff(fromBoard);
            setDoc(fromBoard.doc);
            return;
        }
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

    /** 顶栏：只选机构 → 机构下选文书种类 */
    const switchOrg = useCallback(
        (orgId: OrgId) => {
            setDoc((prev) => {
                if (prev.orgId === orgId) return prev;
                const firstKind = ORG_KINDS[orgId][0];
                const next = createPaperDoc(firstKind);
                // 保留公共字段，换骨架
                return { ...next, tone: prev.tone, layout: next.layout };
            });
        },
        [],
    );

    const switchKind = useCallback(
        (kind: PaperKind) => {
            setDoc((prev) => {
                if (prev.kind === kind) return prev;
                return createPaperDoc(kind);
            });
        },
        [],
    );

    const setLineAt = useCallback((field: "meta" | "extras", index: number, next: Partial<PaperLine>) => {
        setDoc((prev) => {
            const list = prev[field].map((line, i) => (i === index ? { ...line, ...next } : line));
            return { ...prev, [field]: field === "extras" ? clampExtraLines(list) : list };
        });
    }, []);

    const removeLineAt = useCallback((field: "meta" | "extras", index: number) => {
        setDoc((prev) => ({ ...prev, [field]: prev[field].filter((_, i) => i !== index) }));
    }, []);

    const addLine = useCallback((field: "meta" | "extras") => {
        setDoc((prev) => {
            if (field === "extras" && prev.extras.length >= MAX_EXTRA_LINES) return prev;
            return { ...prev, [field]: [...prev[field], { k: "", v: "" }] };
        });
    }, []);

    const setSignAt = useCallback((index: number, next: Partial<PaperSign>) => {
        setDoc((prev) => ({
            ...prev,
            signs: prev.signs.map((sign, i) => (i === index ? { ...sign, ...next } : sign)),
        }));
    }, []);

    const removeSignAt = useCallback((index: number) => {
        setDoc((prev) => ({ ...prev, signs: prev.signs.filter((_, i) => i !== index) }));
    }, []);

    const addSign = useCallback(() => {
        setDoc((prev) => ({ ...prev, signs: [...prev.signs, { k: "", v: "" }] }));
    }, []);

    /** 把所有空缺的韩文位置收集成词表 */
    const collectTerms = useCallback((target: PaperDoc): string[] => {
        const terms = new Set<string>();
        if (!target.titleSub) terms.add(target.title);
        target.meta.forEach((line) => {
            if (!line.kSub) terms.add(line.k);
        });
        target.extras.forEach((line) => {
            if (!line.kSub) terms.add(line.k);
        });
        target.signs.forEach((sign) => {
            if (!sign.kSub) terms.add(sign.k);
        });
        target.blocks.forEach((block) => {
            if (block.type === "hl" && !block.sub) terms.add(block.text);
        });
        return Array.from(terms).map((term) => term.trim()).filter(Boolean);
    }, []);

    /** 把查到/翻到的韩文写回空缺处（已有值的不覆盖） */
    const applyKorean = useCallback((map: Record<string, string>) => {
        setDoc((prev) => {
            const next = clone(prev);
            if (!next.titleSub && map[next.title.trim()]) next.titleSub = map[next.title.trim()];
            next.meta = next.meta.map((line) =>
                !line.kSub && map[line.k.trim()] ? { ...line, kSub: map[line.k.trim()] } : line,
            );
            next.extras = next.extras.map((line) =>
                !line.kSub && map[line.k.trim()] ? { ...line, kSub: map[line.k.trim()] } : line,
            );
            next.signs = next.signs.map((sign) =>
                !sign.kSub && map[sign.k.trim()] ? { ...sign, kSub: map[sign.k.trim()] } : sign,
            );
            next.blocks = next.blocks.map((block) =>
                block.type === "hl" && !block.sub && map[block.text.trim()]
                    ? { ...block, sub: map[block.text.trim()] }
                    : block,
            );
            return next;
        });
    }, []);

    /** 词典补完再问 AI（走思维链翻译 API） */
    const fillKoreanAi = useCallback(async () => {
        const { hits, misses } = splitByGlossary(collectTerms(doc));
        applyKorean(hits);
        if (!misses.length) {
            flash("词典就够了，不用问 AI");
            return;
        }
        if (!hasAuxApi()) {
            flash("没配思维链翻译 API，只补了词典里的");
            return;
        }
        flash(`问 AI 中…（${misses.length} 个词）`);
        const translated = await translateWithAi(misses);
        applyKorean(translated);
        const total = Object.keys(hits).length + Object.keys(translated).length;
        flash(total ? `一共补了 ${total} 处` : "AI 也没译出来，先留空");
    }, [applyKorean, collectTerms, doc, flash]);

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

    /** 存回板面：写进覆盖层，板面那边切回标签页就换成这张（按「材料 + 人」分开存） */
    const saveToBoard = useCallback(() => {
        if (!handoff) return;
        saveOverride(handoff.evidenceId, handoff.owner, doc);
        flash(`已存回板面：${handoff.evidenceId}`);
    }, [doc, flash, handoff]);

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
    /** 手机端：当前这个纸种的一整套尺寸 + 它在手机板面上的实际大小（按手机横屏 960 宽、板子占屏宽算） */
    const cellPaper = phonePaperOf(pl, doc.kind);
    const baseCard = paperCardSize(doc.kind);
    const phoneBoardScale = (960 * pl.boardWidthRatio) / 1000;
    const phoneCardW = baseCard.w * cellPaper.paperW * phoneBoardScale;
    const phoneCardH = baseCard.h * cellPaper.paperH * phoneBoardScale;
    const seal = resolvePaperSeal(doc.orgId, doc.seal);
    const extraFull = doc.extras.length >= MAX_EXTRA_LINES;
    const kindsHere = ORG_KINDS[doc.orgId];
    const plannedHere = PLANNED_KINDS[doc.orgId];
    const jsonSize = useMemo(() => JSON.stringify(doc).length, [doc]);

    return (
        <div className="studio-root">
            <div className="studio-bar">
                <div className="studio-brand">
                    制版台
                    <small>PAPER STUDIO</small>
                    {handoff ? (
                        <em className="studio-handoff">
                            正在改 {handoff.evidenceId} · {handoff.evidenceName} · {handoff.owner === "pi" ? "皮韩宇" : handoff.owner === "kim" ? "金成帝" : "我"}那份
                        </em>
                    ) : null}
                </div>
                {/* 顶栏只选机构 */}
                <div className="studio-kinds">
                    {(Object.keys(PAPER_ORGS) as OrgId[]).map((id) => (
                        <button
                            key={id}
                            type="button"
                            className={`studio-tab${doc.orgId === id ? " on" : ""}`}
                            onClick={() => switchOrg(id)}
                        >
                            {PAPER_ORGS[id].name || "通用"}
                        </button>
                    ))}
                </div>
                <div className="studio-bar-right">
                    {handoff ? (
                        <button type="button" className="studio-btn primary" onClick={saveToBoard}>
                            存回板面
                        </button>
                    ) : (
                        <>
                            <button type="button" className="studio-btn" onClick={loadDraft}>
                                载入草稿
                            </button>
                            <button type="button" className="studio-btn" onClick={saveDraft}>
                                存草稿
                            </button>
                        </>
                    )}
                    <button type="button" className="studio-btn" onClick={copyJson}>
                        复制 JSON
                    </button>
                </div>
            </div>

            <div className="studio-body">
                {/* 左：内容 */}
                <div className="studio-col left">
                    <div className="studio-group">
                        <h4>文书种类 · {org.name}</h4>
                        <label className="studio-field">
                            <span>换一张</span>
                            <select
                                className="studio-select"
                                value={doc.kind}
                                onChange={(event) => switchKind(event.target.value as PaperKind)}
                            >
                                {doc.orgId === "general" ? (
                                    <>
                                        <optgroup label="正式（盖章）">
                                            {kindsHere
                                                .filter((kind) => !NO_SEAL_KINDS.includes(kind))
                                                .map((kind) => (
                                                    <option key={kind} value={kind}>
                                                        {PAPER_KIND_LABEL[kind]}
                                                    </option>
                                                ))}
                                        </optgroup>
                                        <optgroup label="便条（不盖章）">
                                            {kindsHere
                                                .filter((kind) => NO_SEAL_KINDS.includes(kind))
                                                .map((kind) => (
                                                    <option key={kind} value={kind}>
                                                        {PAPER_KIND_LABEL[kind]}
                                                    </option>
                                                ))}
                                        </optgroup>
                                    </>
                                ) : (
                                    kindsHere.map((kind) => (
                                        <option key={kind} value={kind}>
                                            {PAPER_KIND_LABEL[kind]}
                                        </option>
                                    ))
                                )}
                            </select>
                        </label>
                        {plannedHere.length ? (
                            <p className="studio-hint">还没做的：{plannedHere.join("、")}（要做哪种跟我说）</p>
                        ) : null}
                    </div>

                    <div className="studio-group">
                        <h4>抬头</h4>
                        <label className="studio-field">
                            <span>标题（中文）</span>
                            <input
                                className="studio-input"
                                value={doc.title}
                                onChange={(event) => patch({ title: event.target.value })}
                                onBlur={() => patch({ title: formatTitle(doc.title) })}
                            />
                        </label>
                        <label className="studio-field">
                            <span>标题辅助（韩文小字）</span>
                            <input
                                className="studio-input"
                                value={doc.titleSub ?? ""}
                                onChange={(event) => patch({ titleSub: event.target.value })}
                                placeholder="판결문"
                            />
                        </label>
                        <button
                            type="button"
                            className="studio-add"
                            onClick={() => {
                                void fillKoreanAi();
                            }}
                        >
                            补韩文小字（先查词典，剩下的走思维链翻译 API）
                        </button>
                        <p className="studio-hint">
                            只会动韩文小字这一层：标题小字、栏名小字、小标题小字，空着的才补。
                            标题、栏名、正文永远是中文，AI 改不到；文号 / 日期 / 页次本来就只有韩文和数字。
                        </p>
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
                            <div className="studio-line quad" key={`meta-${index}`}>
                                <input
                                    className="studio-input"
                                    value={line.k}
                                    onChange={(event) => setLineAt("meta", index, { k: event.target.value })}
                                    placeholder="栏名（中）"
                                />
                                <input
                                    className="studio-input"
                                    value={line.kSub ?? ""}
                                    onChange={(event) => setLineAt("meta", index, { kSub: event.target.value })}
                                    placeholder="小字（韩）"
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
                                {block.type === "hl" ? (
                                    <input
                                        className="studio-input"
                                        style={{ marginTop: 6 }}
                                        value={block.sub ?? ""}
                                        onChange={(event) => setBlockAt(index, { sub: event.target.value })}
                                        placeholder="韩文小标（주 문）"
                                    />
                                ) : null}
                            </div>
                        ))}
                        <button type="button" className="studio-add" onClick={addBlock}>
                            + 加一段正文
                        </button>
                    </div>

                    <div className="studio-group">
                        <h4>自定义行（{doc.extras.length}/{MAX_EXTRA_LINES}）</h4>
                        {doc.extras.map((line, index) => (
                            <div className="studio-line quad" key={`extra-${index}`}>
                                <input
                                    className="studio-input"
                                    value={line.k}
                                    maxLength={MAX_EXTRA_LINE_LEN}
                                    onChange={(event) => setLineAt("extras", index, { k: event.target.value })}
                                    placeholder="栏名（中）"
                                />
                                <input
                                    className="studio-input"
                                    value={line.kSub ?? ""}
                                    onChange={(event) => setLineAt("extras", index, { kSub: event.target.value })}
                                    placeholder="小字（韩）"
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
                        {doc.signs.map((sign, index) => (
                            <div className="studio-sign-line" key={`sign-${index}`}>
                                <div className="studio-line quad">
                                    <input
                                        className="studio-input"
                                        value={sign.k}
                                        onChange={(event) => setSignAt(index, { k: event.target.value })}
                                        placeholder="栏名（中）"
                                    />
                                    <input
                                        className="studio-input"
                                        value={sign.kSub ?? ""}
                                        onChange={(event) => setSignAt(index, { kSub: event.target.value })}
                                        placeholder="小字（韩）"
                                    />
                                    <input
                                        className="studio-input"
                                        value={sign.v}
                                        onChange={(event) => setSignAt(index, { v: event.target.value })}
                                        placeholder="署名"
                                    />
                                    <button
                                        type="button"
                                        className="studio-x"
                                        onClick={() => removeSignAt(index)}
                                        title="删除"
                                    >
                                        ×
                                    </button>
                                </div>
                                <div className="studio-sign-tools">
                                    <select
                                        className="studio-select studio-sign-font"
                                        value={sign.font ?? "other"}
                                        onChange={(event) =>
                                            setSignAt(index, { font: event.target.value as HandFontId })
                                        }
                                        title="谁的笔迹（只影响样子，署名的韩文才用得上的字）"
                                        disabled={sign.style === "ink" || sign.style === "print"}
                                    >
                                        {HAND_FONTS.map((item) => (
                                            <option key={item.id} value={item.id}>
                                                {item.label}
                                            </option>
                                        ))}
                                    </select>
                                    <button
                                        type="button"
                                        className="studio-mini wide"
                                        onClick={() => setSignAt(index, { style: sign.style === "ink" ? "hand" : "ink" })}
                                        title="手写体＝楷体签，印刷体＝普通字"
                                        disabled={sign.style === "print"}
                                    >
                                        {sign.style === "ink" ? "印刷体" : "手写体"}
                                    </button>
                                    {/* 指印：不用打字，直接盖那枚指纹图；需要指印的格子就切这个 */}
                                    <button
                                        type="button"
                                        className={`studio-mini wide${sign.style === "print" ? " on" : ""}`}
                                        onClick={() =>
                                            setSignAt(index, {
                                                style: sign.style === "print" ? "hand" : "print",
                                                v: sign.style === "print" ? "" : "（指印）",
                                            })
                                        }
                                        title="指印：这一格不用打字，直接盖指纹"
                                    >
                                        {sign.style === "print" ? "指印 ✓" : "指印"}
                                    </button>
                                </div>
                            </div>
                        ))}
                        <button type="button" className="studio-add" onClick={addSign}>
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
                                onBlur={() => patch({ date: formatDate(doc.date) })}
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

                    <div className="studio-group">
                        <h4>印章（跟机构走，不用调）</h4>
                        <p className="studio-hint">
                            五个写死的章，一抬头一章：法院＝圆章双圈（서울중앙지방법원）、检察＝椭圆双圈（서울중앙지방검찰청）、
                            警署＝方章（경찰서인）、医院＝圆章单圈（서울성모병원）、通用＝圆章单圈无弧字（只一个「印」）。
                            纸一出来自动盖，不用选形状、颜色、字。
                        </p>
                        <div className="studio-sign-tools">
                            {NO_SEAL_KINDS.includes(doc.kind) ? (
                                <span className="studio-hint" style={{ margin: 0 }}>
                                    这张纸不盖章（便条 / 封皮 / 收据类）。
                                </span>
                            ) : (
                                <>
                                    <PaperSeal seal={seal} size={52} />
                                    <span className="studio-hint" style={{ flex: 1, margin: 0 }}>
                                        这张纸用：{org.name}
                                    </span>
                                </>
                            )}
                        </div>
                    </div>
                </div>

                {/* 中：实时预览（上面电脑端那张纸，下面手机端板面上这张纸的样子） */}
                <div className="studio-col mid">
                    <PaperSheet doc={doc} />
                    <div className="studio-phone-preview">
                        <h4>手机端 · 这张纸在板面上的样子</h4>
                        <div className="studio-phone-cards">
                            <div className="studio-phone-item">
                                <PhoneCard doc={doc} w={phoneCardW} h={phoneCardH} fontScale={cellPaper.fontScale} />
                                <span>
                                    板面上 1:1（约 {Math.round(phoneCardW)}×{Math.round(phoneCardH)}）
                                </span>
                            </div>
                            <div className="studio-phone-item">
                                <PhoneCard doc={doc} w={phoneCardW * 2.5} h={phoneCardH * 2.5} fontScale={cellPaper.fontScale} />
                                <span>放大 2.5 倍看字</span>
                            </div>
                        </div>
                        <p className="studio-hint">
                            电脑端这张纸 {baseCard.w}×{baseCard.h} → 手机端乘「纸宽 {Math.round(cellPaper.paperW * 100)}% / 纸高{" "}
                            {Math.round(cellPaper.paperH * 100)}%」，按手机横屏 960 宽、板子占屏宽{" "}
                            {Math.round(pl.boardWidthRatio * 100)}% 折出来的大小（板子占屏宽在「板面」那边调）。
                            <br />
                            纸里的字比电脑端大 {Math.round(cellPaper.fontScale * 100)}%（同一份文字，只改尺寸）。
                        </p>
                    </div>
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
                        <h4>版式（差别大，按内容挑）</h4>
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
                        <p className="studio-hint">
                            公文居中＝正式文书；打字机＝笔录、供词；表格＝登记表、报告；
                            便笺＝手写便条、留言；传真＝发来的外部文件。
                        </p>
                    </div>
                    <div className="studio-group">
                        <h4>手机端尺寸 · {PAPER_KIND_LABEL[doc.kind]}</h4>
                        <p className="studio-hint" style={{ marginBottom: 8 }}>
                            按纸种各存一套（判决书 / 笔录 / 照片 / 监控截图…各算各的），这里只改「{PAPER_KIND_LABEL[doc.kind]}」这一种；
                            换左边的文书种类就换一套。电脑端的纸不变，拖完立刻存；中列下面有手机端预览。
                            {PHONE_PAPER_PRESETS[doc.kind]
                                ? "（这一种属于检察厅 / 警察署文字材料，预设 82% / 76% / 155%）"
                                : ""}
                        </p>
                        <label className="studio-phone-row">
                            <span>
                                纸宽<b>{Math.round(cellPaper.paperW * 100)}%</b>
                            </span>
                            <input
                                type="range"
                                min={0.4}
                                max={1.4}
                                step={0.01}
                                value={cellPaper.paperW}
                                onChange={(e) => patchPhonePaper(doc.kind, { paperW: Number(e.target.value) })}
                            />
                        </label>
                        <label className="studio-phone-row">
                            <span>
                                纸高<b>{Math.round(cellPaper.paperH * 100)}%</b>
                            </span>
                            <input
                                type="range"
                                min={0.4}
                                max={1.4}
                                step={0.01}
                                value={cellPaper.paperH}
                                onChange={(e) => patchPhonePaper(doc.kind, { paperH: Number(e.target.value) })}
                            />
                        </label>
                        <label className="studio-phone-row">
                            <span>
                                字大小<b>{Math.round(cellPaper.fontScale * 100)}%</b>
                            </span>
                            <input
                                type="range"
                                min={1}
                                max={3}
                                step={0.05}
                                value={cellPaper.fontScale}
                                onChange={(e) => patchPhonePaper(doc.kind, { fontScale: Number(e.target.value) })}
                            />
                        </label>
                        <button type="button" className="studio-add" onClick={() => resetPhonePaper(doc.kind)}>
                            这一种还原预设
                        </button>
                        <p className="studio-hint">
                            板子占屏宽（整块板多大）在「板面」那边调。
                            <br />
                            纸缩得越小、字放得越大，手机上那张缩略纸就越好认（文字内容两边同一份）。
                        </p>
                    </div>
                    <div className="studio-group">
                        <h4>说明</h4>
                        <p className="studio-hint">
                            预览就是实机那张纸，同一套组件，不会走样。
                            <br />
                            空字段会渲染成灰线，不崩版。
                            <br />
                            表格块：一行一条，单元格用 | 分隔，第一行当表头。
                            <br />
                            写死的格式自己会对齐：标题自动断字（判决书→判　决　书）、日期统一成 2027. 04. 02.、
                            页次收成 p.1 / 5、文号全角转半角、栏名多余空格压掉。你或 AI 都不用打空格。
                            <br />
                            印章默认跟机构走；不填字就是机构章，填了才算这张纸的特例。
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

/**
 * 手机端板面上那张缩略纸：跟证据板卡片同一套算法——
 * 462 宽的设计稿按「462 ÷ 字号系数」排版，再缩到卡片宽（字因此相对放大），超出卡片的部分裁掉。
 */
function PhoneCard(props: { doc: PaperDoc; w: number; h: number; fontScale: number }) {
    const base = 462 / props.fontScale;
    return (
        <div className="studio-phone-card" style={{ width: props.w, height: props.h }}>
            <div style={{ width: base, transform: `scale(${props.w / base})`, transformOrigin: "top left" }}>
                <PaperSheet doc={props.doc} />
            </div>
        </div>
    );
}
