"use client";

import { Check, ChevronLeft, Trash2 } from "lucide-react";

import { DiaryMediaPreview } from "./diary-media-preview";
import { formatDiaryNoteDate } from "@/lib/diary-entry-utils";
import type { DiaryEntry, DiaryEntryBlock } from "@/lib/diary-entry-types";

type DiaryNoteViewProps = {
  entry: DiaryEntry;
  onClose: () => void;
  onDelete?: (entry: DiaryEntry) => void;
};

/** 只读手记详情（TA 写的）：iOS 备忘录拟物，顶部挂「TA 写的 · 只能看」胶囊。 */
export function DiaryNoteView({ entry, onClose, onDelete }: DiaryNoteViewProps) {
  const isUserEntry = entry.author === "user";
  return (
    <div className="dn-paper-overlay" role="dialog" aria-modal="true">
      <article className="dn-paper dn-view-paper">
        <header className="dn-topbar">
          <button type="button" className="dn-back" onClick={onClose} aria-label="返回">
            <ChevronLeft size={22} />
            <span>手记</span>
          </button>
          <div className="dn-topbar-actions">
            {!isUserEntry && onDelete ? (
              <button
                type="button"
                className="dn-icon-btn"
                onClick={() => onDelete(entry)}
                aria-label="删除这篇手记"
                title="删除"
              >
                <Trash2 size={18} />
              </button>
            ) : null}
          </div>
        </header>

        <div className="dn-view-scroll">
          <div className="dn-date-line">{formatDiaryNoteDate(entry.createdAt)}</div>
          {!isUserEntry ? (
            <div className="dn-readonly-capsule">TA 写的 · 只能看</div>
          ) : null}
          <h2 className="dn-view-title">{entry.title}</h2>

          <div className="dn-blocks">
            {entry.blocks.map((block, index) => (
              <DiaryNoteBlock key={`${block.type}-${index}`} block={block} />
            ))}
          </div>

          <footer className="dn-signature">
            <span>{entry.characterName}</span>
            <time>{formatDiaryNoteDate(entry.createdAt)}</time>
          </footer>
        </div>
      </article>
    </div>
  );
}

function DiaryNoteBlock({ block }: { block: DiaryEntryBlock }) {
  if (block.type === "quote") {
    return <blockquote className="dn-quote">{block.text}</blockquote>;
  }
  if (block.type === "correction") {
    return (
      <p className="dn-correction">
        <del>{block.text}</del>
        {block.replacement ? <ins>{block.replacement}</ins> : null}
      </p>
    );
  }
  if (block.type === "todo") {
    return (
      <section className="dn-todo-view">
        {block.title ? <h3>{block.title}</h3> : null}
        <ul>
          {block.items.map((item, index) => (
            <li key={`${item.text}-${index}`} data-done={item.done ? "true" : "false"}>
              <span className="dn-todo-circle" aria-hidden="true">{item.done ? <Check size={13} /> : null}</span>
              <p>{item.text}</p>
            </li>
          ))}
        </ul>
      </section>
    );
  }
  if (block.type === "image") {
    if (block.mediaId) {
      return (
        <figure className="dn-media-figure">
          <DiaryMediaPreview mediaId={block.mediaId} kind="image" className="dn-media-image" />
          {block.caption ? <figcaption>{block.caption}</figcaption> : null}
        </figure>
      );
    }
    return (
      <figure className="dn-image-placeholder">
        <div>{block.description}</div>
        {block.caption ? <figcaption>{block.caption}</figcaption> : null}
      </figure>
    );
  }
  if (block.type === "video") {
    return (
      <figure className="dn-media-figure">
        <DiaryMediaPreview mediaId={block.mediaId} kind="video" className="dn-media-video" />
        {block.caption ? <figcaption>{block.caption}</figcaption> : null}
      </figure>
    );
  }
  return <p className="dn-paragraph">{block.text}</p>;
}