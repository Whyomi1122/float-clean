/**
 * 手记媒体库（图片 / 视频）。
 *
 * 手记记录本身只存 mediaId 引用（localStorage 不能放视频，图片也尽量不占记录体积），
 * 真正的文件放在浏览器 IndexedDB。纯本地、零费用。
 * 库名已登记在 lib/data-management/modules.ts，备份/恢复会一起带走。
 */
import { openIndexedDbAtLeast } from "./idb-open";

const DB_NAME = "ai_phone_diary_media_db_v1";
const DB_VERSION = 1;
const STORE_NAME = "media";

export const DIARY_MEDIA_DB_NAME = DB_NAME;

export type DiaryMediaKind = "image" | "video";

export type DiaryMediaRecord = {
  id: string;
  kind: DiaryMediaKind;
  mimeType: string;
  blob: Blob;
  createdAt: string;
};

function hasIndexedDb(): boolean {
  return typeof window !== "undefined" && typeof indexedDB !== "undefined";
}

function openDiaryMediaDb(): Promise<IDBDatabase> {
  return openIndexedDbAtLeast(DB_NAME, DB_VERSION, (db) => {
    if (!db.objectStoreNames.contains(STORE_NAME)) {
      db.createObjectStore(STORE_NAME, { keyPath: "id" });
    }
  });
}

function generateMediaId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `diary_media_${crypto.randomUUID()}`;
  }
  return `diary_media_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

/** 把一张图片或一段视频存进 IndexedDB，返回引用 id。 */
export async function saveDiaryMediaBlob(blob: Blob, kind: DiaryMediaKind): Promise<string> {
  if (!hasIndexedDb()) throw new Error("当前环境不支持本地媒体存储");
  const id = generateMediaId();
  const record: DiaryMediaRecord = {
    id,
    kind,
    mimeType: blob.type || (kind === "video" ? "video/mp4" : "image/jpeg"),
    blob,
    createdAt: new Date().toISOString(),
  };
  const db = await openDiaryMediaDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
  return id;
}

/** 读取一条媒体记录；不存在返回 null。 */
export async function loadDiaryMediaRecord(id: string): Promise<DiaryMediaRecord | null> {
  if (!id || !hasIndexedDb()) return null;
  const db = await openDiaryMediaDb();
  try {
    return await new Promise<DiaryMediaRecord | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve((req.result as DiaryMediaRecord | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

/** 删除一条媒体记录。 */
export async function deleteDiaryMediaRecord(id: string): Promise<void> {
  if (!id || !hasIndexedDb()) return;
  const db = await openDiaryMediaDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

const objectUrlCache = new Map<string, string>();
const objectUrlPending = new Map<string, Promise<string | null>>();

/** 取 mediaId 对应的可播放/可显示 objectURL（带缓存，避免重复读库）。 */
export async function getDiaryMediaObjectUrl(id: string): Promise<string | null> {
  if (!id || !hasIndexedDb()) return null;
  const cached = objectUrlCache.get(id);
  if (cached) return cached;
  const pending = objectUrlPending.get(id);
  if (pending) return pending;
  const task = (async () => {
    try {
      const record = await loadDiaryMediaRecord(id);
      if (!record) return null;
      const url = URL.createObjectURL(record.blob);
      objectUrlCache.set(id, url);
      return url;
    } catch {
      return null;
    } finally {
      objectUrlPending.delete(id);
    }
  })();
  objectUrlPending.set(id, task);
  return task;
}

/** 释放一个 mediaId 的 objectURL 缓存（删除条目时调用）。 */
export function revokeDiaryMediaObjectUrl(id: string): void {
  const url = objectUrlCache.get(id);
  if (url) {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // ignore
    }
    objectUrlCache.delete(id);
  }
}

/** 从块列表里收集所有媒体引用（删除手记时用于清理）。 */
export function collectDiaryMediaIds(blocks: Array<{ type: string; mediaId?: string }>): string[] {
  return Array.from(new Set(blocks
    .map(block => (block.type === "image" || block.type === "video" ? block.mediaId : undefined))
    .filter((id): id is string => Boolean(id))));
}