import { PaperSeal } from "@/components/paper-studio/paper-seal";
import { PAPER_ORGS, resolvePaperSeal } from "@/lib/paper-studio/presets";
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
    /** 本段之前已经有几条便条：上标数字要跨段连续，不能每段从 1 数 */
    noteOffset?: number;
}) {
    const { type, text } = props.block;
    const baseMark = props.block.source ? MARK_CLASS[props.block.source] ?? "ps-mark-neutral" : "";
    const hasSpans = !!(props.block.spans && props.block.spans.length);
    const notes = props.block.notes ?? [];

    /** 正文用荧光笔划出处，不用小签——小签容易被挂错位置；有 spans 就按字符切 */
    const body = (() => {
        if (!hasSpans && !notes.length) {
            return baseMark ? <span className={`ps-mark ${baseMark}`}>{text}</span> : <>{text}</>;
        }
        const runs = sliceBySpans(text, baseMark, props.block.spans);
        const nodes: React.ReactNode[] = [];
        /** 便条上标：挂在这几个字的末尾，像真实批注 */
        const supsAt = (at: number) => {
            notes.forEach((n, idx) => {
                if (n.end !== at) return;
                nodes.push(
                    <sup
                        key={`n-${n.id}`}
                        className="ps-note-sup"
                        data-n={(props.noteOffset ?? 0) + idx + 1}
                        data-note-id={n.id}
                        title={n.text}
                        onClick={(e) => {
                            e.stopPropagation();
                            props.onNoteClick?.(n.id);
                        }}
                    />,
                );
            });
        };
        supsAt(0);
        for (const r of runs) {
            const bodyText = text.slice(r.s, r.e);
            nodes.push(
                <span key={`r-${r.s}`} className={r.mark ? `ps-mark ${r.mark}` : undefined}>
                    {bodyText}
                </span>,
            );
            supsAt(r.e);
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
    const isPhoto = doc.kind === "photo";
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

                {isPhoto ? (
                    <div className="ps-photo">
                        <div className="ps-photo-frame">
                            <span className="ps-photo-stamp">{doc.no || "CAM —"}</span>
                        </div>
                        <p className="ps-photo-caption">{doc.title}</p>
                    </div>
                ) : (
                    <>
                        <h1 className="ps-title">{formatTitle(doc.title)}</h1>
                        {doc.titleSub ? <p className="ps-title-sub">{doc.titleSub}</p> : null}
                    </>
                )}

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
                    {(() => {
                        /** 上标数字跨段连续：第 2 段的第 1 条接着第 1 段数下去，和右边注释栏对得上 */
                        let seen = 0;
                        return doc.blocks.map((block, index) => {
                            const offset = seen;
                            seen += (block.notes ?? []).length;
                            return (
                                <Block
                                    block={block}
                                    key={`${block.type}-${index}`}
                                    blockIndex={index}
                                    noteOffset={offset}
                                    onClick={props.onBlockClick && block.type !== "gap" ? () => props.onBlockClick!(index) : undefined}
                                    selected={props.selectedBlock === index}
                                    onNoteClick={props.onNoteClick}
                                />
                            );
                        });
                    })()}
                </div>

                {doc.extras.length ? <MetaGrid lines={doc.extras} className="ps-meta-extra" /> : null}

                {doc.signs.length ? (
                    <div className="ps-signs">
                        {doc.signs.map((sign, index) => (
                            <div className="ps-sign" key={`${sign.k}-${index}`}>
                                <span className="ps-sign-value">
                                    {sign.v ? (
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
                        ))}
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
