"use client";

/**
 * 手账（我们自己的手账玩法，一期）。
 *
 * 交互：关着的本子封面 → 点击翻开 → 简单翻页（上一页/下一页）→
 * 点某页进整页编辑（纸面写字 + 插图）→ 保存退回本子。
 * 没有日期标题、没有水印，纸本来就是空白的。
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronLeft, ImagePlus, Sticker, Trash2, X } from "lucide-react";
import { ConfirmDialog } from "@/components/ui/modal";

import {
  createJournalPage,
  deleteJournalPage,
  loadJournalBook,
  saveJournalImageBlob,
  updateJournalPage,
  type JournalBook,
  type JournalPage,
  type JournalPageSticker,
} from "@/lib/journal-storage";
import {
  JOURNAL_MATERIAL_CATEGORIES,
  journalMaterialUrl,
  loadJournalMaterials,
  type JournalMaterial,
  type JournalMaterialCategory,
} from "@/lib/journal-materials";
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
  /** 素材清单（查看态渲染贴纸用）。 */
  const [materials, setMaterials] = useState<JournalMaterial[]>([]);
  /** 滑动翻页：记录起点；翻完一页内抑制点击（避免滑动误进编辑器）。 */
  const touchStartXRef = useRef<number | null>(null);
  const swipedRef = useRef(false);
  const notify = useCallback((message: string) => {
    onNotice?.(message);
  }, [onNotice]);

  useEffect(() => {
    let cancelled = false;
    void loadJournalMaterials().then(list => {
      if (!cancelled) setMaterials(list);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const materialMap = useMemo(
    () => new Map(materials.map(material => [material.id, material])),
    [materials],
  );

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
                  {currentPage.stickers.length > 0 ? (
                    <span className="journal-paper-stickers" aria-hidden="true">
                      {currentPage.stickers.map((sticker, index) => {
                        const material = materialMap.get(sticker.materialId);
                        if (!material) return null;
                        return (
                          <img
                            key={sticker.id}
                            className="journal-paper-sticker"
                            src={journalMaterialUrl(material)}
                            alt=""
                            draggable={false}
                            style={{
                              left: `${sticker.x * 100}%`,
                              top: `${sticker.y * 100}%`,
                              width: `${sticker.w * 100}%`,
                              transform: `translate(-50%, -50%) rotate(${sticker.rot}deg)`,
                              zIndex: index + 1,
                            }}
                          />
                        );
                      })}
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

  const [stickers, setStickers] = useState<JournalPageSticker[]>(page?.stickers ?? []);
  const [selectedStickerId, setSelectedStickerId] = useState<string | null>(null);
  const [materials, setMaterials] = useState<JournalMaterial[]>([]);
  const [materialsOpen, setMaterialsOpen] = useState(false);
  const [materialCategory, setMaterialCategory] = useState<JournalMaterialCategory>("tape");
  const paperRef = useRef<HTMLDivElement | null>(null);
  /**
   * 纸页的基准尺寸（像素）。贴纸按基准尺寸定位，纸页因为键盘弹出/工具栏出现而
   * 变矮时贴纸不会跟着按比例跑位（妹妹实机反馈：输入法一升，素材就被挤走）。
   * 取历史上量到的最大尺寸，键盘收起后自动回到最大尺寸。
   */
  const [paperBase, setPaperBase] = useState<{ w: number; h: number } | null>(null);
  const dragRef = useRef<{
    id: string;
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    rectW: number;
    rectH: number;
  } | null>(null);
  const transformRef = useRef<{
    id: string;
    pointerId: number;
    centerX: number;
    centerY: number;
    startDist: number;
    startAngle: number;
    origW: number;
    origRot: number;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    void loadJournalMaterials().then(list => {
      if (!cancelled) setMaterials(list);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const paper = paperRef.current;
    if (!paper) return;
    const measure = () => {
      const rect = paper.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) return;
      setPaperBase(current => {
        if (!current) return { w: rect.width, h: rect.height };
        if (rect.width <= current.w + 0.5 && rect.height <= current.h + 0.5) return current;
        return { w: Math.max(current.w, rect.width), h: Math.max(current.h, rect.height) };
      });
    };
    measure();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    observer?.observe(paper);
    window.addEventListener("resize", measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  const materialMap = useMemo(
    () => new Map(materials.map(material => [material.id, material])),
    [materials],
  );

  const selectedSticker = stickers.find(sticker => sticker.id === selectedStickerId) ?? null;

  const handleAddSticker = useCallback((material: JournalMaterial) => {
    if (stickers.length >= 60) {
      onNotice("这一页贴得够满了，先拿掉一些再贴吧。");
      return;
    }
    const w = material.category === "tape"
      ? 0.55
      : material.category === "note"
        ? 0.45
        : material.category === "label"
          ? 0.4
          : 0.25;
    const sticker: JournalPageSticker = {
      id: `sticker_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      materialId: material.id,
      x: 0.5,
      y: 0.45,
      w,
      rot: 0,
    };
    setStickers(current => [...current, sticker]);
    setSelectedStickerId(sticker.id);
    setMaterialsOpen(false);
  }, [onNotice, stickers.length]);

  const handleStickerPointerDown = useCallback((event: React.PointerEvent, sticker: JournalPageSticker) => {
    if (event.button !== undefined && event.button !== 0) return;
    event.stopPropagation();
    setSelectedStickerId(sticker.id);
    const base = paperBase;
    if (!base) return;
    dragRef.current = {
      id: sticker.id,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      origX: sticker.x,
      origY: sticker.y,
      rectW: base.w,
      rectH: base.h,
    };
    try {
      (event.currentTarget as Element).setPointerCapture(event.pointerId);
    } catch {
      /* 忽略：个别浏览器不支持捕获 */
    }
  }, [paperBase]);

  const handleStickerPointerMove = useCallback((event: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = (event.clientX - drag.startX) / drag.rectW;
    const dy = (event.clientY - drag.startY) / drag.rectH;
    setStickers(current => current.map(sticker => (
      sticker.id === drag.id
        ? {
          ...sticker,
          x: Math.min(1, Math.max(0, drag.origX + dx)),
          y: Math.min(1, Math.max(0, drag.origY + dy)),
        }
        : sticker
    )));
  }, []);

  const handleStickerPointerUp = useCallback((event: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    try {
      (event.currentTarget as Element).releasePointerCapture(event.pointerId);
    } catch {
      /* 忽略 */
    }
  }, []);

  const handleHandlePointerDown = useCallback((event: React.PointerEvent, sticker: JournalPageSticker) => {
    event.stopPropagation();
    event.preventDefault();
    const paper = paperRef.current;
    if (!paper) return;
    const rect = paper.getBoundingClientRect();
    const centerX = rect.left + sticker.x * rect.width;
    const centerY = rect.top + sticker.y * rect.height;
    const dx = event.clientX - centerX;
    const dy = event.clientY - centerY;
    transformRef.current = {
      id: sticker.id,
      pointerId: event.pointerId,
      centerX,
      centerY,
      startDist: Math.hypot(dx, dy) || 1,
      startAngle: Math.atan2(dy, dx),
      origW: sticker.w,
      origRot: sticker.rot,
    };
    try {
      (event.currentTarget as Element).setPointerCapture(event.pointerId);
    } catch {
      /* 忽略 */
    }
  }, []);

  const handleHandlePointerMove = useCallback((event: React.PointerEvent) => {
    const transform = transformRef.current;
    if (!transform || transform.pointerId !== event.pointerId) return;
    const dx = event.clientX - transform.centerX;
    const dy = event.clientY - transform.centerY;
    const dist = Math.hypot(dx, dy) || 1;
    const angle = Math.atan2(dy, dx);
    const w = Math.min(0.95, Math.max(0.08, transform.origW * (dist / transform.startDist)));
    const rot = Math.min(180, Math.max(-180, transform.origRot + ((angle - transform.startAngle) * 180) / Math.PI));
    setStickers(current => current.map(sticker => (
      sticker.id === transform.id ? { ...sticker, w, rot } : sticker
    )));
  }, []);

  const handleHandlePointerUp = useCallback((event: React.PointerEvent) => {
    const transform = transformRef.current;
    if (!transform || transform.pointerId !== event.pointerId) return;
    transformRef.current = null;
    try {
      (event.currentTarget as Element).releasePointerCapture(event.pointerId);
    } catch {
      /* 忽略 */
    }
  }, []);

  const moveStickerLayer = useCallback((id: string, dir: -1 | 1) => {
    setStickers(current => {
      const index = current.findIndex(sticker => sticker.id === id);
      const target = index + dir;
      if (index < 0 || target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }, []);

  const removeSticker = useCallback((id: string) => {
    setStickers(current => current.filter(sticker => sticker.id !== id));
    setSelectedStickerId(null);
  }, []);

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
      stickers,
    });
    onClose();
  }, [images, onClose, page, stickers, text]);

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
              setMaterialsOpen(open => !open);
              setSelectedStickerId(null);
            }}
            aria-label="贴素材"
            title="贴素材"
          >
            <Sticker size={20} strokeWidth={1.7} />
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
        <div
          className="journal-editor-paper"
          ref={paperRef}
          onPointerDown={() => setSelectedStickerId(null)}
        >
          <textarea
            className="journal-editor-textarea"
            value={text}
            onChange={event => setText(event.target.value)}
            placeholder="想写什么就写什么…"
            aria-label="手账正文"
          />
          <div className="journal-sticker-layer">
            {stickers.map((sticker, index) => {
              const material = materialMap.get(sticker.materialId);
              if (!material) return null;
              const isSelected = selectedStickerId === sticker.id;
              return (
                <div
                  key={sticker.id}
                  className={`journal-sticker${isSelected ? " is-selected" : ""}`}
                  style={{
                    left: paperBase ? `${sticker.x * paperBase.w}px` : `${sticker.x * 100}%`,
                    top: paperBase ? `${sticker.y * paperBase.h}px` : `${sticker.y * 100}%`,
                    width: paperBase ? `${sticker.w * paperBase.w}px` : `${sticker.w * 100}%`,
                    transform: `translate(-50%, -50%) rotate(${sticker.rot}deg)`,
                    zIndex: index + 1,
                  }}
                  onPointerDown={event => handleStickerPointerDown(event, sticker)}
                  onPointerMove={handleStickerPointerMove}
                  onPointerUp={handleStickerPointerUp}
                  onPointerCancel={handleStickerPointerUp}
                >
                  <img src={journalMaterialUrl(material)} alt="" draggable={false} />
                  {isSelected ? (
                    <span
                      className="journal-sticker-handle"
                      aria-hidden="true"
                      onPointerDown={event => handleHandlePointerDown(event, sticker)}
                      onPointerMove={handleHandlePointerMove}
                      onPointerUp={handleHandlePointerUp}
                      onPointerCancel={handleHandlePointerUp}
                    />
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
        <div className="journal-editor-footer">
          {selectedSticker ? (
            <div className="journal-sticker-toolbar">
              <button type="button" onClick={() => moveStickerLayer(selectedSticker.id, 1)}>
                上移一层
              </button>
              <button type="button" onClick={() => moveStickerLayer(selectedSticker.id, -1)}>
                下移一层
              </button>
              <button
                type="button"
                className="is-danger"
                onClick={() => removeSticker(selectedSticker.id)}
              >
                删除
              </button>
            </div>
          ) : null}
          <div className="journal-editor-footer-actions">
            <button
              type="button"
              className="journal-icon-action is-danger"
              onClick={() => {
                if (!page) return;
                setDeleteOpen(true);
              }}
              aria-label="撕掉这一页"
              title="撕掉这一页"
            >
              <Trash2 size={18} strokeWidth={1.7} />
            </button>
            <button
              type="button"
              className="journal-icon-action journal-save-icon"
              onClick={handleSave}
              aria-label="保存并返回"
              title="保存并返回"
            >
              <Check size={18} strokeWidth={2} />
            </button>
          </div>
        </div>
      </main>

      {materialsOpen ? (
        <div className="journal-material-panel">
          <div className="journal-material-head">
            <strong>贴素材</strong>
            <button
              type="button"
              className="journal-material-close"
              onClick={() => setMaterialsOpen(false)}
              aria-label="收起素材面板"
            >
              <X size={16} />
            </button>
          </div>
          <div className="journal-material-tabs">
            {JOURNAL_MATERIAL_CATEGORIES.map(category => (
              <button
                key={category.key}
                type="button"
                className={`journal-material-tab${materialCategory === category.key ? " is-active" : ""}`}
                onClick={() => setMaterialCategory(category.key)}
              >
                {category.label}
              </button>
            ))}
          </div>
          <div className="journal-material-grid">
            {materials
              .filter(material => material.category === materialCategory)
              .map(material => (
                <button
                  key={material.id}
                  type="button"
                  className="journal-material-item"
                  onClick={() => handleAddSticker(material)}
                  aria-label={`贴${material.name}`}
                >
                  <img src={journalMaterialUrl(material)} alt="" draggable={false} />
                </button>
              ))}
          </div>
        </div>
      ) : null}

      {deleteOpen ? (
        <ConfirmDialog
          title="撕掉这一页"
          message="这一页上的字和图片都会一起消失，撕掉就找不回来了。"
          icon={Trash2}
          variant="danger"
          confirmLabel="撕掉"
          cancelLabel="取消"
          dialogClassName="journal-delete-dialog"
          onConfirm={() => {
            if (!page) return;
            setDeleteOpen(false);
            onDelete(page);
          }}
          onCancel={() => setDeleteOpen(false)}
        />
      ) : null}
    </section>
  );
}
