import { PaperSeal } from "@/components/paper-studio/paper-seal";
import { isFingerprintSign, PAPER_FINGERPRINT_SRC, PAPER_ORGS, resolvePaperSeal } from "@/lib/paper-studio/presets";
import { handFontClass } from "@/lib/paper-studio/hand-fonts";
import { formatCaseNo, formatDate, formatLabel, formatPage, formatSign, formatTitle } from "@/lib/paper-studio/format";
import { formatHeading, NO_SEAL_KINDS } from "@/lib/paper-studio/types";
import type { PaperBlock, PaperDoc, PaperLine, PaperSign, PaperSpan } from "@/lib/paper-studio/types";

/**
 * 纸张渲染器 —— 唯一真源。
 * 制版台预览与实机阅读（投递 / 材料盒 / 证据板）必须都用这一个组件。
 * 空字段不崩版：留虚线 / 留白。
 * 文字口径：中文主导、韩文辅助小字。
 */

function Value(props: { text: string }) {
    const text = props.text.trim();
    if (!text) return <span className="ps-blank" aria-hidden="true" />;
    return <span className="ps-v">{text}</span>;
}

function MetaGrid(props: { lines: PaperLine[]; className?: string }) {
    const lines = props.lines.filter((line) => line.k.trim() || line.v.trim());
    if (!lines.length) return null;
    return (
        <dl className={`ps-meta${props.className ? ` ${props.className}` : ""}`}>
            {lines.map((line, index) => (
                <div className="ps-meta-row" key={`${line.k}-${index}`}>
                    <dt>
                        <span className="ps-k">{formatLabel(line.k) || "—"}</span>
                        {line.kSub ? <span className="ps-k-sub">{line.kSub}</span> : null}
                    </dt>
                    <dd>
                        <Value text={line.v} />
                    </dd>
                </div>
            ))}
        </dl>
    );
}

/** 来源 → 荧光笔色（共识合并件用）：同一个人永远同一个颜色 */
const MARK_CLASS: Record<string, string> = {
    我: "ps-mark-mine",
    岳霖玉: "ps-mark-mine",
    金成帝: "ps-mark-kim",
    皮韩宇: "ps-mark-pi",
};

/**
 * 把一段字按字符级来源切片：重叠时后面的盖前面的，相邻同色合并。
 * 没有 spans 时整段就是 baseMark（保持原来整段一个色的行为）。
 */
function sliceBySpans(text: string, baseMark: string, spans?: PaperSpan[]): Array<{ s: number; e: number; mark: string }> {
    const per: string[] = new Array(text.length).fill(baseMark);
    for (const sp of spans ?? []) {
        const cls = sp.source ? MARK_CLASS[sp.source] ?? "ps-mark-neutral" : "";
        for (let i = Math.max(0, sp.start); i < Math.min(text.length, sp.end); i += 1) per[i] = cls;
    }
    const out: Array<{ s: number; e: number; mark: string }> = [];
    let i = 0;
    while (i < text.length) {
        const m = per[i];
        let j = i + 1;
        while (j < text.length && per[j] === m) j += 1;
        out.push({ s: i, e: j, mark: m });
        i = j;
    }
    return out;
}

function Block(props: {
    block: PaperBlock;
    /** 给了就可点（合并件里点段落改来源） */
    onClick?: () => void;
    selected?: boolean;
    /** 段落在正文里的下标，供选区定位用 */
    blockIndex?: number;
    /** 点了纸上便条的上标 */
    onNoteClick?: (noteId: string) => void;
}) {
    const { type, text } = props.block;
    /**
     * 合并件不自动铺荧光笔：初始正文不着色。按用户口径，角色涂荧光笔是剧情 AI 推送剧情时才有的事，
     * 并在共识区那一刻不该系统自己把整段涂上颜色；这里只认字符级 spans（用户手动划的线）。
     */
    const baseMark = "";
    const hasSpans = !!(props.block.spans && props.block.spans.length);
    const notes = props.block.notes ?? [];

    /** 正文用荧光笔划出处，不用小签——小签容易被挂错位置；有 spans 就按字符切 */
    const body = (() => {
        if (!hasSpans && !notes.length) {
            return baseMark ? <span className={`ps-mark ${baseMark}`}>{text}</span> : <>{text}</>;
        }
        const runs = sliceBySpans(text, baseMark, props.block.spans);
        const nodes: React.ReactNode[] = [];
        /** 便条锚点：零宽、不渲染任何字，只给右边注释栏量位置画虚线用（正文只留荧光笔） */
        const anchorsAt = (at: number) => {
            notes.forEach((n) => {
                if (n.end !== at) return;
                nodes.push(<span key={`a-${n.id}`} className="ps-note-anchor" data-note-anchor={n.id} />);
            });
        };
        /**
         * 切点＝荧光笔边界 ∪ 便条结尾。便条不一定落在高亮边界上（可能划在整句中间），
         * 只在 runs 边界插锚点会漏掉这些便条，右边注释栏就找不到落点、虚线不画。
         */
        const cuts = new Set<number>([0, text.length]);
        for (const r of runs) cuts.add(r.e);
        for (const n of notes) if (n.end >= 0 && n.end <= text.length) cuts.add(n.end);
        const points = [...cuts].sort((a, b) => a - b);
        const markAt = (pos: number) => runs.find((r) => pos >= r.s && pos < r.e)?.mark ?? baseMark;
        anchorsAt(0);
        for (let k = 0; k < points.length - 1; k += 1) {
            const s = points[k];
            const e = points[k + 1];
            if (e > s) {
                const mark = markAt(s);
                nodes.push(
                    <span key={`r-${s}`} className={mark ? `ps-mark ${mark}` : undefined}>
                        {text.slice(s, e)}
                    </span>,
                );
            }
            anchorsAt(e);
        }
        return <>{nodes}</>;
    })();

    /** 可点段落：加指针 + 选中框 */
    const cls = (base: string) => `${base}${props.onClick ? " ps-clickable" : ""}${props.selected ? " sel" : ""}`;
    const clickProps = props.onClick ? { onClick: props.onClick, role: "button" as const, tabIndex: 0 } : {};
    const dataIdx = props.blockIndex !== undefined ? { "data-block-index": props.blockIndex } : {};
    if (type === "gap") {
        return (
            <p className="ps-gap">
                <span className="ps-gap-line" aria-hidden="true" />
                <span className="ps-gap-text">{text || "未提供"}</span>
                <span className="ps-gap-line" aria-hidden="true" />
            </p>
        );
    }
    if (type === "time") {
        return <p className="ps-time">{text}</p>;
    }
    if (type === "table") {
        const rows = text
            .split("\n")
            .map((line) => line.split("|").map((cell) => cell.trim()))
            .filter((cells) => cells.some((cell) => cell));
        if (!rows.length) return <p className="ps-p ps-p-blank" aria-hidden="true" />;
        const [head, ...body] = rows;
        return (
            <table className="ps-table">
                <thead>
                    <tr>
                        {head.map((cell, i) => (
                            <th key={`h-${i}`}>{cell}</th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {body.map((cells, r) => (
                        <tr key={`r-${r}`}>
                            {cells.map((cell, c) => (
                                <td key={`c-${c}`}>{cell}</td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        );
    }
    if (type === "hl") {
        // 小标题保持小签：标题本来就不属于谁，标签只说明“下面这段归谁”
        return (
            <h3 className={cls("ps-hl")} {...clickProps} {...dataIdx}>
                <span className="ps-hl-main">{formatHeading(text)}</span>
                {props.block.sub ? <span className="ps-hl-sub">{props.block.sub}</span> : null}
                {props.block.source ? <span className="ps-src">【{props.block.source}】</span> : null}
                {/* 小标题也能挂注释：需要锚点，否则右栏虚线找不到落点（整条不画） */}
                {notes.map((n) => (
                    <span key={`a-${n.id}`} className="ps-note-anchor" data-note-anchor={n.id} />
                ))}
            </h3>
        );
    }
    if (type === "q") {
        return (
            <p className={cls("ps-q")} {...clickProps} {...dataIdx}>
                {body}
            </p>
        );
    }
    if (!text.trim()) return <p className="ps-p ps-p-blank" aria-hidden="true" />;
    return (
        <p className={cls("ps-p")} {...clickProps} {...dataIdx}>
            {body}
        </p>
    );
}

export function PaperSheet(props: {
    doc: PaperDoc;
    /** 给了就能点段落改来源（合并件用） */
    onBlockClick?: (index: number) => void;
    /** 当前选中的段落下标 */
    selectedBlock?: number | null;
    /** 点了纸上便条的上标（上标数字自己不知道在哪段，由外面按 id 查） */
    onNoteClick?: (noteId: string) => void;
}) {
    const doc = props.doc;
    const org = PAPER_ORGS[doc.orgId];
    /** 抬头按纸覆盖：纸自己说属于哪个机关，不再一律照抄预设机构 */
    const orgName = doc.orgName ?? org.name;
    const orgKo = doc.orgKo ?? org.ko;
    
    const showHead = orgName.trim().length > 0 || doc.no.trim().length > 0;
    const showSeal = !NO_SEAL_KINDS.includes(doc.kind);

    /** 监控截图：纸就是画面本身（机位、时间码烧在画面里），不出抬头 / 正文 / 落款 */
    if (doc.kind === "cctv_frame") {
        const tc = doc.blocks.find((block) => block.type === "time")?.text ?? "";
        return (
            <article className={`ps-sheet ps-tone-${doc.tone} ps-layout-${doc.layout} ps-kind-${doc.kind}`}>
                <div className="ps-frame">
                    <div className="ps-shot">
                        <span className="ps-shot-cam">{doc.no || "CAM —"}</span>
                        <i className="ps-shot-fig" />
                        {doc.title ? <span className="ps-shot-cap">{doc.title}</span> : null}
                        <span className="ps-shot-tc">{tc || "--:--:--"}</span>
                    </div>
                </div>
            </article>
        );
    }

    /**
     * 现场照片（2026-12-23 改版）：整张就是一张照片 —— 白边相纸里一张画面，
     * 要写的字直接写在画面上（手写体）。抬头 / 拍摄信息表格 / 正文排版一律不出来，
     * 底边只留一行小字：左边标本名，右边机关 · 拍摄人 · 时间码。
     * scene="clipboard" 画写字板；画不出来的退回灰色斜杠底，手写直接盖上去。
     */
    if (doc.kind === "photo") {
        const photographer = doc.meta.find((line) => line.k === "拍摄人")?.v.trim() ?? "";
        const capRight = [orgName, photographer ? `拍摄人 ${photographer}` : "", doc.no].filter(Boolean).join(" · ");
        const handBlocks = doc.blocks.length ? (
            <div className={`ps-photo-hand ${handFontClass("other")}`}>
                {doc.blocks.map((block, index) => (
                    <Block
                        block={block}
                        key={`${block.type}-${index}`}
                        blockIndex={index}
                        onClick={props.onBlockClick && block.type !== "gap" ? () => props.onBlockClick!(index) : undefined}
                        selected={props.selectedBlock === index}
                        onNoteClick={props.onNoteClick}
                    />
                ))}
            </div>
        ) : null;
        return (
            <article className={`ps-sheet ps-tone-${doc.tone} ps-layout-${doc.layout} ps-kind-photo`}>
                <div className="ps-frame">
                    <div className="ps-photo-body">
                        <div
                            className={`ps-photo-scene ${
                                doc.scene === "clipboard" ? "ps-scene-clipboard" : "ps-scene-plain"
                            }`}
                        >
                            <span className="ps-photo-tc">{doc.no || "--:--"}</span>
                            <span className="ps-photo-date">{formatDate(doc.date)}</span>
                            {doc.scene === "clipboard" ? <div className="ps-photo-board">{handBlocks}</div> : handBlocks}
                        </div>
                        <div className="ps-photo-cap">
                            <span>{formatTitle(doc.title)}</span>
                            <span>{capRight}</span>
                        </div>
                    </div>
                </div>
            </article>
        );
    }

    return (
        <article className={`ps-sheet ps-tone-${doc.tone} ps-layout-${doc.layout} ps-kind-${doc.kind}`}>
            <div className="ps-frame">
                {showHead ? (
                <header className="ps-head">
                    <div className="ps-org">
                        <span className="ps-org-name">{orgName}</span>
                        <span className="ps-org-ko">{orgKo}</span>
                    </div>
                    <div className="ps-doc-no">
                        {doc.no ? (
                            <span>{formatCaseNo(doc.no)}</span>
                        ) : (
                            <span className="ps-blank" aria-hidden="true" />
                        )}
                        {doc.pageLabel ? <span className="ps-page">{formatPage(doc.pageLabel)}</span> : null}
                    </div>
                </header>
                ) : null}

                <h1 className="ps-title">{formatTitle(doc.title)}</h1>
                {doc.titleSub ? <p className="ps-title-sub">{doc.titleSub}</p> : null}

                {doc.kind === "general_id" ? (
                    <div className="ps-id-photo" aria-hidden="true">
                        <svg viewBox="0 0 40 48">
                            <circle cx="20" cy="15" r="8" />
                            <path d="M3 48c0-9.4 7.6-15 17-15s17 5.6 17 15z" />
                        </svg>
                        <span>照片</span>
                    </div>
                ) : null}

                <MetaGrid lines={doc.meta} />

                <div className="ps-blocks">
                    {doc.blocks.map((block, index) => (
                        <Block
                            block={block}
                            key={`${block.type}-${index}`}
                            blockIndex={index}
                            onClick={props.onBlockClick && block.type !== "gap" ? () => props.onBlockClick!(index) : undefined}
                            selected={props.selectedBlock === index}
                            onNoteClick={props.onNoteClick}
                        />
                    ))}
                </div>

                {doc.extras.length ? <MetaGrid lines={doc.extras} className="ps-meta-extra" /> : null}

                {doc.signs.length ? (
                    <div className="ps-signs">
                        {doc.signs.map((sign, index) => {
                            /** 指印：不排字，直接盖那枚指纹图；纸数据里 v 写「（指印）」或 style 标 print 都会自动识别 */
                            const isPrint = isFingerprintSign(sign);
                            return (
                            <div className="ps-sign" key={`${sign.k}-${index}`}>
                                <span className="ps-sign-value">
                                    {isPrint ? (
                                        <img className="ps-sign-print" src={PAPER_FINGERPRINT_SRC} alt="" />
                                    ) : sign.v ? (
                                        <span
                                            className={
                                                sign.style === "ink"
                                                    ? "ps-sign-ink"
                                                    : `ps-sign-hand ${handFontClass(sign.font)}`
                                            }
                                        >
                                            {formatSign(sign.v)}
                                        </span>
                                    ) : (
                                        <span className="ps-blank" aria-hidden="true" />
                                    )}
                                </span>
                                <span className="ps-sign-label">
                                    <span className="ps-k">{formatLabel(sign.k)}</span>
                                    {sign.kSub ? <span className="ps-k-sub">{sign.kSub}</span> : null}
                                </span>
                            </div>
                            );
                        })}
                    </div>
                ) : null}

                <div className="ps-foot">
                    <span className="ps-foot-date">{formatDate(doc.date)}</span>
                    {showSeal ? <PaperSeal seal={resolvePaperSeal(doc.orgId, doc.seal)} /> : null}
                </div>
                {doc.footer ? <p className="ps-note">{doc.footer}</p> : null}
            </div>
        </article>
    );
}
