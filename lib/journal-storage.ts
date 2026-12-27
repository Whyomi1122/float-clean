/**
 * 手账本（我们自己的手账玩法，与「我的手记」完全独立的两套数据）。
 *
 * 一本本子 = 一叠按书写顺序排列的纸页；没有日期标题、没有月份整理，
 * 想写就写。记录本体只存 mediaId 引用，图片文件放 IndexedDB（diary-media-storage）。
 * 纯本地、零费用。
 */
import { kvGet, kvRemove, kvSet, registerKvMigration } from "./kv-db";
import { DEFAULT_JOURNAL_PAPER_ID, DEFAULT_JOURNAL_TEMPLATE_ID } from "./journal-papers";
import {
  deleteDiaryMediaRecord,
  revokeDiaryMediaObjectUrl,
  saveDiaryMediaBlob,
} from "./diary-media-storage";

const JOURNAL_KEY = "ai_phone_journal_v1";
/** 单条记录里最多页数（防失控，正常用远到不了）。 */
const MAX_PAGES = 500;
/** 单页图片数量上限。 */
const MAX_IMAGES_PER_PAGE = 9;
/** 单页贴纸数量上限（防失控，正常用远到不了）。 */
const MAX_STICKERS_PER_PAGE = 60;
const MAX_TEXT_LENGTH = 6000;

registerKvMigration(JOURNAL_KEY);

export type JournalPageImage = {
  mediaId: string;
};

/**
 * 贴在纸页上的素材（贴放编辑器）。
 * x / y 是贴纸中心相对纸页宽高的比例（0~1），w 是贴纸宽度相对纸页宽度的比例，
 * rot 是旋转角度（度）。数组顺序就是图层顺序（后面的盖住前面的）。
 */
export type JournalPageSticker = {
  id: string;
  materialId: string;
  /** 相册图素材（-207）：以 mediaId（IndexedDB 媒体引用）当素材，materialId 留空。 */
  mediaId?: string;
  x: number;
  y: number;
  w: number;
  rot: number;
};

export type JournalPage = {
  id: string;
  text: string;
  images: JournalPageImage[];
  stickers: JournalPageSticker[];
  /** 纸面：特种纸底纹 id（lib/journal-papers.ts）。老页没有这个字段 → 读出来按雪花纸。 */
  paper: string;
  /** 内页版式线稿 id（blank / daily-1-2 / daily-3-4 / year-2027）。 */
  template: string;
  createdAt: string;
  updatedAt: string;
};

export type JournalBook = {
  pages: JournalPage[];
};

function generateId(prefix: string): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return `${prefix}_${crypto.randomUUID()}`;
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function cleanText(value: unknown, maxLength: number): string {
  return String(value ?? "")
    .replace(/\u0000/g, "")
    .slice(0, maxLength);
}

function normalizePage(raw: unknown): JournalPage | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  const id = cleanText(record.id, 120).trim();
  if (!id) return null;
  const createdAt = typeof record.createdAt === "string"
    ? record.createdAt
    : typeof record.created_at === "string"
      ? record.created_at
      : new Date().toISOString();
  const updatedAt = typeof record.updatedAt === "string"
    ? record.updatedAt
    : typeof record.updated_at === "string"
      ? record.updated_at
      : createdAt;
  const text = cleanText(record.text ?? record.content ?? record.body, MAX_TEXT_LENGTH)
    .replace(/\r\n?/g, "\n");
  const imagesRaw = Array.isArray(record.images) ? record.images : [];
  const images = imagesRaw
    .map((item): JournalPageImage | null => {
      if (typeof item === "string") {
        const mediaId = item.trim();
        return mediaId ? { mediaId } : null;
      }
      if (!item || typeof item !== "object") return null;
      const mediaRecord = item as Record<string, unknown>;
      const mediaId = cleanText(mediaRecord.mediaId ?? mediaRecord.media_id, 120).trim();
      return mediaId ? { mediaId } : null;
    })
    .filter((image): image is JournalPageImage => Boolean(image))
    .slice(0, MAX_IMAGES_PER_PAGE);
  const stickersRaw = Array.isArray(record.stickers) ? record.stickers : [];
  const stickers = stickersRaw
    .map((item): JournalPageSticker | null => {
      if (!item || typeof item !== "object") return null;
      const sticker = item as Record<string, unknown>;
      const materialId = cleanText(sticker.materialId ?? sticker.material_id, 120).trim();
      // 相册图素材（-207）以 mediaId 引用：materialId 为空也认。
      const mediaId = cleanText(sticker.mediaId ?? sticker.media_id, 120).trim();
      if (!materialId && !mediaId) return null;
      const num = (value: unknown, fallback: number) => {
        const n = Number(value);
        return Number.isFinite(n) ? n : fallback;
      };
      const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
      return {
        id: cleanText(sticker.id, 120).trim() || generateId("sticker"),
        materialId,
        ...(mediaId ? { mediaId } : {}),
        x: clamp(num(sticker.x, 0.5), 0, 1),
        y: clamp(num(sticker.y, 0.5), 0, 1),
        w: clamp(num(sticker.w, 0.3), 0.05, 1),
        rot: clamp(num(sticker.rot, 0), -180, 180),
      };
    })
    .filter((sticker): sticker is JournalPageSticker => Boolean(sticker))
    .slice(0, MAX_STICKERS_PER_PAGE);
  const paper = cleanText(record.paper, 60).trim() || DEFAULT_JOURNAL_PAPER_ID;
  const template = cleanText(record.template, 60).trim() || DEFAULT_JOURNAL_TEMPLATE_ID;
  return { id, text, images, stickers, paper, template, createdAt, updatedAt };
}

function normalizeBook(raw: unknown): JournalBook {
  const pages = Array.isArray(raw)
    ? raw
    : raw && typeof raw === "object" && Array.isArray((raw as Record<string, unknown>).pages)
      ? (raw as Record<string, unknown>).pages
      : [];
  return {
    pages: (pages as unknown[])
      .map(normalizePage)
      .filter((page): page is JournalPage => Boolean(page))
      .slice(0, MAX_PAGES),
  };
}

export function loadJournalBook(): JournalBook {
  if (typeof window === "undefined") return { pages: [] };
  try {
    const raw = kvGet(JOURNAL_KEY);
    if (!raw) return { pages: [] };
    return normalizeBook(JSON.parse(raw));
  } catch {
    return { pages: [] };
  }
}

export function saveJournalBook(book: JournalBook): void {
  if (typeof window === "undefined") return;
  const pages = book.pages
    .map(normalizePage)
    .filter((page): page is JournalPage => Boolean(page))
    .slice(0, MAX_PAGES);
  if (pages.length === 0) {
    kvRemove(JOURNAL_KEY);
    return;
  }
  kvSet(JOURNAL_KEY, JSON.stringify({ pages }));
}

/** 新建一页空白页，追加到本子末尾，返回新页。 */
export function createJournalPage(): JournalPage {
  const now = new Date().toISOString();
  const page: JournalPage = {
    id: generateId("journal_page"),
    text: "",
    images: [],
    stickers: [],
    paper: DEFAULT_JOURNAL_PAPER_ID,
    template: DEFAULT_JOURNAL_TEMPLATE_ID,
    createdAt: now,
    updatedAt: now,
  };
  const book = loadJournalBook();
  saveJournalBook({ pages: [...book.pages, page] });
  return page;
}

/** 更新一页内容（文本/图片引用），保留 id 与 createdAt。 */
export function updateJournalPage(
  id: string,
  patch: {
    text?: string;
    images?: JournalPageImage[];
    stickers?: JournalPageSticker[];
    paper?: string;
    template?: string;
  },
): JournalPage | null {
  if (!id) return null;
  const book = loadJournalBook();
  const existing = book.pages.find(page => page.id === id);
  if (!existing) return null;
  const next: JournalPage = {
    ...existing,
    text: patch.text !== undefined
      ? cleanText(patch.text, MAX_TEXT_LENGTH).replace(/\r\n?/g, "\n")
      : existing.text,
    images: patch.images !== undefined
      ? patch.images
        .map(image => ({ mediaId: cleanText(image.mediaId, 120).trim() }))
        .filter(image => image.mediaId)
        .slice(0, MAX_IMAGES_PER_PAGE)
      : existing.images,
    stickers: patch.stickers !== undefined
      ? patch.stickers
        .map(sticker => {
          const materialId = cleanText(sticker.materialId, 120).trim();
          const mediaId = cleanText(sticker.mediaId, 120).trim();
          if (!materialId && !mediaId) return null;
          const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
          const num = (value: unknown, fallback: number) => {
            const n = Number(value);
            return Number.isFinite(n) ? n : fallback;
          };
          return {
            id: cleanText(sticker.id, 120).trim() || generateId("sticker"),
            materialId,
            ...(mediaId ? { mediaId } : {}),
            x: clamp(num(sticker.x, 0.5), 0, 1),
            y: clamp(num(sticker.y, 0.5), 0, 1),
            w: clamp(num(sticker.w, 0.3), 0.05, 1),
            rot: clamp(num(sticker.rot, 0), -180, 180),
          };
        })
        .filter((sticker): sticker is JournalPageSticker => Boolean(sticker))
        .slice(0, MAX_STICKERS_PER_PAGE)
      : existing.stickers,
    paper: patch.paper !== undefined
      ? (cleanText(patch.paper, 60).trim() || DEFAULT_JOURNAL_PAPER_ID)
      : existing.paper,
    template: patch.template !== undefined
      ? (cleanText(patch.template, 60).trim() || DEFAULT_JOURNAL_TEMPLATE_ID)
      : existing.template,
    updatedAt: new Date().toISOString(),
  };
  saveJournalBook({ pages: book.pages.map(page => (page.id === id ? next : page)) });
  return next;
}

/** 删除一页，并清掉它引用的图片媒体文件。 */
export function deleteJournalPage(id: string): void {
  if (!id) return;
  const book = loadJournalBook();
  const existing = book.pages.find(page => page.id === id);
  if (!existing) return;
  saveJournalBook({ pages: book.pages.filter(page => page.id !== id) });
  for (const image of existing.images) {
    revokeDiaryMediaObjectUrl(image.mediaId);
    void deleteDiaryMediaRecord(image.mediaId);
  }
}

/** 把一张图片文件存进 IndexedDB，返回引用 mediaId（与手记媒体同一套库）。 */
export async function saveJournalImageBlob(blob: Blob): Promise<string> {
  return saveDiaryMediaBlob(blob, "image");
}
