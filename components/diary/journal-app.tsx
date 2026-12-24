"use client";

/**
 * 手账（我们自己的手账玩法，一期）。
 *
 * 交互：关着的本子封面 → 点击翻开 → 简单翻页（上一页/下一页）→
 * 点某页进整页编辑（纸面写字 + 插图）→ 保存退回本子。
 * 没有日期标题、没有水印，纸本来就是空白的。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ImagePlus, Trash2, X } from "lucide-react";

import {
  createJournalPage,
  deleteJournalPage,
  loadJournalBook,
  saveJournalImageBlob,
  updateJournalPage,
  type JournalBook,
  type JournalPage,
} from "@/lib/journal-storage";
import {
  deleteDiaryMediaRecord,
  getDiaryMediaObjectUrl,
  revokeDiaryMediaObjectUrl,
} from "@/lib/diary-media-storage";

type JournalAppProps = {
  onBack: () => void;
  onNotice?: (message: string) => void;
};

/** 编辑中的一页：文本 + 已落纸的图片（含 objectURL 便于显示）。 */
type JournalDraftImage = {
  mediaId: string;
  url: string | null;
};

export function JournalApp({ onBack, onNotice }: JournalAppProps) {
  const [book, setBook] = useState<JournalBook>({ pages: [] });
  const [opened, setOpened] = useState(false);
  const [pageIndex, setPageIndex] = useState(0);
  /** 翻页动画方向：翻页时短暂持有，动画结束清空。 */
  const [flipDir, setFlipDir] = useState<"back" | "fwd" | null>(null);
  const [editingPageId, setEditingPageId] = useState<string | null>(null);
  /** 滑动翻页：记录起点；翻完一页内抑制点击（避免滑动误进编辑器）。 */
  const touchStartXRef = useRef<number | null>(null);
  const swipedRef = useRef(false);
  const notify = useCallback((message: string) => {
    onNotice?.(message);
  }, [onNotice]);

  const refreshBook = useCallback(() => {
    setBook(loadJournalBook());
  }, []);

  useEffect(() => {
    refreshBook();
  }, [refreshBook]);

  const currentPage = book.pages.length > 0
    ? book.pages[Math.min(pageIndex, book.pages.length - 1)]
    : null;

  const openBook = useCallback(() => {
    setOpened(true);
  }, []);

  const handleFlip = useCallback((dir: -1 | 1) => {
    if (flipDir) return;
    const next = pageIndex + dir;
    if (next < 0 || next > book.pages.length - 1) return;
    setFlipDir(dir === 1 ? "fwd" : "back");
    window.setTimeout(() => {
      setPageIndex(next);
      setFlipDir(null);
    }, 240);
  }, [book.pages.length, flipDir, pageIndex]);

  const handleCreatePage = useCallback(() => {
    const page = createJournalPage();
    refreshBook();
    setPageIndex(loadJournalBook().pages.findIndex(item => item.id === page.id));
    setEditingPageId(page.id);
  }, [refreshBook]);

  const handleDeletePage = useCallback((page: JournalPage) => {
    deleteJournalPage(page.id);
    setEditingPageId(null);
    refreshBook();
    setPageIndex(index => Math.max(0, Math.min(index, loadJournalBook().pages.length - 1)));
    notify("已撕掉这一页。");
  }, [notify, refreshBook]);

  const closeEditor = useCallback(() => {
    setEditingPageId(null);
    refreshBook();
    setPageIndex(index => Math.max(0, Math.min(index, loadJournalBook().pages.length - 1)));
  }, [refreshBook]);

  if (editingPageId) {
    const editingPage = loadJournalBook().pages.find(page => page.id === editingPageId) ?? null;
    return (
      <JournalPageEditor
        key={editingPageId}
        page={editingPage}
        onClose={closeEditor}
        onDelete={handleDeletePage}
        onNotice={notify}
      />
    );
  }

  return (
    <section className="diary-app journal-app">
      <header className="diary-app-header journal-header">
        <button type="button" className="diary-icon-btn" onClick={onBack} aria-label="返回">
          <ChevronLeft size={20} />
        </button>
        <div>
          <h1>手账</h1>
          <p>{opened ? "翻到哪页写哪页" : "一本想写就写的本子"}</p>
        </div>
      </header>

      <main className="journal-main">
        {!opened ? (
          <div className="journal-shelf">
            <button type="button" className="journal-cover" onClick={openBook} aria-label="翻开手账本">
              <span className="journal-cover-pages" aria-hidden="true" />
              <span className="journal-cover-spine" aria-hidden="true" />
              <span className="journal-cover-ribbon" aria-hidden="true" />
              <span className="journal-cover-label">
                <strong>手账本</strong>
                <em>{book.pages.length > 0 ? `${book.pages.length} 页` : "空白的"}</em>
              </span>
            </button>
            <div className="journal-shelf-caption">
              <strong>我的手账</strong>
              <em>点一下，翻开这本手账</em>
            </div>
          </div>
        ) : (
          <div className="journal-book-view">
            <div className="journal-book-shell">
              <span className="journal-book-binding" aria-hidden="true" />
              <span className="journal-book-ribbon" aria-hidden="true" />
              {currentPage ? (
                <div className="journal-page-stack">
                  <button
                    type="button"
                    key={currentPage.id}
                    className={`journal-paper${flipDir ? ` journal-flip-${flipDir}` : ""}`}
                    onClick={() => {
                      if (swipedRef.current) {
                        swipedRef.current = false;
                        return;
                      }
                      setEditingPageId(currentPage.id);
                    }}
                    onTouchStart={event => {
                      touchStartXRef.current = event.touches[0]?.clientX ?? null;
                      swipedRef.current = false;
                    }}
                    onTouchEnd={event => {
                      const startX = touchStartXRef.current;
                      touchStartXRef.current = null;
                      if (startX === null || flipDir) return;
                      const deltaX = (event.changedTouches[0]?.clientX ?? startX) - startX;
                      if (Math.abs(deltaX) < 48) return;
                      swipedRef.current = true;
                      handleFlip(deltaX < 0 ? 1 : -1);
                    }}
                    aria-label="这一页"
                  >
                  {currentPage.images.length > 0 ? (
                    <span className="journal-paper-images">
                      {currentPage.images.map(image => (
                        <JournalPageThumb key={image.mediaId} mediaId={image.mediaId} />
                      ))}
                    </span>
                  ) : null}
                  {currentPage.text ? (
                    <span className="journal-paper-text">{currentPage.text}</span>
                  ) : (
                    <span className="journal-paper-placeholder">点一下，开始写这页</span>
                  )}
                </button>
                </div>
            ) : (
              <div className="journal-empty">
                <p>这本子还是空白的。</p>
              </div>
            )}
            </div>
            <button type="button" className="journal-new-page-btn" onClick={handleCreatePage}>
              新的一页
            </button>
          </div>
        )}
      </main>
    </section>
  );
}

function JournalPageThumb({ mediaId }: { mediaId: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    void getDiaryMediaObjectUrl(mediaId).then(value => {
      if (!cancelled) setUrl(value);
    });
    return () => {
      cancelled = true;
    };
  }, [mediaId]);
  return (
    <span className="journal-paper-thumb">
      {url ? <img src={url} alt="" /> : null}
    </span>
  );
}

function JournalPageEditor({ page, onClose, onDelete, onNotice }: {
  page: JournalPage | null;
  onClose: () => void;
  onDelete: (page: JournalPage) => void;
  onNotice: (message: string) => void;
}) {
  const [text, setText] = useState(page?.text ?? "");
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [images, setImages] = useState<JournalDraftImage[]>(
    page?.images.map(image => ({ mediaId: image.mediaId, url: null })) ?? [],
  );
  const imageFileRef = useRef<HTMLInputElement | null>(null);
  const [imageBusy, setImageBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      for (const image of images) {
        if (image.url) continue;
        const url = await getDiaryMediaObjectUrl(image.mediaId);
        if (cancelled) return;
        setImages(current => current.map(item =>
          item.mediaId === image.mediaId && !item.url ? { ...item, url } : item,
        ));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [images]);

  const handleAddImage = useCallback(async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setImageBusy(true);
    try {
      const mediaId = await saveJournalImageBlob(file);
      const url = await getDiaryMediaObjectUrl(mediaId);
      setImages(current => {
        if (current.length >= 9) return current;
        return [...current, { mediaId, url }];
      });
    } catch (error) {
      onNotice("图片保存失败：" + String(error));
    } finally {
      setImageBusy(false);
    }
  }, [onNotice]);

  const handleRemoveImage = useCallback((mediaId: string) => {
    setImages(current => current.filter(image => image.mediaId !== mediaId));
    revokeDiaryMediaObjectUrl(mediaId);
    void deleteDiaryMediaRecord(mediaId);
  }, []);

  const handleSave = useCallback(() => {
    if (!page) {
      onClose();
      return;
    }
    updateJournalPage(page.id, {
      text,
      images: images.map(image => ({ mediaId: image.mediaId })),
    });
    onClose();
  }, [images, onClose, page, text]);

  return (
    <section className="diary-app journal-app journal-editor-app">
      <header className="diary-app-header journal-header">
        <button type="button" className="diary-icon-btn" onClick={handleSave} aria-label="保存并返回">
          <ChevronLeft size={20} />
        </button>
        <div>
          <h1>这一页</h1>
          <p>写完点左上角保存退回本子</p>
        </div>
        <span className="journal-header-actions">
          <button
            type="button"
            className="note-wall-menu-btn"
            onClick={() => {
              if (!page) return;
              setDeleteOpen(true);
            }}
            aria-label="撕掉这一页"
            title="撕掉这一页"
          >
            <Trash2 size={20} strokeWidth={1.7} />
          </button>
          <button
            type="button"
            className="note-wall-menu-btn"
            onClick={() => imageFileRef.current?.click()}
            aria-label="贴一张图"
            title="贴一张图"
            disabled={imageBusy}
          >
            <ImagePlus size={20} strokeWidth={1.7} />
          </button>
        </span>
      </header>
      <input
        ref={imageFileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleAddImage}
      />

      <main className="journal-editor-main">
        {images.length > 0 ? (
          <div className="journal-editor-images">
            {images.map(image => (
              <span key={image.mediaId} className="journal-editor-image">
                {image.url ? <img src={image.url} alt="" /> : null}
                <button
                  type="button"
                  className="journal-editor-image-remove"
                  onClick={() => handleRemoveImage(image.mediaId)}
                  aria-label="拿掉这张图"
                >
                  <X size={12} />
                </button>
              </span>
            ))}
          </div>
        ) : null}
        <textarea
          className="journal-editor-textarea"
          value={text}
          onChange={event => setText(event.target.value)}
          placeholder="想写什么就写什么…"
          aria-label="手账正文"
        />
        <button type="button" className="journal-save-btn" onClick={handleSave}>
          保存
        </button>
      </main>

      {deleteOpen ? (
        <div
          className="nw-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="journal-delete-title"
          onClick={() => setDeleteOpen(false)}
        >
          <section className="nw-delete-confirm" onClick={event => event.stopPropagation()}>
            <div className="nw-delete-confirm-icon">
              <Trash2 size={24} strokeWidth={1.8} />
            </div>
            <h2 id="journal-delete-title">撕掉这一页</h2>
            <p>这一页上的字和图片都会一起消失，撕掉就找不回来了。</p>
            <div>
              <button type="button" className="nw-secondary-btn" onClick={() => setDeleteOpen(false)}>
                取消
              </button>
              <button
                type="button"
                className="nw-danger-btn"
                onClick={() => {
                  if (!page) return;
                  setDeleteOpen(false);
                  onDelete(page);
                }}
              >
                <span>撕掉</span>
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </section>
  );
}
