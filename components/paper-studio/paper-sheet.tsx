import { PaperSeal } from "@/components/paper-studio/paper-seal";
import { isFingerprintSign, PAPER_FINGERPRINT_SRC, PAPER_ORGS, resolvePaperSeal } from "@/lib/paper-studio/presets";
import { handFontClass } from "@/lib/paper-studio/hand-fonts";
import { formatCaseNo, formatDate, formatLabel, formatPage, formatSign, formatTitle } from "@/lib/paper-studio/format";
import { formatHeading, NO_SEAL_KINDS } from "@/lib/paper-studio/types";
import type { PaperBlock, PaperDoc, PaperLine, PaperSign } from "@/lib/paper-studio/types";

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

/**
 * 人 → 颜色名：同一个人永远同一个颜色（沿用原来那套「轻盐系」取色）。
 * 我（岳霖玉）= 碧琉璃 / 金成帝 = 染桃 / 皮韩宇 = 青云雨 / 其他人 = 浮烟
 */
const PERSON_OF: Record<string, "mine" | "kim" | "pi"> = {
    我: "mine",
    岳霖玉: "mine",
    金成帝: "kim",
    皮韩宇: "pi",
};

/** 来源 / 作者的名字 → 颜色名；空名 = 不上色，没见过的名字 = neutral */
function personOf(name?: string): "mine" | "kim" | "pi" | "neutral" | "" {
    if (!name) return "";
    return PERSON_OF[name] ?? "neutral";
}

/** 一段荧光笔范围（写注释选中那几个字 → 底色高亮）：只对纸上这一段的字下标算 */
type MarkRange = { start: number; end: number; cls: string };

/**
 * 2026-12-27 用户定：注释和荧光笔绑定 —— 写了注释的那几个字就是荧光笔涂过的那几个字，
 * 所以底色高亮不再单独存，直接从便条（notes）算出来；删了注释，高亮跟着消失。
 * 跨段便条：起段从 start 到段尾、中间整段、末段从段头到 endOffset，逐段各算一段。
 */
function noteHighlights(doc: PaperDoc): MarkRange[][] {
    const out: MarkRange[][] = doc.blocks.map(() => []);
    doc.blocks.forEach((b, bi) => {
        for (const n of b.notes ?? []) {
            const cls = `ps-mark-${personOf(n.author) || "mine"}`;
            const spansBlocks = n.endBlock !== undefined && n.endBlock > bi && n.endBlock < doc.blocks.length;
            if (spansBlocks) {
                out[bi].push({ start: n.start, end: b.text.length, cls });
                for (let i = bi + 1; i < (n.endBlock as number); i += 1) {
                    out[i].push({ start: 0, end: doc.blocks[i].text.length, cls });
                }
                out[n.endBlock as number].push({ start: 0, end: n.endOffset ?? 0, cls });
            } else {
                out[bi].push({ start: n.start, end: n.end, cls });
            }
        }
    });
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
    /** 这一段上被注释涂到的字（荧光笔底色，由 PaperSheet 从便条算出来传进来） */
    highlights?: MarkRange[];
}) {
    const { type, text } = props.block;
    /**
     * 2026-12-27 用户定（两层标记）：
     *  - 下划线（自己标记 / 归属变更）：字符级 spans，只画线、不上底色，一人一色；
     *  - 荧光笔：只用来高亮「写了注释的那几个字」，从便条（notes）算，不单独存。
     * 合并件仍旧不自动铺底色（初始正文无色），只有用户自己划的下划线和注释的荧光笔。
     */
    const notes = props.block.notes ?? [];
    const spans = props.block.spans ?? [];
    const ranges = props.highlights ?? [];

    /** 正文按下划线层 ∪ 荧光笔层的边界切段，两层可以叠在同一截字上 */
    const body = (() => {
        if (!spans.length && !ranges.length && !notes.length) return <>{text}</>;
        const len = text.length;
        /** 每个字上的下划线色（后划的盖前面的，和原来「后面的盖前面的」规则一致） */
        const ul: string[] = new Array(len).fill("");
        for (const sp of spans) {
            const p = personOf(sp.source);
            const cls = p ? `ps-ul ps-ul-${p}` : "";
            for (let i = Math.max(0, sp.start); i < Math.min(len, sp.end); i += 1) ul[i] = cls;
        }
        /** 每个字上的荧光笔底色 */
        const hl: string[] = new Array(len).fill("");
        for (const r of ranges) {
            for (let i = Math.max(0, r.start); i < Math.min(len, r.end); i += 1) hl[i] = r.cls;
        }
        const nodes: React.ReactNode[] = [];
        /** 便条锚点：零宽、不渲染任何字，只给右边注释栏量位置画虚线用 */
        const anchorsAt = (at: number) => {
            notes.forEach((n) => {
                if (n.end !== at) return;
                nodes.push(<span key={`a-${n.id}`} className="ps-note-anchor" data-note-anchor={n.id} />);
            });
        };
        /** 切点＝下划线边界 ∪ 荧光笔边界 ∪ 便条结尾（便条不一定落在高亮边界上，锚点别漏） */
        const cuts = new Set<number>([0, len]);
        for (let i = 1; i < len; i += 1) if (ul[i] !== ul[i - 1] || hl[i] !== hl[i - 1]) cuts.add(i);
        for (const n of notes) if (n.end >= 0 && n.end <= len) cuts.add(n.end);
        const points = [...cuts].sort((a, b) => a - b);
        anchorsAt(0);
        for (let k = 0; k < points.length - 1; k += 1) {
            const s = points[k];
            const e = points[k + 1];
            if (e > s) {
                const cn = [hl[s] ? `ps-mark ${hl[s]}` : "", ul[s]].filter(Boolean).join(" ");
                nodes.push(
                    <span key={`r-${s}`} className={cn || undefined}>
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

/** 正在写注释的选区（跨段时带末段下标与终点）：选中的字先按荧光笔涂上，存下后由便条接管 */
export type PaperPick = { index: number; start: number; end: number; toIndex?: number; toEnd?: number };

/** 把「正在写的这条注释」的选区也涂成荧光笔（一人一色，跟便条同一套）：只是临时预览，不存 */
function addPickMarks(out: MarkRange[][], doc: PaperDoc, pick: PaperPick) {
    const cls = "ps-mark-mine";
    const to = pick.toIndex ?? pick.index;
    for (let i = pick.index; i <= to; i += 1) {
        const b = doc.blocks[i];
        if (!b || (b.type !== "p" && b.type !== "q")) continue;
        const from = i === pick.index ? pick.start : 0;
        const rawTo = i === to ? (pick.toIndex !== undefined ? pick.toEnd ?? 0 : pick.end) : b.text.length;
        const s = Math.max(0, Math.min(from, b.text.length));
        const e = Math.max(0, Math.min(rawTo, b.text.length));
        if (e > s) out[i].push({ start: s, end: e, cls });
    }
}

export function PaperSheet(props: {
    doc: PaperDoc;
    /** 给了就能点段落改来源（合并件用） */
    onBlockClick?: (index: number) => void;
    /** 当前选中的段落下标 */
    selectedBlock?: number | null;
    /** 点了纸上便条的上标（上标数字自己不知道在哪段，由外面按 id 查） */
    onNoteClick?: (noteId: string) => void;
    /** 正在写注释的选区：先涂成荧光笔，让「要注释的是哪几个字」看得见 */
    pendingPick?: PaperPick;
}) {
    const doc = props.doc;
    /** 每段上「注释选中的字」→ 荧光笔底色（从便条算，跨段也拆到各段） */
    const hlByBlock = noteHighlights(doc);
    if (props.pendingPick) addPickMarks(hlByBlock, doc, props.pendingPick);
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
                        highlights={hlByBlock[index]}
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
                            highlights={hlByBlock[index]}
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
