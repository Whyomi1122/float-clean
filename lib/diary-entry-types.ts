export type DiaryEntryTrigger = "manual" | "timer";

/** 手记作者：不填按 character 归一化（旧手记全是 TA 写的）。 */
export type DiaryEntryAuthor = "user" | "character";

/** 我的手的记统一挂在 "user" 这个虚拟角色 id 下，不参与任何角色注入。 */
export const USER_DIARY_OWNER_ID = "user";

export type DiaryEntryTodoItem = {
  text: string;
  done: boolean;
};

export type DiaryEntryBlock =
  | { type: "paragraph"; text: string }
  | { type: "quote"; text: string }
  | { type: "correction"; text: string; replacement?: string }
  | { type: "todo"; title?: string; items: DiaryEntryTodoItem[] }
  | { type: "image"; caption?: string; description: string; mediaId?: string }
  | { type: "video"; caption?: string; description?: string; mediaId: string };

export type DiaryEntry = {
  id: string;
  characterId: string;
  characterName: string;
  author?: DiaryEntryAuthor;
  title: string;
  dateLabel: string;
  mood: string;
  weather: string;
  tags: string[];
  body: string;
  blocks: DiaryEntryBlock[];
  trigger: DiaryEntryTrigger;
  createdAt: string;
  updatedAt: string;
};

export type DiaryEntryInput = {
  characterId: string;
  characterName: string;
  author?: DiaryEntryAuthor;
  title: string;
  dateLabel?: string;
  mood?: string;
  weather?: string;
  tags?: string[];
  body: string;
  blocks: DiaryEntryBlock[];
  trigger?: DiaryEntryTrigger;
};

export type DiaryEntryTimerSettings = {
  enabled: boolean;
  intervalHours: number;
  characterIds: string[];
  lastRunAtByCharacter: Record<string, string>;
};

export const DEFAULT_DIARY_ENTRY_TIMER_SETTINGS: DiaryEntryTimerSettings = {
  enabled: false,
  intervalHours: 24,
  characterIds: [],
  lastRunAtByCharacter: {},
};
