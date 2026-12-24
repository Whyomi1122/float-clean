/**
 * 手账素材库（贴放编辑器用的贴纸素材）。
 *
 * 素材图片放 public/journal-materials/，清单是同目录的 manifest.json。
 * 以后加素材只要往目录里放图 + 在清单里加一行，不用改代码。
 */

export type JournalMaterialCategory = "tape" | "note" | "label" | "sticker";

export type JournalMaterial = {
  id: string;
  name: string;
  category: JournalMaterialCategory;
  file: string;
  width: number;
  height: number;
};

export const JOURNAL_MATERIAL_CATEGORIES: { key: JournalMaterialCategory; label: string }[] = [
  { key: "tape", label: "胶带" },
  { key: "note", label: "便签" },
  { key: "label", label: "索引贴" },
  { key: "sticker", label: "小贴纸" },
];

const VALID_CATEGORIES: JournalMaterialCategory[] = ["tape", "note", "label", "sticker"];

export function journalMaterialUrl(material: JournalMaterial): string {
  return `/journal-materials/${material.file}`;
}

let cache: JournalMaterial[] | null = null;
let pending: Promise<JournalMaterial[]> | null = null;

/** 读取素材清单（模块级缓存，只拉一次）。 */
export function loadJournalMaterials(): Promise<JournalMaterial[]> {
  if (cache) return Promise.resolve(cache);
  if (pending) return pending;
  pending = fetch("/journal-materials/manifest.json")
    .then(res => (res.ok ? res.json() : { items: [] }))
    .then((data: unknown) => {
      const rawItems = data && typeof data === "object" && Array.isArray((data as { items?: unknown }).items)
        ? ((data as { items: unknown[] }).items)
        : [];
      const list: JournalMaterial[] = [];
      for (const raw of rawItems) {
        if (!raw || typeof raw !== "object") continue;
        const item = raw as Record<string, unknown>;
        const id = String(item.id ?? "").trim();
        const file = String(item.file ?? "").trim();
        const category = String(item.category ?? "") as JournalMaterialCategory;
        if (!id || !file || !VALID_CATEGORIES.includes(category)) continue;
        list.push({
          id,
          name: String(item.name ?? id),
          category,
          file,
          width: Number(item.width) || 1,
          height: Number(item.height) || 1,
        });
      }
      cache = list;
      return list;
    })
    .catch(() => [])
    .finally(() => {
      pending = null;
    });
  return pending;
}
