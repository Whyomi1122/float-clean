import { PaperSeal } from "@/components/paper-studio/paper-seal";
import { PAPER_ORGS, resolvePaperSeal } from "@/lib/paper-studio/presets";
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

function Block(props: { block: PaperBlock }) {
    const { type, text } = props.block;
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
        return (
            <h3 className="ps-hl">
                <span className="ps-hl-main">{formatHeading(text)}</span>
                {props.block.sub ? <span className="ps-hl-sub">{props.block.sub}</span> : null}
            </h3>
        );
    }
    if (type === "q") {
        return <p className="ps-q">{text}</p>;
    }
    if (!text.trim()) return <p className="ps-p ps-p-blank" aria-hidden="true" />;
    return <p className="ps-p">{text}</p>;
}

export function PaperSheet(props: { doc: PaperDoc }) {
    const doc = props.doc;
    const org = PAPER_ORGS[doc.orgId];

    // 监控截图：实物，不是公文
    if (doc.kind === "police_cctv") {
        return (
            <article className="ps-sheet ps-cctv">
                <span className="ps-cctv-cam">{doc.no || "CAM —"}</span>
                <span className="ps-cctv-tc">{doc.meta[0]?.v || doc.date}</span>
                <i className="ps-cctv-fig" />
                <span className="ps-cctv-bar">{doc.title}</span>
            </article>
        );
    }

    // 录像封面：实物，黑底片名条
    if (doc.kind === "general_cover") {
        return (
            <article className="ps-sheet ps-video">
                <div className="ps-video-head">
                    <span className="ps-video-org">{org.name || "CCTV"}</span>
                    <span className="ps-video-no">{doc.no}</span>
                </div>
                <div className="ps-video-band">
                    <h1>{doc.title}</h1>
                    {doc.titleSub ? <p>{doc.titleSub}</p> : null}
                </div>
                <div className="ps-video-meta">
                    {doc.meta.slice(0, 4).map((line, i) => (
                        <div key={`vm-${i}`}>
                            <span>{line.k}</span>
                            <b>{line.v}</b>
                        </div>
                    ))}
                </div>
                <span className="ps-video-foot">{doc.date}</span>
            </article>
        );
    }
    const isPhoto = doc.kind === "photo";
    const showHead = org.name.trim().length > 0 || doc.no.trim().length > 0;
    const showSeal = !NO_SEAL_KINDS.includes(doc.kind);

    return (
        <article className={`ps-sheet ps-tone-${doc.tone} ps-layout-${doc.layout} ps-kind-${doc.kind}`}>
            <div className="ps-frame">
                {showHead ? (
                <header className="ps-head">
                    <div className="ps-org">
                        <span className="ps-org-name">{org.name}</span>
                        <span className="ps-org-ko">{org.ko}</span>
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
                    {doc.blocks.map((block, index) => (
                        <Block block={block} key={`${block.type}-${index}`} />
                    ))}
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
