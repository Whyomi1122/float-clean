"use client";

/**
 * 手账（我们自己的手账玩法，一期）。
 *
 * 交互：关着的本子封面 → 点击翻开 → 简单翻页（上一页/下一页）→
 * 点某页进整页编辑（纸面写字 + 插图）→ 保存退回本子。
 * 没有日期标题、没有水印，纸本来就是空白的。
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Check, ChevronLeft, ImagePlus, Sticker, Trash2, X } from "lucide-react";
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
import {
  DEFAULT_JOURNAL_PAPER_ID,
  DEFAULT_JOURNAL_TEMPLATE_ID,
  JOURNAL_PAPERS,
  JOURNAL_TEMPLATES,
  journalCoverUrl,
  journalPaperUrl,
  journalTemplateUrl,
} from "@/lib/journal-papers";

type JournalAppProps = {
  onBack: () => void;
  onNotice?: (message: string) => void;
};

/** 编辑中的一页：文本 + 已落纸的图片（含 objectURL 便于显示）。 */
type JournalDraftImage = {
  mediaId: string;
  url: string | null;
};

/** 相册图素材（-207）：把已上传的图存成素材，贴纸用 mediaId 引用，不用再传一次。 */
const JOURNAL_IMAGE_MATERIALS_KEY = "journal_image_materials_v1";
const MAX_IMAGE_MATERIALS = 30;

function loadImageMaterials(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(JOURNAL_IMAGE_MATERIALS_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    return list
      .map(item => String(item ?? "").trim())
      .filter(Boolean)
      .slice(0, MAX_IMAGE_MATERIALS);
  } catch {
    return [];
  }
}

function saveImageMaterials(list: string[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(JOURNAL_IMAGE_MATERIALS_KEY, JSON.stringify(list.slice(0, MAX_IMAGE_MATERIALS)));
  } catch {
    /* 忽略：存不下就只在本次会话里用 */
  }
}

/** 贴纸的显示地址：素材库素材用静态图，相册图素材用 objectURL。 */
function stickerImageSrc(
  sticker: JournalPageSticker,
  materialMap: Map<string, JournalMaterial>,
  imageUrls: Map<string, string>,
): string | null {
  if (sticker.mediaId) return imageUrls.get(sticker.mediaId) ?? null;
  const material = materialMap.get(sticker.materialId);
  return material ? journalMaterialUrl(material) : null;
}

/** 纸页宽高比 21:40 —— 以「内页」为准（妹妹手机上图2那张编辑页纸页量出来 995×1895）。展示态和编辑态都按这个比例。 */
const PAPER_ASPECT = 21 / 40;

/**
 * 量出纸页在给定框子里按 21:40 放得下的最大宽度（像素）。
 * keepHeight：取历史最大高度（编辑页键盘弹出时框子变矮，纸页不跟着缩，靠滚动看下半页）。
 * insetX / insetY：框子里要给书壳内边距、露前页等留出来的余量。
 */
function usePaperWidth(
  frameRef: React.RefObject<HTMLDivElement | null>,
  options?: { keepHeight?: boolean; active?: boolean; insetX?: number; insetY?: number },
): number {
  const keepHeight = options?.keepHeight ?? false;
  const active = options?.active ?? true;
  const insetX = options?.insetX ?? 0;
  const insetY = options?.insetY ?? 0;
  const [width, setWidth] = useState(0);
  const maxHeightRef = useRef(0);
  useEffect(() => {
    if (!active) return;
    const frame = frameRef.current;
    if (!frame) return;
    const measure = () => {
      const rect = frame.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) return;
      if (keepHeight) maxHeightRef.current = Math.max(maxHeightRef.current, rect.height);
      const available = keepHeight ? maxHeightRef.current : rect.height;
      const fit = Math.floor(Math.min(
        Math.max(120, rect.width - insetX),
        Math.max(120, available - insetY) * PAPER_ASPECT,
      ));
      setWidth(current => (current === fit ? current : fit));
    };
    measure();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    observer?.observe(frame);
    window.addEventListener("resize", measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [active, frameRef, keepHeight, insetX, insetY]);
  return width;
}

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

  /** 相册图素材（-207）：已上传的图存成素材，贴纸用 mediaId 引用，不用再传一次。 */
  const [imageMaterials, setImageMaterials] = useState<string[]>(() => loadImageMaterials());
  const [imageUrls, setImageUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      for (const mediaId of imageMaterials) {
        const url = await getDiaryMediaObjectUrl(mediaId);
        if (cancelled) return;
        if (url) setImageUrls(current => (current[mediaId] === url ? current : { ...current, [mediaId]: url }));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [imageMaterials]);

  const imageUrlMap = useMemo(
    () => new Map<string, string>(Object.entries(imageUrls)),
    [imageUrls],
  );

  useEffect(() => {
    refreshBook();
  }, [refreshBook]);

  const currentPage = book.pages.length > 0
    ? book.pages[Math.min(pageIndex, book.pages.length - 1)]
    : null;

  /** 纸页可用空间的量尺 + 当前该乘多宽（铺开的本子里整页放在框内）。 */
  const bookFrameRef = useRef<HTMLDivElement | null>(null);
  /** 书壳薄边（左 18 给前页窄条 + 右 12）+ 给框子留的余量（8），量纸宽时先扣掉，纸页不撑破书壳。 */
  const sheetWidth = usePaperWidth(bookFrameRef, { active: opened, insetX: 38, insetY: 38 });
  /**
   * 左侧露出的前页窄条：优先前一页，没有就前后找，都没有就用当前页的纸（只露一条边）。
   */
  const peekCandidates = [
    book.pages[pageIndex - 1],
    book.pages[pageIndex - 2],
    book.pages[pageIndex + 1],
    book.pages[pageIndex + 2],
    currentPage,
  ].filter((page): page is JournalPage => Boolean(page));
  const peekPaper1 = peekCandidates[0]?.paper ?? DEFAULT_JOURNAL_PAPER_ID;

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

      <main className={`journal-main${opened ? " is-opened" : ""}`}>
        {!opened ? (
          <div className="journal-shelf">
            <button type="button" className="journal-cover" onClick={openBook} aria-label="翻开手账本" style={{ backgroundImage: `url(${journalCoverUrl()})` }}>
              <span className="journal-cover-pages" aria-hidden="true" />
            </button>
            <div className="journal-shelf-caption">
              <strong>我的手账</strong>
              <em>点一下，翻开这本手账</em>
            </div>
          </div>
        ) : (
          <div className="journal-book-view">
            <div className="journal-page-frame" ref={bookFrameRef}>
              {currentPage ? (
                <div
                  className="journal-book-shell"
                  style={sheetWidth > 0 ? { width: `${sheetWidth + 30}px` } : undefined}
                >
                  <div
                    className="journal-page-stack"
                    style={sheetWidth > 0 ? { width: `${sheetWidth}px` } : undefined}
                  >
                    <span className="journal-paper-under" aria-hidden="true" />
                    <span
                      className="journal-paper-peek"
                      aria-hidden="true"
                      style={{ backgroundImage: `url(${journalPaperUrl(peekPaper1)})` }}
                    />
                    <button
                      type="button"
                      key={currentPage.id}
                      className={`journal-paper${flipDir ? ` journal-flip-${flipDir}` : ""}`}
                      style={{ backgroundImage: `url(${journalPaperUrl(currentPage.paper)})` }}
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
                    {journalTemplateUrl(currentPage.template) ? (
                      <img
                        className="journal-sheet-template"
                        src={journalTemplateUrl(currentPage.template) ?? undefined}
                        alt=""
                        draggable={false}
                      />
                    ) : null}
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
                        const src = stickerImageSrc(sticker, materialMap, imageUrlMap);
                        if (!src) return null;
                        return (
                          <img
                            key={sticker.id}
                            className="journal-paper-sticker"
                            src={src}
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
  /** 底部「漂亮小东西」面板：一个入口（顶栏「贴素材」），里面第一排主标签 贴素材 / 换纸张（以后加调字体…）。 */
  const [panelOpen, setPanelOpen] = useState(false);
  const [panelMainTab, setPanelMainTab] = useState<"material" | "paper">("material");
  /** 素材子分类：素材库四类 + 相册图素材「图片」（-207）。 */
  const [materialCategory, setMaterialCategory] = useState<JournalMaterialCategory | "image">("tape");
  const paperRef = useRef<HTMLDivElement | null>(null);
  /** 这一页的纸（特种纸底纹 id）与内页版式（线稿 id）。 */
  const [paper, setPaper] = useState(page?.paper || DEFAULT_JOURNAL_PAPER_ID);
  const [template, setTemplate] = useState(page?.template || DEFAULT_JOURNAL_TEMPLATE_ID);
  const [paperTab, setPaperTab] = useState<"paper" | "layout">("paper");
  /** 纸页外面那层「能有多大」的框子；纸页按 21:40 比例在框内取最大宽，键盘弹出纸页不缩。 */
  const editorFrameRef = useRef<HTMLDivElement | null>(null);
  const sheetWidth = usePaperWidth(editorFrameRef, { keepHeight: true });
  /**
   * 纸页的基准尺寸（像素）。贴纸按基准尺寸定位，纸页因为键盘弹出/工具栏出现而
   * 变矮时贴纸不会跟着按比例跑位（妹妹实机反馈：输入法一升，素材就被挤走）。
   */
  const paperBase = useMemo(
    () => (sheetWidth > 0 ? { w: sheetWidth, h: sheetWidth / PAPER_ASPECT } : null),
    [sheetWidth],
  );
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

  const materialMap = useMemo(
    () => new Map(materials.map(material => [material.id, material])),
    [materials],
  );

  /** 相册图素材（-207）：已上传的图存成素材，贴纸用 mediaId 引用，不用再传一次。 */
  const [imageMaterials, setImageMaterials] = useState<string[]>(() => loadImageMaterials());
  const [imageUrls, setImageUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      for (const mediaId of imageMaterials) {
        const url = await getDiaryMediaObjectUrl(mediaId);
        if (cancelled) return;
        if (url) setImageUrls(current => (current[mediaId] === url ? current : { ...current, [mediaId]: url }));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [imageMaterials]);

  const imageUrlMap = useMemo(
    () => new Map<string, string>(Object.entries(imageUrls)),
    [imageUrls],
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
    setPanelOpen(false);
  }, [onNotice, stickers.length]);

  /** 把已上传的相册图存成素材（存 mediaId，不重复上传）。 */
  const handleAddImageMaterial = useCallback((mediaId: string) => {
    if (imageMaterials.includes(mediaId)) return;
    setImageMaterials(current => {
      const next = [mediaId, ...current].slice(0, MAX_IMAGE_MATERIALS);
      saveImageMaterials(next);
      return next;
    });
  }, [imageMaterials]);

  /** 从素材里拿掉一张相册图（贴纸引用不删，贴纸还在就继续显示）。 */
  const handleRemoveImageMaterial = useCallback((mediaId: string) => {
    setImageMaterials(current => {
      const next = current.filter(id => id !== mediaId);
      saveImageMaterials(next);
      return next;
    });
  }, []);

  /** 点相册图素材：直接贴到纸上（贴纸用 mediaId 引用）。 */
  const handleAddImageSticker = useCallback((mediaId: string) => {
    if (stickers.length >= 60) {
      onNotice("这一页贴得够满了，先拿掉一些再贴吧。");
      return;
    }
    const sticker: JournalPageSticker = {
      id: `sticker_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      materialId: "",
      mediaId,
      x: 0.5,
      y: 0.45,
      w: 0.4,
      rot: 0,
    };
    setStickers(current => [...current, sticker]);
    setSelectedStickerId(sticker.id);
    setPanelOpen(false);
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
      // 从相册选的图顺手存成「图片」素材（-207），以后不用再传一次
      handleAddImageMaterial(mediaId);
    } catch (error) {
      onNotice("图片保存失败：" + String(error));
    } finally {
      setImageBusy(false);
    }
  }, [handleAddImageMaterial, onNotice]);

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
      paper,
      template,
    });
    onClose();
  }, [images, onClose, page, paper, stickers, template, text]);

  return (
    <section className="diary-app journal-app journal-editor-app">
      <header className="diary-app-header journal-header">
        <button type="button" className="diary-icon-btn" onClick={handleSave} aria-label="保存并返回">
          <ChevronLeft size={20} />
        </button>
        <div>
          <h1>这一页</h1>
        </div>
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
          className="journal-editor-frame"
          ref={editorFrameRef}
          onPointerDown={() => setSelectedStickerId(null)}
        >
          <div
            className="journal-editor-sheet"
            ref={paperRef}
            style={{
              width: sheetWidth > 0 ? `${sheetWidth}px` : undefined,
              backgroundImage: `url(${journalPaperUrl(paper)})`,
            }}
          >
            {journalTemplateUrl(template) ? (
              <img
                className="journal-sheet-template"
                src={journalTemplateUrl(template) ?? undefined}
                alt=""
                draggable={false}
              />
            ) : null}
            <textarea
              className="journal-editor-textarea"
              value={text}
              onChange={event => setText(event.target.value)}
              onFocus={() => {
                // 批注3（-209）：输入法和素材抽屉不同时出现——点纸面文字先收起抽屉，只留键盘
                setPanelOpen(false);
              }}
              placeholder="想写什么就写什么…"
              aria-label="手账正文"
            />
            <div className="journal-sticker-layer">
            {stickers.map((sticker, index) => {
              const src = stickerImageSrc(sticker, materialMap, imageUrlMap);
              if (!src) return null;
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
                  <img src={src} alt="" draggable={false} />
                  {isSelected ? (
                    <>
                      <span
                        className="journal-sticker-handle"
                        aria-hidden="true"
                        onPointerDown={event => handleHandlePointerDown(event, sticker)}
                        onPointerMove={handleHandlePointerMove}
                        onPointerUp={handleHandlePointerUp}
                        onPointerCancel={handleHandlePointerUp}
                      />
                      {/* 批注（-213）：删除直接放在素材选中框的左上角 */}
                      <button
                        type="button"
                        className="journal-sticker-delete"
                        aria-label="删除这个素材"
                        title="删除"
                        onPointerDown={event => event.stopPropagation()}
                        onClick={event => {
                          event.stopPropagation();
                          removeSticker(sticker.id);
                        }}
                      >
                        <X size={12} strokeWidth={2.4} />
                      </button>
                    </>
                  ) : null}
                </div>
              );
            })}
          </div>
          </div>
        </div>
        <div className="journal-editor-footer">
          <button
            type="button"
            className="journal-icon-action journal-material-toggle"
            onClick={() => {
              setPanelOpen(open => !open);
              setPanelMainTab("material");
              setSelectedStickerId(null);
            }}
            aria-label="贴素材"
            title="贴素材"
          >
            <Sticker size={18} strokeWidth={1.7} />
          </button>
          {selectedSticker ? (
            <div className="journal-sticker-toolbar">
              <button
                type="button"
                className="journal-sticker-icon"
                onClick={() => moveStickerLayer(selectedSticker.id, 1)}
                aria-label="上移一层"
                title="上移一层"
              >
                <ArrowUp size={16} strokeWidth={1.8} />
              </button>
              <button
                type="button"
                className="journal-sticker-icon"
                onClick={() => moveStickerLayer(selectedSticker.id, -1)}
                aria-label="下移一层"
                title="下移一层"
              >
                <ArrowDown size={16} strokeWidth={1.8} />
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

      {panelOpen ? (
        <div className="journal-material-panel">
          <div className="journal-material-head">
            <div className="journal-material-maintabs">
              <button
                type="button"
                className={`journal-material-maintab${panelMainTab === "material" ? " is-active" : ""}`}
                onClick={() => setPanelMainTab("material")}
              >
                贴素材
              </button>
              <button
                type="button"
                className={`journal-material-maintab${panelMainTab === "paper" ? " is-active" : ""}`}
                onClick={() => setPanelMainTab("paper")}
              >
                换纸张
              </button>
            </div>
            <button
              type="button"
              className="journal-material-close"
              onClick={() => setPanelOpen(false)}
              aria-label="收起面板"
            >
              <X size={16} />
            </button>
          </div>
          {panelMainTab === "material" ? (
            <>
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
                <button
                  type="button"
                  className={`journal-material-tab${materialCategory === "image" ? " is-active" : ""}`}
                  onClick={() => setMaterialCategory("image")}
                >
                  图片
                </button>
              </div>
              {materialCategory === "image" ? (
                <div className="journal-material-grid">
                  <button
                    type="button"
                    className="journal-material-item journal-material-pick-cell"
                    onClick={() => imageFileRef.current?.click()}
                    disabled={imageBusy}
                    aria-label="从相册选一张图"
                  >
                    <ImagePlus size={20} strokeWidth={1.7} />
                  </button>
                  {imageMaterials.map(mediaId => (
                    <span key={mediaId} className="journal-material-image-cell">
                      <button
                        type="button"
                        className="journal-material-item journal-material-image-item"
                        onClick={() => handleAddImageSticker(mediaId)}
                        aria-label="贴这张图"
                      >
                        {imageUrls[mediaId] ? (
                          <img src={imageUrls[mediaId]} alt="" draggable={false} />
                        ) : null}
                      </button>
                      <button
                        type="button"
                        className="journal-material-image-remove"
                        onClick={() => handleRemoveImageMaterial(mediaId)}
                        aria-label="从素材里拿掉这张图"
                      >
                        <X size={11} />
                      </button>
                    </span>
                  ))}
                  {imageMaterials.length === 0 ? (
                    <div className="journal-material-empty">还没有上传过图片，点左上角「+」从相册选一张。</div>
                  ) : null}
                </div>
              ) : (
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
              )}
            </>
          ) : (
            <>
              <div className="journal-material-tabs">
                <button
                  type="button"
                  className={`journal-material-tab${paperTab === "paper" ? " is-active" : ""}`}
                  onClick={() => setPaperTab("paper")}
                >
                  纸张
                </button>
                <button
                  type="button"
                  className={`journal-material-tab${paperTab === "layout" ? " is-active" : ""}`}
                  onClick={() => setPaperTab("layout")}
                >
                  版式
                </button>
              </div>
              {paperTab === "paper" ? (
                <div className="journal-paper-grid">
                  {JOURNAL_PAPERS.map(item => (
                    <button
                      key={item.id}
                      type="button"
                      className={`journal-paper-item${paper === item.id ? " is-active" : ""}`}
                      onClick={() => setPaper(item.id)}
                      aria-label={item.name}
                    >
                      <img src={journalPaperUrl(item.id)} alt="" draggable={false} />
                      <span>{item.name}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="journal-paper-grid">
                  {JOURNAL_TEMPLATES.map(item => (
                    <button
                      key={item.id}
                      type="button"
                      className={`journal-paper-item journal-template-item${template === item.id ? " is-active" : ""}`}
                      onClick={() => setTemplate(item.id)}
                      aria-label={item.name}
                    >
                      <span
                        className="journal-template-thumb"
                        style={{ backgroundImage: `url(${journalPaperUrl(paper)})` }}
                      >
                        {journalTemplateUrl(item.id) ? (
                          <img src={journalTemplateUrl(item.id) ?? undefined} alt="" draggable={false} />
                        ) : null}
                      </span>
                      <span>{item.name}</span>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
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
