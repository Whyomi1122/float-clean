"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Check, ChevronLeft, ImagePlus, ListChecks, Plus, Trash2, Type, Video as VideoIcon, X } from "lucide-react";

import { DiaryMediaPreview } from "./diary-media-preview";
import { createDiaryEntry, updateDiaryEntry } from "@/lib/diary-entry-storage";
import { formatDiaryNoteDate } from "@/lib/diary-entry-utils";
import { USER_DIARY_OWNER_ID, type DiaryEntry, type DiaryEntryBlock } from "@/lib/diary-entry-types";
import { saveDiaryMediaBlob } from "@/lib/diary-media-storage";

type DiaryNoteEditorProps = {
  entry: DiaryEntry | null;
  onClose: () => void;
  onSaved: (entry: DiaryEntry) => void;
  onDelete?: (entry: DiaryEntry) => void;
  onNotice?: (message: string) => void;
};

type TodoBlock = Extract<DiaryEntryBlock, { type: "todo" }>;

function cloneBlocks(blocks: DiaryEntryBlock[]): DiaryEntryBlock[] {
  return blocks.map((block) => {
    if (block.type === "todo") {
      return { ...block, items: block.items.map(item => ({ ...item })) };
    }
    return { ...block };
  });
}

function cleanBlocksForSave(blocks: DiaryEntryBlock[]): DiaryEntryBlock[] {
  const out: DiaryEntryBlock[] = [];
  for (const block of blocks) {
    if (block.type === "paragraph") {
      const text = block.text.replace(/\u0000/g, "").trim();
      if (text) out.push({ type: "paragraph", text });
    } else if (block.type === "todo") {
      const items = block.items
        .map(item => ({ text: item.text.trim(), done: item.done }))
        .filter(item => item.text);
      if (items.length > 0) {
        out.push({ type: "todo", ...(block.title ? { title: block.title } : {}), items });
      }
    } else if (block.type === "image") {
      if (block.mediaId) {
        out.push({
          type: "image",
          description: block.description || block.caption || "图片",
          caption: block.caption ?? "",
          mediaId: block.mediaId,
        });
      }
    } else if (block.type === "video") {
      if (block.mediaId) {
        out.push({
          type: "video",
          mediaId: block.mediaId,
          caption: block.caption ?? "",
          description: block.description,
        });
      }
    } else if (block.type === "quote") {
      if (block.text.trim()) out.push(block);
    } else if (block.type === "correction") {
      if (block.text.trim() || (block.replacement ?? "").trim()) out.push(block);
    }
  }
  return out;
}

function blocksToPlainText(blocks: DiaryEntryBlock[]): string {
  return blocks.map((block) => {
    if (block.type === "paragraph" || block.type === "quote") return block.text;
    if (block.type === "correction") return block.replacement || block.text;
    if (block.type === "image" || block.type === "video") return block.caption || block.description || "";
    if (block.type === "todo") return block.items.map(item => `${item.done ? "✓" : "○"} ${item.text}`).join("\n");
    return "";
  }).filter(Boolean).join("\n\n");
}

function AutoTextarea({
  value,
  onChange,
  placeholder,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}) {
  const ref = useRef<HTMLTextAreaElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.max(el.scrollHeight, 30)}px`;
  }, [value]);
  return (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      placeholder={placeholder}
      className={className}
      onChange={event => onChange(event.target.value)}
    />
  );
}

export function DiaryNoteEditor({ entry, onClose, onSaved, onDelete, onNotice }: DiaryNoteEditorProps) {
  const isEdit = Boolean(entry);
  const [title, setTitle] = useState(entry?.title ?? "");
  const [blocks, setBlocks] = useState<DiaryEntryBlock[]>(() => {
    if (entry) return cloneBlocks(entry.blocks);
    return [{ type: "paragraph", text: "" }];
  });
  const [saving, setSaving] = useState(false);
  const [uploadingKind, setUploadingKind] = useState<"image" | "video" | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const pendingMediaTargetRef = useRef<number | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const apply = () => {
      const el = overlayRef.current;
      if (!el) return;
      // 只抬高编辑器实际被键盘遮住的部分，避免把整张纸压扁
      const rect = el.getBoundingClientRect();
      const overlap = Math.max(0, rect.bottom - vv.height);
      el.style.bottom = `${overlap}px`;
    };
    apply();
    vv.addEventListener("resize", apply);
    vv.addEventListener("scroll", apply);
    return () => {
      vv.removeEventListener("resize", apply);
      vv.removeEventListener("scroll", apply);
    };
  }, []);

  const dateText = formatDiaryNoteDate(entry?.createdAt ?? new Date().toISOString());

  const updateBlock = (index: number, next: DiaryEntryBlock) => {
    setBlocks(prev => prev.map((block, i) => (i === index ? next : block)));
  };

  const removeBlock = (index: number) => {
    setBlocks(prev => prev.filter((_, i) => i !== index));
  };

  const addParagraph = () => {
    setBlocks(prev => [...prev, { type: "paragraph", text: "" }]);
  };

  const addTodo = () => {
    setBlocks(prev => [...prev, { type: "todo", items: [{ text: "", done: false }] }]);
  };

  const pickMedia = (kind: "image" | "video", targetIndex: number | null) => {
    pendingMediaTargetRef.current = targetIndex;
    if (kind === "image") imageInputRef.current?.click();
    else videoInputRef.current?.click();
  };

  const handleMediaPicked = async (kind: "image" | "video", event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    const targetIndex = pendingMediaTargetRef.current;
    pendingMediaTargetRef.current = null;
    if (!file) return;
    setUploadingKind(kind);
    try {
      const mediaId = await saveDiaryMediaBlob(file, kind);
      setBlocks((prev) => {
        if (targetIndex !== null) {
          return prev.map((block, i) => {
            if (i !== targetIndex) return block;
            const caption = block.type === "image" || block.type === "video" ? block.caption ?? "" : "";
            if (kind === "image") {
              return { type: "image", mediaId, description: caption || "图片", caption };
            }
            return { type: "video", mediaId, caption };
          });
        }
        if (kind === "image") return [...prev, { type: "image", mediaId, description: "图片" }];
        return [...prev, { type: "video", mediaId }];
      });
    } catch (error) {
      onNotice?.("媒体保存失败：" + String(error));
    } finally {
      setUploadingKind(null);
    }
  };

  const handleSave = () => {
    if (saving) return;
    const cleaned = cleanBlocksForSave(blocks);
    if (cleaned.length === 0 && !title.trim()) {
      onNotice?.("先写点什么再保存吧");
      return;
    }
    setSaving(true);
    try {
      const body = blocksToPlainText(cleaned);
      const payload = {
        characterId: USER_DIARY_OWNER_ID,
        characterName: "我",
        author: "user" as const,
        title: title.trim(),
        body,
        blocks: cleaned,
        trigger: "manual" as const,
        mood: entry?.mood ?? "",
        weather: entry?.weather ?? "",
        tags: entry?.tags ?? [],
      };
      const saved = entry ? updateDiaryEntry(entry.id, payload) : createDiaryEntry(payload);
      if (!saved) {
        onNotice?.("保存失败：找不到这篇手记");
        return;
      }
      onNotice?.(entry ? "手记已更新" : "手记已保存");
      onSaved(saved);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div ref={overlayRef} className="dn-paper-overlay dn-editor-overlay" role="dialog" aria-modal="true">
      <section className="dn-paper dn-editor-paper">
        <header className="dn-topbar">
          <button type="button" className="dn-back" onClick={onClose} aria-label="返回">
            <ChevronLeft size={22} />
            <span>手记</span>
          </button>
          <div className="dn-topbar-actions">
            {isEdit && entry && onDelete ? (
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
            <button type="button" className="dn-done" disabled={saving} onClick={handleSave}>
              {saving ? "保存中…" : "完成"}
            </button>
          </div>
        </header>

        <div className="dn-editor-scroll">
          <div className="dn-date-line">{dateText}</div>
          <input
            className="dn-title-input"
            placeholder="标题"
            value={title}
            onChange={event => setTitle(event.target.value)}
          />

          <div className="dn-blocks dn-editor-blocks">
            {blocks.map((block, index) => (
              <div key={`${block.type}-${index}`} className="dn-block dn-editor-block">
                {block.type === "paragraph" ? (
                  <AutoTextarea
                    className="dn-para-input"
                    placeholder="写点什么…"
                    value={block.text}
                    onChange={text => updateBlock(index, { type: "paragraph", text })}
                  />
                ) : null}

                {block.type === "quote" ? (
                  <blockquote className="dn-quote dn-readonly-block">{block.text}</blockquote>
                ) : null}

                {block.type === "correction" ? (
                  <p className="dn-correction dn-readonly-block">
                    <del>{block.text}</del>
                    {block.replacement ? <ins>{block.replacement}</ins> : null}
                  </p>
                ) : null}

                {block.type === "todo" ? (
                  <TodoEditor
                    block={block}
                    onChange={next => updateBlock(index, next)}
                    onRemove={() => removeBlock(index)}
                  />
                ) : null}

                {block.type === "image" ? (
                  <div className="dn-media-block">
                    {block.mediaId ? (
                      <DiaryMediaPreview mediaId={block.mediaId} kind="image" className="dn-media-image" />
                    ) : (
                      <div className="dn-media-placeholder">还没有图片</div>
                    )}
                    <div className="dn-media-actions">
                      <button type="button" className="dn-media-change" onClick={() => pickMedia("image", index)}>
                        <ImagePlus size={15} />
                        <span>更换图片</span>
                      </button>
                    </div>
                    <input
                      className="dn-caption-input"
                      placeholder="图片说明（可选）"
                      value={block.caption ?? ""}
                      onChange={event => updateBlock(index, {
                        type: "image",
                        mediaId: block.mediaId,
                        description: block.caption || event.target.value || "图片",
                        caption: event.target.value,
                      })}
                    />
                  </div>
                ) : null}

                {block.type === "video" ? (
                  <div className="dn-media-block">
                    <DiaryMediaPreview mediaId={block.mediaId} kind="video" className="dn-media-video" />
                    <div className="dn-media-actions">
                      <button type="button" className="dn-media-change" onClick={() => pickMedia("video", index)}>
                        <VideoIcon size={15} />
                        <span>更换视频</span>
                      </button>
                    </div>
                    <input
                      className="dn-caption-input"
                      placeholder="视频说明（可选）"
                      value={block.caption ?? ""}
                      onChange={event => updateBlock(index, {
                        type: "video",
                        mediaId: block.mediaId,
                        caption: event.target.value,
                        description: block.description,
                      })}
                    />
                  </div>
                ) : null}
              </div>
            ))}
          </div>

          <input
            ref={imageInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={event => { void handleMediaPicked("image", event); }}
          />
          <input
            ref={videoInputRef}
            type="file"
            accept="video/*"
            className="hidden"
            onChange={event => { void handleMediaPicked("video", event); }}
          />
        </div>

        <footer className="dn-editor-toolbar">
          <button type="button" onClick={addParagraph}>
            <Type size={18} />
            <span>文字</span>
          </button>
          <button type="button" onClick={addTodo}>
            <ListChecks size={18} />
            <span>清单</span>
          </button>
          <button type="button" onClick={() => pickMedia("image", null)}>
            <ImagePlus size={18} />
            <span>图片</span>
          </button>
          <button type="button" onClick={() => pickMedia("video", null)}>
            <VideoIcon size={18} />
            <span>视频</span>
          </button>
        </footer>

        {uploadingKind ? (
          <div className="dn-uploading-hint" role="status">
            正在保存{uploadingKind === "image" ? "图片" : "视频"}…
          </div>
        ) : null}
      </section>
    </div>
  );
}

function TodoEditor({
  block,
  onChange,
  onRemove,
}: {
  block: TodoBlock;
  onChange: (block: TodoBlock) => void;
  onRemove: () => void;
}) {
  const setItem = (index: number, patch: { text?: string; done?: boolean }) => {
    onChange({
      ...block,
      items: block.items.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    });
  };

  const removeItem = (index: number) => {
    if (block.items.length <= 1) {
      onRemove();
      return;
    }
    onChange({ ...block, items: block.items.filter((_, i) => i !== index) });
  };

  const addItem = () => {
    onChange({ ...block, items: [...block.items, { text: "", done: false }] });
  };

  return (
    <div className="dn-todo-editor">
      <ul className="dn-todo-list">
        {block.items.map((item, index) => (
          <li key={index} className={item.done ? "is-done" : ""}>
            <button
              type="button"
              className="dn-todo-check"
              aria-label={item.done ? "标为未完成" : "标为已完成"}
              aria-pressed={item.done}
              onClick={() => setItem(index, { done: !item.done })}
            >
              {item.done ? <Check size={13} /> : null}
            </button>
            <input
              className="dn-todo-input"
              placeholder="待办事项"
              value={item.text}
              onChange={event => setItem(index, { text: event.target.value })}
            />
            <button
              type="button"
              className="dn-todo-remove"
              aria-label="删除待办"
              onClick={() => removeItem(index)}
            >
              <X size={13} />
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="dn-todo-add" onClick={addItem}>
        <Plus size={14} />
        <span>添加待办</span>
      </button>
    </div>
  );
}