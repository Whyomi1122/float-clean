/**
 * 手账纸面（特种纸底纹 + 内页版式线稿）。
 *
 * 纸面 = 一张特种纸底图（public/journal-papers/*.jpg，底图是 A5 比例 148:210，展示时按 21:40 cover 裁切铺满）
 *      + 可选的版式线稿（public/journal-papers/templates/*.png，透明底，
 *        叠在纸上用正片叠底显示，所以墨线是「印」在纸上的）。
 * 以后加纸只要往目录里放图 + 在下面清单里加一行，不用改界面。
 */

export type JournalPaper = {
  id: string;
  name: string;
  file: string;
};

export const JOURNAL_PAPERS: JournalPaper[] = [
  { id: "snow", name: "雪花纸", file: "paper-snow.jpg" },
  { id: "sand", name: "砂点纸", file: "paper-sand.jpg" },
  { id: "cotton", name: "棉絮纸", file: "paper-cotton.jpg" },
  { id: "flower", name: "花草纸", file: "paper-flower.jpg" },
  { id: "earth", name: "大地纸", file: "paper-earth.jpg" },
  { id: "waterfall", name: "落水纸", file: "paper-waterfall.jpg" },
  { id: "linen-blue", name: "纹理纸 · 雾霾蓝", file: "paper-linen-blue.jpg" },
  { id: "linen-sage", name: "纹理纸 · 鼠尾草绿", file: "paper-linen-sage.jpg" },
  { id: "linen-pink", name: "纹理纸 · 樱粉灰", file: "paper-linen-pink.jpg" },
  { id: "linen-lilac", name: "纹理纸 · 雾紫灰", file: "paper-linen-lilac.jpg" },
];

export const DEFAULT_JOURNAL_PAPER_ID = "snow";
export const DEFAULT_JOURNAL_TEMPLATE_ID = "blank";

export type JournalTemplate = {
  id: string;
  name: string;
  file: string | null;
};

export const JOURNAL_TEMPLATES: JournalTemplate[] = [
  { id: "blank", name: "空白", file: null },
  { id: "daily-1-2", name: "两日一页 · DAY 1-2", file: "templates/daily-1-2.png" },
  { id: "daily-3-4", name: "两日一页 · DAY 3-4", file: "templates/daily-3-4.png" },
  { id: "year-2027", name: "2027 年历", file: "templates/year-2027.png" },
];

const PAPER_BASE = "/journal-papers/";

export function findJournalPaper(id: string | null | undefined): JournalPaper {
  return JOURNAL_PAPERS.find(paper => paper.id === id) ?? JOURNAL_PAPERS[0];
}

export function journalPaperUrl(id: string | null | undefined): string {
  return `${PAPER_BASE}${findJournalPaper(id).file}`;
}

export function journalTemplateUrl(id: string | null | undefined): string | null {
  const template = JOURNAL_TEMPLATES.find(item => item.id === id);
  if (!template || !template.file) return null;
  return `${PAPER_BASE}${template.file}`;
}

export function journalCoverUrl(): string {
  return `${PAPER_BASE}cover.jpg`;
}
