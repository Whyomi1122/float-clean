// components/board-studio/stage.tsx —— 证据板：固定 1000×640，卡片尺寸由纸种推导，线只连纸不写字

"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { PaperSheet } from "@/components/paper-studio/paper-sheet";
import "@/components/paper-studio/paper-studio.css";
// 2026-12-24：板面自己的样式表。以前只有电脑制版台（board-studio.tsx）import 了这份，
// 手机端案件 App 直接用 BoardStage 却没加载 → 手机上板面是裸 DOM（列头竖堆、卡片乱叠）。
import "./board-studio.css";
import { createPaperDoc } from "@/lib/paper-studio/presets";
import type { PaperDoc, PaperNote } from "@/lib/paper-studio/types";
import { CASES } from "@/lib/case-engine/cases";
import { boardColor, boardInk, lineColor, paperColor, PHONE_SCENE_SRC, pinColor, SCENE_SRC, type BoardDesign } from "@/lib/board-design";
import { LABEL_BG, LABEL_COLOR_OF, LABEL_INK, clamp, type BoardLine } from "@/lib/case-engine/board-lines";
import type { CaseIdentity } from "@/lib/case-engine/types";
import { applyPaperEdits, markUnsealed, overrideKey, readBoardState, readOverrides, readPaperEdits, readUnsealed, withSeedEdits, withSeedOverrides, writeBoardState, writeHandoff, writePaperEdits, type BoardStickyState, type PaperDocEdit, type PaperEdits, type PaperOverrides } from "@/lib/board-studio/paper-edit";
import type { PhoneLayout } from "@/lib/board-studio/phone-layout";
import { phonePaperOf } from "@/lib/board-studio/phone-layout";
import { paperCardSize } from "@/lib/board-studio/paper-card-size";
import { loadCharacters } from "@/lib/character-storage";
import { draftNoteWithAi, hasNoteAi } from "@/lib/board-studio/note-ai";

/** 板子尺寸 */
const W = 1000;
const H = 640;
const COL_X: Record<CaseIdentity, number> = { wolinyu: 16, pi: 264, kim: 512 };
const SHARED_X = 762;
const SLOT_Y: Record<string, number> = { intake: 44, reading: 228, conclusion: 424 };
const NAMES: Record<CaseIdentity | "you", string> = { you: "我", wolinyu: "我", pi: "皮韩宇", kim: "金成帝" };
/** 注释卡上显示的全名（跟 NAMES 区分：板面卡片左下角那是持有人，这里是人名） */
const FULL_NAME: Record<CaseIdentity | "you", string> = { you: "岳霖玉", wolinyu: "岳霖玉", pi: "皮韩宇", kim: "金成帝" };

/** 不同纸种的尺寸（宽分档，高 = 宽 × 比例） */
const SIZE_BY_KIND: Record<string, { w: number; ratio: number }> = {
    photo: { w: 104, ratio: 0.78 },
    general_sticky: { w: 88, ratio: 1 },
    general_clipping: { w: 96, ratio: 1.2 },
    general_id: { w: 96, ratio: 1.24 },
    general_note: { w: 100, ratio: 1.32 },
    table: { w: 108, ratio: 1.3 },
};
const DEFAULT_SIZE = { w: 100, ratio: 1.414 };

/**
 * 板子在舞台上实际的缩放与左上角位置（屏幕像素）。
 * 电脑端照旧：贴左上角（0,0）、只按 scale 缩。
 * 手机端：整块板按「板子占屏宽」缩好后居中；比舞台高的部分上下裁掉——
 * 裁哪一段由 topFrac 定（0 = 贴顶看板子上沿，1 = 贴底，0.5 / 不填 = 上下居中）。
 * 2026-12-26 用户定：手机端不再接双指放大 / 拖动（呈现窗口固定），所以没有 zoom / pan 了；
 * 2026-12-27 用户定：上下位置由制版台「手机端预览」里拖出来存进 phone-layout（boardTop），手机端照摆。
 */
function boardViewOf(
    scale: number,
    stage: { w: number; h: number },
    mobile?: boolean,
    topFrac?: number,
): { s: number; x: number; y: number } {
    const s = scale;
    if (!mobile) return { s, x: 0, y: 0 };
    const cw = W * s;
    const ch = H * s;
    const x = (stage.w - cw) / 2;
    // 板子比舞台高多少（板面单位）；板子不比舞台高就没什么可挪的，照旧居中
    const visH = s > 0 ? stage.h / s : H;
    const maxTop = Math.max(0, H - visH);
    if (typeof topFrac !== "number" || !Number.isFinite(topFrac) || maxTop <= 0) {
        return { s, x, y: (stage.h - ch) / 2 };
    }
    const top = Math.min(maxTop, Math.max(0, topFrac * maxTop));
    return { s, x, y: -top * s };
}

type Slot = "intake" | "reading" | "conclusion";

export interface StageCard {
    key: string;
    evidenceId: string;
    title: string;
    owner: CaseIdentity;
    slot: Slot;
    x: number;
    y: number;
    pinned?: boolean;
}

const INITIAL: Array<{ ev: string; title: string; owner: CaseIdentity; slot: Slot }> = [
    { ev: "E-02", title: "首尔铜雀警察署 讯问笔录（节选）", owner: "wolinyu", slot: "reading" },
    { ev: "E-02", title: "首尔铜雀警察署 讯问笔录（节选）", owner: "kim", slot: "conclusion" },
    { ev: "E-01", title: "CCTV 节选帧 23:41:12", owner: "wolinyu", slot: "reading" },
    { ev: "E-04", title: "吴世理诊断书", owner: "wolinyu", slot: "intake" },
    { ev: "E-06", title: "讯问在场人员记录", owner: "wolinyu", slot: "conclusion" },
    { ev: "F-01", title: "2024 年商铺纠纷记录", owner: "wolinyu", slot: "conclusion" },
    { ev: "F-02", title: "30 米外目击者陈述", owner: "wolinyu", slot: "reading" },
    { ev: "E-01", title: "CCTV 节选帧 23:41:12", owner: "pi", slot: "reading" },
    { ev: "E-03", title: "第一次讯问录像", owner: "pi", slot: "reading" },
    { ev: "E-05", title: "吴世理写字板照片", owner: "pi", slot: "conclusion" },
    { ev: "E-01", title: "CCTV 节选帧 23:41:12", owner: "kim", slot: "reading" },
    { ev: "E-06", title: "讯问在场人员记录", owner: "kim", slot: "reading" },
    { ev: "E-05", title: "吴世理写字板照片", owner: "kim", slot: "intake" },
];

/** 真材料从案件包取 */
const CASE = CASES[0];
const EV_BY_ID: Record<string, (typeof CASE.evidence)[number]> = {};
for (const ev of CASE.evidence) EV_BY_ID[ev.id] = ev;

/** 便利贴＝制版台的便利贴：同一份纸数据，只换文字（直接贴在板上，和夹在材料里的批注不是一个东西） */
const STICKY_DOC = createPaperDoc("general_sticky");
function stickyDoc(text: string): PaperDoc {
    return {
        ...STICKY_DOC,
        blocks: text
            .split("\n")
            .map((line) => line.trim())
            .filter(Boolean)
            .map((line) => ({ type: "p" as const, text: line })),
    };
}

/** 取某个人手里那份原件：先看本机改过的（覆盖层），再退回案件包里的那份 */
function paperFor(evidenceId: string, owner: CaseIdentity, overrides: PaperOverrides = {}): PaperDoc | undefined {
    const local = overrides[overrideKey(evidenceId, owner)];
    if (local) return local;
    const ev = EV_BY_ID[evidenceId];
    return ev?.paperByOwner?.[owner] ?? ev?.paper;
}

/**
 * 图片类共识：几份纸按内容对齐合并——相同的项合成一份，不同的项逐条按来源标注；
 * 签名栏例外：不同的签名各留一格并排（不标来源），相同的只留一格。
 */
function mergePictureDocs(items: Array<{ owner: CaseIdentity; doc: PaperDoc }>): PaperDoc | null {
    if (!items.length) return null;
    const base = items[0].doc;
    const tag = (owner: CaseIdentity) => `【${NAMES[owner]}持有】`;
    const allSame = (vals: string[]) => vals.every((v) => v === vals[0]);

    const meta: PaperDoc["meta"] = [];
    const metaKeys: string[] = [];
    for (const it of items) for (const line of it.doc.meta) if (!metaKeys.includes(line.k)) metaKeys.push(line.k);
    for (const k of metaKeys) {
        const lines = items.map((it) => it.doc.meta.find((line) => line.k === k));
        const first = lines.find(Boolean);
        if (!first) continue;
        const vals = lines.map((line) => line?.v ?? "");
        meta.push({
            ...first,
            v: allSame(vals)
                ? vals[0]
                : lines
                      .map((line, i) => (line ? `${tag(items[i].owner)}${line.v}` : ""))
                      .filter(Boolean)
                      .join("　"),
        });
    }

    const blocks: PaperDoc["blocks"] = [];
    const maxBlocks = Math.max(...items.map((it) => it.doc.blocks.length));
    for (let i = 0; i < maxBlocks; i++) {
        const parts = items.map((it) => it.doc.blocks[i]);
        const vals = parts.map((b) => (b ? `${b.type}\u0001${b.text}\u0001${b.sub ?? ""}` : ""));
        const first = parts.find(Boolean);
        if (!first) continue;
        if (allSame(vals) && vals[0]) {
            blocks.push(first);
            continue;
        }
        parts.forEach((b, i2) => {
            if (b) blocks.push({ type: "p", text: `${tag(items[i2].owner)}${b.text}` });
        });
    }

    const signs: PaperDoc["signs"] = [];
    const signKeys: string[] = [];
    for (const it of items) for (const s of it.doc.signs) if (!signKeys.includes(s.k)) signKeys.push(s.k);
    for (const k of signKeys) {
        const entries = items.map((it) => it.doc.signs.find((s) => s.k === k));
        const seen = new Set<string>();
        let firstSlot = true;
        for (const s of entries) {
            if (!s) continue;
            const sig = JSON.stringify([s.v, s.style ?? "", s.font ?? "", s.kSub ?? ""]);
            if (seen.has(sig)) continue;
            seen.add(sig);
            signs.push(firstSlot ? s : { ...s, k: "", kSub: undefined });
            firstSlot = false;
        }
    }

    return { ...base, meta, blocks, signs };
}

/** 这张卡是哪种纸（改过纸种就跟着变）；手机端按纸种配尺寸要用它 */
function cardKind(evidenceId: string, owner?: CaseIdentity, overrides: PaperOverrides = {}): string | undefined {
    return owner ? paperFor(evidenceId, owner, overrides)?.kind : EV_BY_ID[evidenceId]?.paper?.kind;
}

/** 卡片尺寸由纸种推导；给了人就看这个人手里那张（改过纸种，尺寸跟着变） */
function cardSize(evidenceId: string, owner?: CaseIdentity, overrides: PaperOverrides = {}): { w: number; h: number } {
    return paperCardSize(cardKind(evidenceId, owner, overrides));
}

/** 钉子位置（纸的右上角内侧） */
function pinPos(c: { x: number; y: number }, s: { w: number }) {
    return { x: c.x + s.w - 12, y: c.y + 12 };
}

function buildCards(): StageCard[] {
    const counters: Record<string, number> = {};
    return INITIAL.map((it) => {
        const k = `${it.owner}:${it.slot}`;
        const n = counters[k] ?? 0;
        counters[k] = n + 1;
        return {
            key: `${it.owner}:${it.ev}`,
            evidenceId: it.ev,
            title: it.title,
            owner: it.owner,
            slot: it.slot,
            x: COL_X[it.owner] + n * 10,
            y: SLOT_Y[it.slot] + n * 14,
        };
    });
}

const INITIAL_LINES: BoardLine[] = [
    { id: "auto:E-01", kind: "auto", members: ["wolinyu:E-01", "pi:E-01", "kim:E-01"] },
    { id: "m1", kind: "manual", members: ["pi:E-05", "kim:E-05"] },
];

type Menu =
    | { kind: "line"; id: string; x: number; y: number }
    | { kind: "sticky"; id: string; x: number; y: number }
    | { kind: "board"; x: number; y: number };

/** 整理：把板上所有卡（含手动拖过的）放回默认槽位排列，并清掉 pinned；不动 slot（拆封状态） */
function organizeCards(prev: StageCard[]): StageCard[] {
    const base = buildCards();
    const pos: Record<string, { x: number; y: number }> = {};
    for (const c of base) pos[c.key] = { x: c.x, y: c.y };
    return prev.map((c) => (pos[c.key] ? { ...c, x: pos[c.key].x, y: pos[c.key].y, pinned: false } : c));
}

/** 纸的歪向：同样 2.2° 幅度，按卡片序号左右交错，不要一张板全往一边倒 */
function tiltOf(index: number, tilt: number): number {
    return index % 2 === 0 ? tilt : -tilt;
}

/** 监控截图不能划选（纯画面）。现场照片上的字是手写盖上去的真文字，2026-12-23 起可划选/注释 */
function isTextKind(kind: string): boolean {
    return kind !== "cctv_frame";
}

/** 图片类的纸（现场照片 / 监控截图）：纸的宽高由画面决定，手机阅读层要整张看得见 */
function isImageKind(kind: string): boolean {
    return kind === "photo" || kind === "cctv_frame";
}

/** 划选范围：单段时 index…start..end；跨段时再带末段下标与末段里的终点（起段 end 收到段尾） */
type SpanPick = { index: number; start: number; end: number; toIndex?: number; toEnd?: number };

/** 划选范围拼成引用的字：单段就是原样那截，跨段时段间用「……」接上 */
function pickQuoteOf(doc: PaperDoc, pick: SpanPick): string {
    const b0 = doc.blocks[pick.index];
    if (!b0) return "";
    if (pick.toIndex === undefined || pick.toIndex <= pick.index) return b0.text.slice(pick.start, pick.end).trim();
    const parts: string[] = [];
    const head = b0.text.slice(pick.start).trim();
    if (head) parts.push(head);
    for (let i = pick.index + 1; i < pick.toIndex; i += 1) {
        const t = doc.blocks[i]?.text?.trim();
        if (t) parts.push(t);
    }
    const tail = (doc.blocks[pick.toIndex]?.text ?? "").slice(0, pick.toEnd ?? 0).trim();
    if (tail) parts.push(tail);
    return parts.join(" …… ");
}

/** 划选范围盖到的整段原文（逐段换行）：给 AI 补注当上下文用 */
function pickParagraphOf(doc: PaperDoc, pick: SpanPick): string {
    const to = pick.toIndex ?? pick.index;
    const parts: string[] = [];
    for (let i = pick.index; i <= to; i += 1) {
        const t = doc.blocks[i]?.text?.trim();
        if (t) parts.push(t);
    }
    return parts.join("\n");
}

/** 便条→划选范围：跨段便条靠 endBlock/endOffset 还原（起段 end 收到段尾） */
function notePickOf(doc: PaperDoc, bi: number, n: PaperNote): SpanPick {
    if (n.endBlock !== undefined) {
        return {
            index: bi,
            start: n.start,
            end: doc.blocks[bi]?.text.length ?? n.end,
            toIndex: n.endBlock,
            toEnd: n.endOffset ?? 0,
        };
    }
    return { index: bi, start: n.start, end: n.end };
}

/** 把某次改动合进「按段存」的编辑记录：只存与底稿不同的字段，全部改回底稿就删掉该段记录 */
function mergeBlockEdit(
    prev: PaperEdits,
    key: string,
    base: PaperDoc,
    cur: PaperDoc,
    next: PaperDoc,
    index: number,
): PaperEdits {
    const docEdit: PaperDocEdit = { ...(prev[key] ?? {}) };
    const b = next.blocks[index];
    const orig = base.blocks[index];
    const curB = cur.blocks[index];
    const be = { ...(docEdit[String(index)] ?? {}) };
    if (b.source !== orig.source) be.source = b.source ?? null;
    else if (curB.source !== orig.source) be.source = null;
    else delete be.source;
    // 如果 spans/notes 底稿自带（比如预置的），就与底稿比；否则跟当前已存的比
    if (JSON.stringify(b.spans ?? []) !== JSON.stringify(orig.spans ?? [])) be.spans = b.spans ?? [];
    else delete be.spans;
    if (JSON.stringify(b.notes ?? []) !== JSON.stringify(orig.notes ?? [])) be.notes = b.notes ?? [];
    else delete be.notes;
    if (Object.keys(be).length) docEdit[String(index)] = be;
    else delete docEdit[String(index)];
    const out = { ...prev };
    if (Object.keys(docEdit).length) out[key] = docEdit;
    else delete out[key];
    return out;
}

export function BoardStage(props: {
    design: BoardDesign;
    mobile?: boolean;
    phone?: PhoneLayout;
    /** 制版台「手机端预览」专用：允许在预览里按住空白上下拖，改板子的上下位置（手机端只读，不传这个） */
    phoneEdit?: boolean;
    /** 拖出来的上下位置（0 = 贴顶，1 = 贴底）交回给制版台存进 phone-layout.boardTop */
    onPhoneTop?: (frac: number) => void;
}) {
    const { design, mobile, phone, phoneEdit } = props;
    /**
     * 手机端尺寸（只在 mobile 且传了 phone 时生效）：板宽占屏比 / 纸宽 / 纸高 / 字放大。
     * 没传就是老样子（整板缩进一屏、纸和电脑端一样大）——电脑端、以及手机端还没接这套时都不受影响。
     */
    const PL = mobile && phone ? phone : null;
    /** 手机端某个纸种的纸尺寸（纸宽 / 纸高 / 字大小）；没接这套 = 原样 1 */
    const phoneSizeOfKind = (kind?: string) => (PL ? phonePaperOf(PL, kind) : { paperW: 1, paperH: 1, fontScale: 1 });
    const [cards, setCards] = useState<StageCard[]>(buildCards);
    /** 挂载后恢复：先读整体板面（卡位置/槽位/线/便利贴/共识），无数据时再退回旧的拆封表 */
    const restoredRef = useRef(false);
    /** 互通包导入板面布局后，本页要重读一次存档（+1 触发下面的恢复 effect 重跑） */
    const [restoreTick, setRestoreTick] = useState(0);
    useEffect(() => {
        const saved = readBoardState();
        if (saved) {
            // 只恢复当前仍存在的卡（按 key 对齐，防止老数据/卡表变更后失配）
            const byKey = new Map(saved.cards.map((c) => [c.key, c]));
            setCards((prev) =>
                prev.map((c) => {
                    const hit = byKey.get(c.key);
                    return hit ? { ...c, x: hit.x, y: hit.y, slot: hit.slot, pinned: !!hit.pinned } : c;
                }),
            );
            if (saved.stickies.length) setStickies(saved.stickies as BoardStickyState[]);
            else setStickies([]);
            setLines(saved.lines as BoardLine[]);
            setMerged(saved.merged);
            setConsPos(saved.consPos);
            setTakenLines(saved.takenLines as BoardLine[]);
        } else {
            const done = readUnsealed();
            if (done.length) setCards((prev) => prev.map((c) => (done.includes(c.key) ? { ...c, slot: "reading" as Slot } : c)));
        }
        // 恢复完成后再开口，写回 effect 才不会用默认值盖掉存档
        restoredRef.current = true;
    }, [restoreTick]);

    /** 挂载后恢复划线与注释（合并件与文字类原件共用一份） */
    useEffect(() => {
        const saved = readPaperEdits();
        if (Object.keys(saved).length) setPaperEdits(saved);
    }, []);

    /** 划选/注释改动后写回本机（防抖，不打断连续操作）；恢复那一次不写（补在 paperEdits 声明之后） */
    const [lines, setLines] = useState<BoardLine[]>(INITIAL_LINES);
    const [merged, setMerged] = useState<Record<string, boolean>>({});
    /** 便利贴：直接贴在板上，有作者、有坐标，跟纸和线都无关 */
    const [stickies, setStickies] = useState<Array<{ id: string; author: CaseIdentity | "you"; text: string; x: number; y: number; star?: boolean }>>([
        { id: "s1", author: "pi", text: "9 号出口的监控\n去问大厦管理处", x: 700, y: 520 },
    ]);
    /** 并入共识时收走的线，撤出时原样放回 */
    const [takenLines, setTakenLines] = useState<BoardLine[]>([]);
    const [dragSticky, setDragSticky] = useState<string | null>(null);
    /** 连线中：从哪张纸的钉子拖出来，当前指针在板上哪里 */
    const [linkDrag, setLinkDrag] = useState<{ fromKey: string; x: number; y: number } | null>(null);
    /** 共识带里每张纸被拖到的位置 */
    const [consPos, setConsPos] = useState<Record<string, { x: number; y: number }>>({});
    const [dragCons, setDragCons] = useState<string | null>(null);
    /** 共识合并：点开后先「处理中」，再出完整件（纯前端假处理，不调模型） */
    const [consReader, setConsReader] = useState<string | null>(null);
    const [mergePhase, setMergePhase] = useState<"processing" | "done">("processing");
    const [selCard, setSelCard] = useState<string | null>(null);
    const [reader, setReader] = useState<string | null>(null);
    const [menu, setMenu] = useState<Menu | null>(null);
    const [draft, setDraft] = useState("");
    /** 便利贴编辑时：是否标为重点（编辑弹层里的勾选） */
    const [starMark, setStarMark] = useState(false);
    /** 点未拆封的卡：先弹「拆封」确认（不可反悔，防误触）；存的是卡片 key */
    const [unsealPrompt, setUnsealPrompt] = useState<string | null>(null);
    const [scale, setScale] = useState(0.8);
    /** 舞台实际大小：手机端菜单按屏幕 1:1 画，要拿它贴边钳一下 */
    const [stageBox, setStageBox] = useState({ w: 0, h: 0 });
    /** 手机端图片类的纸（现场照片 / 监控截图）要整张看得见：按纸栏可用高度反推出来的宽度（px） */
    const [imgFitW, setImgFitW] = useState(0);
    const [dragKey, setDragKey] = useState<string | null>(null);
    /** 本机改过的纸：只存这台电脑的浏览器里，不进案件包 */
    const [overrides, setOverrides] = useState<PaperOverrides>({});
    /** 合并件里划中的一段字：块下标 + 字起点/终点 + 松手那个点；跨段再带末段下标与终点；null＝没选 */
    const [blockPick, setBlockPick] = useState<{
        index: number;
        start: number;
        end: number;
        /** 跨段划选：末段下标 + 末段里的终点（起段 end 收到段尾） */
        toIndex?: number;
        toEnd?: number;
        /** 工具条出现的位置：跟鼠标/手指松手那个点，不跟句子 */
        point: { x: number; y: number };
    } | null>(null);
    /** 划选与注释：上面存的是「对哪份纸改了哪几段」（本机长效保存），合并件与文字类原件共用 */
    /** key：合并件用证据 id，原件用卡片 key（`持有人:证据id`） */
    const [paperEdits, setPaperEdits] = useState<PaperEdits>({});
    /** 划选/注释改动后写回本机（防抖，不打断连续操作）；恢复那一次不写 */
    const editsRestoredRef = useRef(false);
    useEffect(() => {
        if (!editsRestoredRef.current) {
            editsRestoredRef.current = true;
            return;
        }
        const id = window.setTimeout(() => writePaperEdits(paperEdits), 120);
        return () => window.clearTimeout(id);
    }, [paperEdits]);
    /** 当前打开编辑器的纸：合并件或文字类原件；两个浮层不会同时开，共用一套编辑器状态 */
    const editRootKey: string | null = consReader ? consReader : reader;
    const editBaseDoc: PaperDoc | undefined = (() => {
        if (consReader) {
            const ev = EV_BY_ID[consReader];
            if (ev?.mergedPaper) return ev.mergedPaper;
            // 图片类共识（现场照片）：几份按内容对齐现算一份合并纸，和阅读层展示同一份（2026-12-27 起可划选/注释）
            const picDocs = cards
                .filter((c) => c.evidenceId === consReader)
                .map((c) => ({ owner: c.owner, doc: paperFor(c.evidenceId, c.owner, overrides) }))
                .filter((x): x is { owner: CaseIdentity; doc: PaperDoc } => !!x.doc);
            return mergePictureDocs(picDocs) ?? undefined;
        }
        if (reader) {
            // 用 cards.find 而不是 cardByKey（后者声明在后面，这里不能提前引用）
            const rc = cards.find((c) => c.key === reader);
            if (!rc) return undefined;
            const base = paperFor(rc.evidenceId, rc.owner, overrides);
            if (!base || !isTextKind(base.kind) || !base.blocks.length) return undefined;
            return base;
        }
        return undefined;
    })();
    /** 底稿叠上已存的划线/注释后的纸：渲染用这份（仓库自带那份垫在下面，本机改的优先） */
    const editDoc: PaperDoc | undefined = editBaseDoc ? applyPaperEdits(editBaseDoc, withSeedEdits(paperEdits)[editRootKey ?? ""]) : undefined;
    /** 选区工具条：归属变更 / 注释输入各自展开 */
    const [assignOpen, setAssignOpen] = useState(false);
    const [composeOpen, setComposeOpen] = useState(false);
    /** 2027-01-01 用户 图3：手机上写注释时软键盘把输入栏整块盖住（阅读层下半屏都被键盘压着）
     *  → 真机写注释时把输入栏改成贴在「可视区」最上面（跟着 visualViewport 走），键盘再高也盖不到。
     *  只在真机（mobile && !phoneEdit）生效：制版台手机预览没有键盘，照旧贴在选区下方。 */
    const [kbDock, setKbDock] = useState<{ top: number; left: number; width: number } | null>(null);
    /** 右侧注释栏里当前点中的那一条 */
    const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
    /** 注释输入框 */
    const [noteDraft, setNoteDraft] = useState("");
    /** 「AI 补一句」正在等回话（手动触发，一次只跑一条） */
    const [noteAiBusy, setNoteAiBusy] = useState(false);
    /** 打开注释框时探一次：有没有配辅助 API（没配就把按钮置灰） */
    const [noteAiOk, setNoteAiOk] = useState(true);
    /** 每次开注释框/取消都 +1：旧请求回来时对不上号就丢掉，别填进新框 */
    const noteAiSeq = useRef(0);
    /** 已存注释改字：点卡片正文那行变输入框，点空白/回车覆盖，Esc 放弃 */
    const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
    const [editNoteDraft, setEditNoteDraft] = useState("");
    /** 同一次编辑只提交一次（回车后输入框卸载还会补一个 blur） */
    const noteEditDoneRef = useRef(true);
    /** 改字时也喊 AI 补一句：一次只跑一条，旧请求回来对不上号就丢 */
    const [editNoteAiBusy, setEditNoteAiBusy] = useState(false);
    const editNoteAiSeq = useRef(0);
    /** 哪条注释在等「删」确认：点 × 后卡片上就地展开「删」，点别处空白就取消 */
    const [delConfirmId, setDelConfirmId] = useState<string | null>(null);
    /** 1994：删注释确认不再用「捕获阶段 pointerdown 一律取消」——那样点在「删」按钮上也会先被清掉（点了没反应）。
     *  改用：卡片 / 正文那行 / 整个注释栏的 onPointerDown 都点不穿地取消（见 Rail 的 onPointerDown 兜底），
     *  「删」按钮只管删。 */
    /** 编辑器容器（工具条与虚线都挂在这）：合并件与原件阅读层共用同一对 ref（两个浮层不会同时开） */
    const mergeViewRef = useRef<HTMLDivElement | null>(null);
    /** 每张注释卡：量位置画虚线用 */
    const noteCardRefs = useRef<Record<string, HTMLElement | null>>({});
    /** 卡片→那句的虚线坐标（渲染后量出来的） */
    const [noteLinks, setNoteLinks] = useState<Array<{ id: string; x1: number; y1: number; x2: number; y2: number }>>([]);
    /** 角色头像：按名字去角色库找，找不到就退成首字色块 */
    const [avatars, setAvatars] = useState<Record<string, string>>({});

    /** 同一份「板面状态」整块写回本地（位置、槽位、线、便利贴、共识）。恢复完成前不写，避免把默认值写掉旧数据 */
    const firstWriteRef = useRef(true);
    useEffect(() => {
        if (!restoredRef.current) return;
        // 首次 render 的 effect 还用着恢复前的初始值，跳过它；之后任何改动才写
        if (firstWriteRef.current) {
            firstWriteRef.current = false;
            return;
        }
        const id = window.setTimeout(() => {
            writeBoardState({
                cards,
                stickies: stickies as BoardStickyState[],
                lines: lines.map((l) => ({ id: l.id, kind: l.kind, members: l.members })),
                merged,
                consPos,
                takenLines: takenLines.map((l) => ({ id: l.id, kind: l.kind, members: l.members })),
            });
        }, 120);
        return () => window.clearTimeout(id);
    }, [cards, stickies, lines, merged, consPos, takenLines]);

    /** 头像只取一次：角色库改动不会在这里实时跟，重开板面就新了 */
    useEffect(() => {
        const chars = loadCharacters();
        const found: Record<string, string> = {};
        for (const name of Object.values(FULL_NAME)) {
            const hit = chars.find(
                (c) => c.name === name || c.name.startsWith(`${name}（`) || c.name.startsWith(`${name}(`),
            );
            if (hit?.avatar) found[name] = hit.avatar;
        }
        setAvatars(found);
    }, []);

    /**
     * 量出「注释卡 → 正文那句」的虚线坐标。
     * 正文里每条便条有一个零宽锚点（data-note-anchor），卡片的左边缘对着它画一根虚线。
     */
    const measureLinks = () => {
        const host = mergeViewRef.current;
        if (!host) return [];
        const hb = host.getBoundingClientRect();
        /** 纸的可视区域：注释指向的那句若滚出可视区，端点要夹在纸内，别让线穿出纸外 */
        const pb = mergedPaperRef.current?.getBoundingClientRect();
        const next: Array<{ id: string; x1: number; y1: number; x2: number; y2: number }> = [];
        for (const [id, el] of Object.entries(noteCardRefs.current)) {
            if (!el) continue;
            const anchor = host.querySelector<HTMLElement>(`[data-note-anchor="${id}"]`);
            if (!anchor) continue;
            const cb = el.getBoundingClientRect();
            const ab = anchor.getBoundingClientRect();
            let x2 = ab.left - hb.left;
            let y2 = ab.top - hb.top + ab.height / 2;
            /** 那句滚出纸的可视区时，getBoundingClientRect 会落到纸外（超过纸高/为负），
             *  虚线会从纸底穿出去。把落点夹回纸的可视范围内。 */
            if (pb) {
                x2 = clamp(x2, pb.left - hb.left + 2, pb.right - hb.left - 2);
                y2 = clamp(y2, pb.top - hb.top + 2, pb.bottom - hb.top - 2);
            }
            /** 虚线按参考图的画法：从卡片左边缘一直画到正文那句上 */
            next.push({
                id,
                x1: cb.left - hb.left,
                y1: cb.top - hb.top + 16,
                x2,
                y2,
            });
        }
        return next;
    };

    /** 注释栏渲染完、纸滚过、窗口变过之后，重新量一遍虚线 */
    useEffect(() => {
        if (!editRootKey) return;
        const run = () => setNoteLinks(measureLinks());
        const id = window.requestAnimationFrame(run);
        const paper = mergedPaperRef.current;
        paper?.addEventListener("scroll", run);
        window.addEventListener("resize", run);
        return () => {
            window.cancelAnimationFrame(id);
            paper?.removeEventListener("scroll", run);
            window.removeEventListener("resize", run);
        };
    }, [editRootKey, paperEdits, avatars]);

    /** 换了一份纸（合并件↔原件 / 关掉重开）：把改字状态收掉，别把输入框带过去 */
    useEffect(() => {
        noteEditDoneRef.current = true;
        editNoteAiSeq.current += 1;
        setEditNoteAiBusy(false);
        setDelConfirmId(null);
        setEditingNoteId(null);
    }, [editRootKey]);

    /** 选区变化兜底：双击选词 / 跨节点拖选时 mouseup 可能没落在纸上，这里补一次读选区并把工具条亮出来 */
    useEffect(() => {
        if (!editRootKey) return;
        const onSel = () => {
            const sel = window.getSelection();
            if (!sel || sel.isCollapsed || !sel.rangeCount) return;
            const pick = readSelection(mergedPaperRef.current, editDoc);
            if (pick) {
                setBlockPick(pick);
                setAssignOpen(false);
                setComposeOpen(false);
            }
        };
        document.addEventListener("selectionchange", onSel);
        return () => document.removeEventListener("selectionchange", onSel);
    }, [editRootKey, editDoc]);

    /** 制版台在另一个标签页存回后，这边不刷新也要跟着变 */
    useEffect(() => {
        const sync = () => setOverrides(withSeedOverrides(readOverrides()));
        sync();
        const onStorage = (e: StorageEvent) => {
            if (!e.key || e.key === "board-studio:paper-overrides:v1") sync();
            // 互通包导入板面布局：重读一次存档，纸的位置/便利贴/线跟着换
            if (e.key === "board-studio:board-state:v1") setRestoreTick((n) => n + 1);
        };
        const onVisible = () => {
            if (document.visibilityState === "visible") sync();
        };
        window.addEventListener("storage", onStorage);
        window.addEventListener("focus", onVisible);
        document.addEventListener("visibilitychange", onVisible);
        return () => {
            window.removeEventListener("storage", onStorage);
            window.removeEventListener("focus", onVisible);
            document.removeEventListener("visibilitychange", onVisible);
        };
    }, []);

    const stageRef = useRef<HTMLDivElement | null>(null);
    const canvasRef = useRef<HTMLDivElement | null>(null);
    const dragRef = useRef<{ key: string; sx: number; sy: number; ox: number; oy: number; moved: boolean } | null>(null);
    const lastMoved = useRef(false);
    /** 合并件那张纸的容器：划选区时要在这个范围里量字位置 */
    const mergedPaperRef = useRef<HTMLDivElement | null>(null);
    /** 板子在舞台上实际的缩放与位置：手机端居中，电脑端照旧贴左上角 */
    const view = useMemo(() => boardViewOf(scale, stageBox, mobile, PL?.boardTop), [scale, stageBox, mobile, PL?.boardTop]);
    /** 制版台手机端预览：按住空白上下拖板子的起点（手机端不拖，这个永远是 null） */
    const phoneDragRef = useRef<{ sy: number; startTop: number; maxTop: number } | null>(null);
    const endPhoneDrag = (el: HTMLDivElement, pointerId: number) => {
        if (!phoneDragRef.current) return;
        phoneDragRef.current = null;
        try {
            if (el.hasPointerCapture(pointerId)) el.releasePointerCapture(pointerId);
        } catch {
            /* 没捕获到就没什么可放的 */
        }
    };
    /**
     * 手机端专用背景（按可见比例 2.2:1 重裁的房间照片）该铺在哪：
     * 就是板面被舞台露出来的那一条（板子比舞台高时，上下居中裁掉）。
     * 2026-12-26 用户定：手机端不再双指放大/拖动，这条是固定的。
     */
    const phoneScene = useMemo(() => {
        if (!mobile || !PL) return null;
        const s = view.s;
        const stageH = stageBox.h;
        if (!s || !stageH) return null;
        return { top: Math.max(0, -view.y / s), height: Math.min(H, stageH / s) };
    }, [mobile, PL, view, stageBox]);
    /** 屏幕坐标 → 板面坐标（板子被 scale 缩过、还可能被手动放大，得除回去） */
    const toBoard = (clientX: number, clientY: number) => {
        const r = canvasRef.current?.getBoundingClientRect();
        if (!r) return { x: 0, y: 0 };
        const s = r.width / W || scale;
        return { x: (clientX - r.left) / s, y: (clientY - r.top) / s };
    };
    /** 卡片（纸）在板上的尺寸：手机端接了 phone-layout 就按纸种乘上纸宽/纸高系数，电脑端原样 */
    const sizeOf = (evidenceId: string, owner?: CaseIdentity) => {
        const s = cardSize(evidenceId, owner, overrides);
        if (!PL) return s;
        const p = phoneSizeOfKind(cardKind(evidenceId, owner, overrides));
        return { w: s.w * p.paperW, h: s.h * p.paperH };
    };

    useEffect(() => {
        const measure = () => {
            const r = stageRef.current?.getBoundingClientRect();
            if (!r) return;
            // 手机端接了「手机端尺寸」就按「板子占屏宽多少」算缩放（超出高度的部分居中裁掉）；
            // 没接（电脑端 / 老样子）仍是整板缩进一屏
            const s = PL ? (r.width * PL.boardWidthRatio) / W : Math.min(r.width / W, r.height / H);
            setScale(s);
            setStageBox({ w: r.width, h: r.height });
        };
        measure();
        window.addEventListener("resize", measure);
        return () => window.removeEventListener("resize", measure);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [mobile, PL?.boardWidthRatio]);

    useEffect(() => {
        const move = (e: PointerEvent) => {
            const d = dragRef.current;
            if (!d) return;
            const dx = (e.clientX - d.sx) / view.s;
            const dy = (e.clientY - d.sy) / view.s;
            // 只有真的动过（超过阈值）才算手动摆过；点一下卡时的微小抖动不能把它打成 pinned，
            // 否则「整理」会以为每张卡都是手动摆的、一点不动
            if (!d.moved && Math.abs(dx) <= 3 && Math.abs(dy) <= 3) return;
            d.moved = true;
            setCards((prev) =>
                prev.map((c) => {
                    if (c.key !== d.key) return c;
                    const s = sizeOf(c.evidenceId, c.owner);
                    return {
                        ...c,
                        x: clamp(d.ox + dx, -20, W - s.w + 20),
                        y: clamp(d.oy + dy, -10, H - s.h + 10),
                        pinned: true,
                    };
                }),
            );
        };
        const up = () => {
            lastMoved.current = dragRef.current?.moved ?? false;
            dragRef.current = null;
            // 制版台预览里拖板子的上下位置：松手落在预览外面也要收尾，不然下次一动鼠标又跟着走
            phoneDragRef.current = null;
            setDragKey(null);
        };
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", up);
        return () => {
            window.removeEventListener("pointermove", move);
            window.removeEventListener("pointerup", up);
        };
    }, [view.s, overrides, PL]);

    /**
     * 2026-12-26 用户定（第十二批）：手机端「双指捏合放大 / 空白处单指拖板子」这一整套先摘掉。
     * 板子的呈现窗口固定（板宽 = 舞台宽 × 板子占屏宽，水平居中、上下居中裁），先把比例定下来；
     * 放大后再拖动的事等板子尺寸定死之后再接回来。
     * 说明：手势那套用 touch 事件自己接管；摘掉后手机端恢复浏览器默认行为（整页不缩放由
     * .pc-board .bst-canvas 的 touch-action: none 兜着）。
     */

    /**
     * 手机端图片类的纸（现场照片 / 监控截图）：整张塞进纸栏、不许上下滑。
     * 做法：先按 480 设计宽量一次「宽高比 + 纸栏可用高」，再反推一个宽度写进 --rd-img-w。
     * 只在开合阅读层时触发，不跟着 imgFitW 再算，免得量来量去抖动。
     */
    useEffect(() => {
        if (!mobile || (!reader && !consReader)) return;
        setImgFitW(0);
        const measure = () => {
            const box = stageRef.current?.querySelector<HTMLElement>(".bst-read-image");
            const sheet = box?.querySelector<HTMLElement>(".ps-sheet");
            if (!box || !sheet) return;
            const w = sheet.offsetWidth;
            const h = sheet.offsetHeight;
            if (!w || !h) return;
            // 容器里除了纸还有别的东西（共识那行「【…】持有」小标、内边距）：先扣掉，剩下的才是纸能用的高
            const extra = Math.max(0, box.scrollHeight - h);
            const maxH = box.clientHeight - extra;
            const maxW = box.clientWidth;
            if (maxH <= 0) return;
            setImgFitW(Math.max(140, Math.min(maxW, (maxH * w) / h)));
        };
        const raf = window.requestAnimationFrame(measure);
        /**
         * 1994 用户：阅读层里的图片忽大忽小 → 只在窗口真的变了（宽高变了）时才重量；
         * 面板/预览的连锁布局抖动不重算，免得量来量去。
         */
        let lastVW = window.innerWidth;
        let lastVH = window.innerHeight;
        const onResize = () => {
            const vw = window.innerWidth;
            const vh = window.innerHeight;
            if (vw === lastVW && vh === lastVH) return;
            lastVW = vw;
            lastVH = vh;
            window.requestAnimationFrame(measure);
        };
        window.addEventListener("resize", onResize);
        return () => {
            window.cancelAnimationFrame(raf);
            window.removeEventListener("resize", onResize);
        };
    }, [mobile, reader, consReader, mergePhase]);

    /** 2027-01-01 用户 图3：真机写注释时，输入栏贴在可视区最上面（跟着 visualViewport 走，软键盘开合重算） */
    useEffect(() => {
        if (!mobile || phoneEdit || !composeOpen) {
            setKbDock(null);
            return;
        }
        const apply = () => {
            const vv = window.visualViewport;
            const top = vv ? vv.offsetTop : 0;
            const left = vv ? vv.offsetLeft : 0;
            const width = vv ? vv.width : window.innerWidth;
            setKbDock({ top: Math.round(top + 6), left: Math.round(left + 6), width: Math.max(240, Math.round(width - 12)) });
        };
        apply();
        const vv = window.visualViewport;
        vv?.addEventListener("resize", apply);
        vv?.addEventListener("scroll", apply);
        window.addEventListener("resize", apply);
        /* 软键盘弹出/收起有一小段动画，补几次延迟再量（跟 use-call-keyboard-offset 一样的做法） */
        const timers = [80, 300, 600].map((d) => window.setTimeout(apply, d));
        return () => {
            timers.forEach((t) => window.clearTimeout(t));
            vv?.removeEventListener("resize", apply);
            vv?.removeEventListener("scroll", apply);
            window.removeEventListener("resize", apply);
        };
    }, [mobile, phoneEdit, composeOpen]);

    /** 图片类的纸宽度写进 CSS 变量；没量到就不写，走 phone-case.css 里的 480 兜底 */
    const imgFitStyle = imgFitW ? ({ "--rd-img-w": `${imgFitW}px` } as CSSProperties) : undefined;

    const cardByKey = useMemo(() => {
        const m: Record<string, StageCard> = {};
        for (const c of cards) m[c.key] = c;
        return m;
    }, [cards]);

    /** 板上的锚点：线的两端都钉在钉子上（卡片右上角红钉 / 便利贴红钉） */
    const anchors = useMemo(() => {
        const m: Record<string, { key: string; pinX: number; pinY: number; x: number; y: number; w: number; h: number }> = {};
        for (const c of cards) {
            if (merged[c.evidenceId]) continue;
            const s = sizeOf(c.evidenceId, c.owner);
            const p = pinPos(c, s);
            m[c.key] = { key: c.key, pinX: p.x, pinY: p.y, x: c.x, y: c.y, w: s.w, h: s.h };
        }
        for (const n of stickies) {
            // 便利贴的红钉在 left 72 / top -3，中心再各 +5
            m[`sticky:${n.id}`] = { key: `sticky:${n.id}`, pinX: n.x + 77, pinY: n.y + 2, x: n.x, y: n.y, w: 90, h: 64 };
        }
        return m;
    }, [cards, stickies, merged, overrides, PL]);

    /**
     * 2026-12-26 用户定（第十二批）：手机端「空白处单指拖板子」摘掉（连同上面的双指放大），
     * 板子固定在 90% 宽的位置不动；点空白的处理回到下面的 onPointerDown 里。
     */

    /** 从钉子上拉出一根线；松手落在另一张纸/便利贴上成线 */
    const startLink = (fromKey: string, e: React.PointerEvent) => {
        // 第二根手指落下（双指放大）不算拉线
        if (mobile && !e.isPrimary) return;
        e.stopPropagation();
        e.preventDefault();
        const start = toBoard(e.clientX, e.clientY);
        setLinkDrag({ fromKey, x: start.x, y: start.y });
        const mv = (ev: PointerEvent) => {
            const pt = toBoard(ev.clientX, ev.clientY);
            setLinkDrag({ fromKey, x: pt.x, y: pt.y });
        };
        const up = (ev: PointerEvent) => {
            window.removeEventListener("pointermove", mv);
            window.removeEventListener("pointerup", up);
            setLinkDrag(null);
            const pt = toBoard(ev.clientX, ev.clientY);
            const target = Object.values(anchors).find(
                (a) => a.key !== fromKey && pt.x >= a.x && pt.x <= a.x + a.w && pt.y >= a.y && pt.y <= a.y + a.h,
            );
            if (!target) return;
            const members = [fromKey, target.key];
            setLines((prev) => {
                const dup = prev.some((l) => l.members.length === 2 && members.every((m) => l.members.includes(m)));
                if (dup) return prev;
                return [...prev, { id: `m-${Date.now()}`, kind: "manual" as const, members }];
            });
        };
        window.addEventListener("pointermove", mv);
        window.addEventListener("pointerup", up);
    };

    const lineGeom = useMemo(
        () =>
            lines
                .map((line) => {
                    const ms = line.members.map((k) => anchors[k]).filter(Boolean);
                    return { line, ms };
                })
                .filter((g) => g.ms.length >= 2),
        [lines, anchors],
    );

    const hiddenEvs = Object.keys(merged).filter((k) => merged[k]);
    const visible = cards.filter((c) => !merged[c.evidenceId]);
    const consensus = hiddenEvs.map((ev, i) => ({
        ev,
        title: cards.find((c) => c.evidenceId === ev)?.title ?? "",
        y: SLOT_Y.intake + i * 26,
    }));

    const selCardObj = selCard ? cardByKey[selCard] : undefined;
    const group = selCardObj ? cards.filter((c) => c.evidenceId === selCardObj.evidenceId) : [];
    const groupKeys = new Set(group.map((c) => c.key));

    const bg = boardColor(design.preset, design.opacity);
    const ink = boardInk(design.preset);
    const paper = paperColor(design.tint);
    const stroke = lineColor("crimson");
    const pin = pinColor("red");
    const shadow = `0 ${Math.round(6 + design.shadow * 18)}px ${Math.round(10 + design.shadow * 26)}px rgba(0,0,0,${0.25 + design.shadow * 0.4})`;

    const openCard = (key: string) => {
        if (lastMoved.current) {
            lastMoved.current = false;
            return;
        }
        setSelCard(key);
        setMenu(null);
        /** 未拆封：先弹「拆封」确认，不直接进阅读层（拆封不可反悔）；不选中高亮同源卡（否则整板变暗） */
        if (cards.find((c) => c.key === key)?.slot === "intake") {
            setSelCard(null);
            setUnsealPrompt(key);
            return;
        }
        setUnsealPrompt(null);
        /** 换了一张纸：上一张残留的选区工具条不要带过来 */
        setBlockPick(null);
        setReader(key);
    };

    /** 拆封：把这张卡从 intake 挪到 reading（不可反悔），随后打开阅读层；同时记进本机，刷新不丢 */
    const unsealCard = (key: string) => {
        setCards((prev) => prev.map((c) => (c.key === key ? { ...c, slot: "reading" as Slot } : c)));
        setUnsealPrompt((prev) => (prev === key ? null : prev));
        markUnsealed(key);
        setReader(key);
    };

    /** 在板上贴一张自己的便利贴（空内容，贴完直接进编辑） */
    const addSticky = () => {
        const id = `s-${Date.now()}`;
        /** 2026-12-27 用户：贴出来的初始位置要落在「点空白唤起菜单」的那个点上，别再固定贴到右边去；
            板面菜单的 x/y 就是那一下的板面坐标（已钳在板内），这里再按便利贴自身尺寸钳一次 */
        const m = menu?.kind === "board" ? menu : null;
        const x = Math.min(Math.max(0, m ? m.x : 700), W - 90);
        const y = Math.min(Math.max(0, m ? m.y : 480), H - 70);
        setStickies((prev) => [...prev, { id, author: "you" as const, text: "", x, y, star: false }]);
        setStarMark(false);
        // 编辑弹层跟着贴纸跑（钳在板内，别贴着右边缘弹出被裁掉）
        setMenu({ kind: "sticky", id, x: Math.min(x + 90, W - 180), y });
    };

    const saveSticky = () => {
        if (menu?.kind !== "sticky") return;
        const text = draft.trim();
        if (!text) {
            // 空内容的便利贴不留
            setStickies((prev) => prev.filter((s) => s.id !== menu.id));
        } else {
            setStickies((prev) => prev.map((s) => (s.id === menu.id ? { ...s, text, star: starMark } : s)));
        }
        setDraft("");
        setStarMark(false);
        setMenu(null);
    };

    const tearSticky = () => {
        if (menu?.kind !== "sticky") return;
        const id = menu.id;
        setStickies((prev) => prev.filter((s) => s.id !== id));
        /** 便利贴被撕：把指着它的线一并收走（留在板上会变成悬空的无效线） */
        setLines((prev) => prev.filter((l) => !l.members.includes(`sticky:${id}`)));
        setTakenLines((prev) => prev.filter((l) => !l.members.includes(`sticky:${id}`)));
        setMenu(null);
    };

    const openLine = (id: string, ax: number, ay: number) => {
        setSelCard(null);
        setDraft("");
        setMenu({ kind: "line", id, x: ax + 12, y: ay + 12 });
    };

    const cutLine = () => {
        if (menu?.kind !== "line") return;
        setLines((prev) => prev.filter((l) => l.id !== menu.id));
        setMenu(null);
    };

    const toggleMerge = (ev: string) => {
        if (!merged[ev]) {
            // 并入共识：原件收进共识带，原来拉在这几张上的线先收走，撤出时原样放回
            const taken = lines.filter((l) => l.members.every((k) => cardByKey[k]?.evidenceId === ev));
            if (taken.length) {
                setTakenLines((prev) => [...prev, ...taken]);
                setLines((prev) => prev.filter((l) => !taken.some((t) => t.id === l.id)));
            }
            setMerged((prev) => ({ ...prev, [ev]: true }));
        } else {
            const back = takenLines.filter((l) => l.members.every((k) => cardByKey[k]?.evidenceId === ev));
            if (back.length) {
                setTakenLines((prev) => prev.filter((l) => !back.some((t) => t.id === l.id)));
                setLines((prev) => [...prev, ...back]);
            }
            setMerged((prev) => ({ ...prev, [ev]: false }));
        }
        setMenu(null);
    };

    /** 给划中的字标来源（只上色这几个字，不动整段）；跨段时起段划到段尾、中间整段、末段划到终点 */
    const setSpanSource = (pick: SpanPick, source: string | null) => {
        const key = editRootKey;
        const base = editBaseDoc;
        const cur = editDoc;
        if (!key || !base || !cur) return;
        const toIndex = pick.toIndex ?? pick.index;
        const indexes: number[] = [];
        for (let i = pick.index; i <= toIndex; i += 1) indexes.push(i);
        setPaperEdits((prev) => {
            const next: PaperDoc = {
                ...cur,
                blocks: cur.blocks.map((b, i) => {
                    if (i < pick.index || i > toIndex) return b;
                    /** 只有正文类段落能上字级色（hl / gap / time / table 没有字级标记） */
                    if (b.type !== "p" && b.type !== "q") return b;
                    const from = i === pick.index ? pick.start : 0;
                    const rawTo = i === toIndex ? (pick.toIndex !== undefined ? pick.toEnd ?? 0 : pick.end) : b.text.length;
                    const end = Math.max(0, Math.min(rawTo, b.text.length));
                    const start = Math.max(0, Math.min(from, end));
                    if (end <= start) return b;
                    /** 单段且整段本来就同色、又被划满整段：直接改整段，省得堆一层重叠 */
                    if (pick.toIndex === undefined && start === 0 && end === b.text.length && !b.spans?.length) {
                        return { ...b, source: source ?? undefined };
                    }
                    const spans = [...(b.spans ?? [])];
                    /** 新标记追加在后面：重叠时后面的盖前面的，和渲染规则一致 */
                    spans.push({ start, end, source: source ?? undefined });
                    return { ...b, spans };
                }),
            };
            /** 范围内每段各自合进「按段存」的记录（没改到的段 mergeBlockEdit 会自己跳过） */
            let out = prev;
            for (const index of indexes) out = mergeBlockEdit(out, key, base, cur, next, index);
            return out;
        });
    };

    /** 给划中的字写一条便条（挂在字尾的上标上）；返回新便条的 id。跨段：起段 end 收到段尾，末段位置记在 endBlock/endOffset */
    const addSpanNote = (pick: SpanPick, text: string) => {
        const body = text.trim();
        const key = editRootKey;
        const base = editBaseDoc;
        const cur = editDoc;
        if (!body || !key || !base || !cur) return null;
        const noteId = `n${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
        const cross = pick.toIndex !== undefined && pick.toIndex > pick.index;
        const startBlock = cur.blocks[pick.index];
        const note: PaperNote = cross
            ? {
                  id: noteId,
                  start: pick.start,
                  end: startBlock?.text.length ?? pick.end,
                  endBlock: pick.toIndex,
                  endOffset: pick.toEnd ?? 0,
                  text: body,
                  author: "我",
              }
            : { id: noteId, start: pick.start, end: pick.end, text: body, author: "我" };
        setPaperEdits((prev) => {
            const next: PaperDoc = {
                ...cur,
                blocks: cur.blocks.map((b, i) => {
                    if (i !== pick.index) return b;
                    return { ...b, notes: [...(b.notes ?? []), note] };
                }),
            };
            return mergeBlockEdit(prev, key, base, cur, next, pick.index);
        });
        return noteId;
    };

    /** 改一条已存便条的文字：只换 text，段位置/引的那句/作者都不动 */
    const updateSpanNote = (noteId: string, text: string) => {
        const body = text.trim();
        const key = editRootKey;
        const base = editBaseDoc;
        const cur = editDoc;
        if (!body || !key || !base || !cur) return;
        const index = cur.blocks.findIndex((b) => (b.notes ?? []).some((n) => n.id === noteId));
        if (index < 0) return;
        const old = (cur.blocks[index].notes ?? []).find((n) => n.id === noteId);
        if (!old || old.text === body) return;
        const next: PaperDoc = {
            ...cur,
            blocks: cur.blocks.map((b, i) =>
                i === index
                    ? { ...b, notes: (b.notes ?? []).map((n) => (n.id === noteId ? { ...n, text: body } : n)) }
                    : b,
            ),
        };
        setPaperEdits((prev) => mergeBlockEdit(prev, key, base, cur, next, index));
    };

    /** 删掉一条已存便条：只从所在段去掉这一条，别段的都没事 */
    const removeSpanNote = (noteId: string) => {
        const key = editRootKey;
        const base = editBaseDoc;
        const cur = editDoc;
        if (!key || !base || !cur) return;
        const index = cur.blocks.findIndex((b) => (b.notes ?? []).some((n) => n.id === noteId));
        if (index < 0) return;
        const next: PaperDoc = {
            ...cur,
            blocks: cur.blocks.map((b, i) =>
                i === index ? { ...b, notes: (b.notes ?? []).filter((n) => n.id !== noteId) } : b,
            ),
        };
        setPaperEdits((prev) => mergeBlockEdit(prev, key, base, cur, next, index));
        setActiveNoteId((active) => (active === noteId ? null : active));
    };

    /** 删注释：点 × 先就地变成「删 / 取消」两个小按钮，不走浏览器弹窗 */
    const askDeleteNote = (noteId: string) => setDelConfirmId(noteId);
    /** 真删（已确认） */
    const confirmDeleteNote = (noteId: string) => {
        setDelConfirmId(null);
        if (editingNoteId === noteId) {
            noteEditDoneRef.current = true;
            editNoteAiSeq.current += 1;
            setEditNoteAiBusy(false);
            setEditingNoteId(null);
        }
        removeSpanNote(noteId);
    };

    /** 注释卡进入改字状态（点正文那行触发） */
    const startNoteEdit = (noteId: string, text: string) => {
        setDelConfirmId(null);
        noteEditDoneRef.current = false;
        editNoteAiSeq.current += 1;
        setEditNoteAiBusy(false);
        setNoteAiOk(hasNoteAi());
        setEditNoteDraft(text);
        setEditingNoteId(noteId);
    };
    /** 改字时让 AI 就这句补一条：只覆盖输入框里的字，点空白/回车才真改进去 */
    const fillEditNoteWithAi = async (quote: string, paragraph: string) => {
        if (editNoteAiBusy) return;
        const title = editDoc?.title ?? "";
        const seq = ++editNoteAiSeq.current;
        setEditNoteAiBusy(true);
        try {
            const text = await draftNoteWithAi({ title, quote, paragraph });
            if (seq === editNoteAiSeq.current && text) setEditNoteDraft(text);
        } finally {
            if (seq === editNoteAiSeq.current) setEditNoteAiBusy(false);
        }
    };
    /** 改完提交：空文本当没改，原样留着 */
    const commitNoteEdit = (noteId: string, raw: string) => {
        if (noteEditDoneRef.current) return;
        noteEditDoneRef.current = true;
        editNoteAiSeq.current += 1;
        setEditNoteAiBusy(false);
        const body = raw.trim();
        if (body) updateSpanNote(noteId, body);
        setEditingNoteId(null);
    };
    const cancelNoteEdit = () => {
        noteEditDoneRef.current = true;
        editNoteAiSeq.current += 1;
        setEditNoteAiBusy(false);
        setEditingNoteId(null);
    };

    /** 让 AI 顺着划中的那句补一条批注（跨段就用整段引文）：只填进输入框，点「存下」才落库 */
    const fillNoteWithAi = async (pick: SpanPick) => {
        const doc = editDoc;
        if (!doc || noteAiBusy) return;
        const quote = pickQuoteOf(doc, pick);
        const paragraph = pickParagraphOf(doc, pick);
        if (!quote || !paragraph) return;
        const seq = ++noteAiSeq.current;
        setNoteAiBusy(true);
        try {
            const text = await draftNoteWithAi({ title: doc.title, quote, paragraph });
            if (seq === noteAiSeq.current && text) setNoteDraft(text);
        } finally {
            if (seq === noteAiSeq.current) setNoteAiBusy(false);
        }
    };

    /** 从浏览器选区算出范围：单段＝哪段+第几个字到第几个字；跨段＝起段/末段各量一半。at = 松手那个点 */
    const readSelection = (
        root: HTMLElement | null,
        doc: PaperDoc | undefined,
        at?: { x: number; y: number },
    ) => {
        if (!root || !doc) return null;
        const sel = window.getSelection();
        if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
        const range = sel.getRangeAt(0);
        /** 从节点往上找 data-block-index 所在的段元素 */
        const blockElOf = (node: Node | null): HTMLElement | null => {
            let n: Node | null = node;
            while (n && n !== root) {
                if (n.nodeType === 1 && (n as HTMLElement).dataset.blockIndex !== undefined) return n as HTMLElement;
                n = n.parentNode;
            }
            return null;
        };
        /** 从段首到容器某点走一遍，量出字偏移；上标数字用 ::after 生成，不进文字，不会撑歪 */
        const offsetIn = (blockEl: HTMLElement, container: Node, offset: number) => {
            const r = document.createRange();
            r.setStart(blockEl, 0);
            r.setEnd(container, offset);
            const len = r.toString().length;
            r.detach?.();
            return len;
        };
        const startP = blockElOf(range.startContainer);
        const endP = blockElOf(range.endContainer);
        if (!startP || !endP) return null;
        const si = Number(startP.dataset.blockIndex);
        const ei = Number(endP.dataset.blockIndex);
        const startBlock = doc.blocks[si];
        const endBlock = doc.blocks[ei];
        if (!startBlock || !endBlock) return null;
        /** 没给鼠标点（selectionchange 兜底时）：用选区自己尾巴的位置当工具条落点 */
        let point = at;
        if (!point) {
            const r = range.getBoundingClientRect();
            const box = mergeViewRef.current?.getBoundingClientRect();
            point = box ? { x: r.right - box.left, y: r.bottom - box.top } : { x: 0, y: 0 };
        }
        if (si === ei) {
            /** 同一段：起点量出来，终点＝起点 + 选区长度（老算法，不动） */
            const start = offsetIn(startP, range.startContainer, range.startOffset);
            const end = start + range.toString().length;
            if (end <= start) return null;
            return {
                index: si,
                start: Math.min(start, startBlock.text.length),
                end: Math.min(end, startBlock.text.length),
                point,
            };
        }
        /** 跨段：起段从选区起点划到段尾，末段从段头划到选区终点 */
        const start = Math.min(offsetIn(startP, range.startContainer, range.startOffset), startBlock.text.length);
        const toEnd = Math.min(offsetIn(endP, range.endContainer, range.endOffset), endBlock.text.length);
        /** 反向拖选（极少见）不好处理，直接放弃：不亮工具条，原样不动 */
        if (ei < si) return null;
        if (start >= startBlock.text.length && toEnd <= 0) return null;
        return { index: si, start, end: startBlock.text.length, toIndex: ei, toEnd, point };
    };

    /** 划选编辑器：合并件与文字类原件（含图片类共识）共用（纸 + 右栏注释 + 虚线 + 三键工具条） */
    const renderPaperEditor = (doc: PaperDoc, head?: ReactNode) => {
        const onUp = (clientX: number, clientY: number) => {
            const box = mergeViewRef.current?.getBoundingClientRect();
            if (!box) return;
            const pick = readSelection(mergedPaperRef.current, doc, { x: clientX - box.left, y: clientY - box.top });
            /* 没选中就清掉：不留旧工具条 */
            setBlockPick(pick);
            setAssignOpen(false);
            setComposeOpen(false);
        };
        const notes = doc.blocks.flatMap((b, bi) =>
            (b.notes ?? []).map((n) => {
                const pick = notePickOf(doc, bi, n);
                return { n, quote: pickQuoteOf(doc, pick), paragraph: pickParagraphOf(doc, pick) };
            }),
        );
        /** 手机端的图片类纸（现场照片 / 监控截图）：走「整张看得见」的宽度，不跟文字一起放大 */
        const imgPaper = mobile && isImageKind(doc.kind);
        return (
            <div className={`bst-merge-view${mobile ? " is-mobile" : ""}`} ref={mergeViewRef}>
                <div
                    className={`bst-read-paper bst-merged-editable${imgPaper ? " bst-read-image" : ""}`}
                    style={imgPaper ? imgFitStyle : undefined}
                    ref={mergedPaperRef}
                    onMouseUp={(e) => onUp(e.clientX, e.clientY)}
                    onTouchEnd={(e) => {
                        /** 手机上手指抬起后选区要等一瞬才定下来；位置取离开的那个手指 */
                        const t = e.changedTouches[0];
                        if (!t) return;
                        window.setTimeout(() => onUp(t.clientX, t.clientY), 30);
                    }}
                >
                    {/* 图片类共识那行「【…】持有」小标：跟单份一样挂在纸上面 */}
                    {head}
                    <PaperSheet
                        doc={doc}
                        onNoteClick={(noteId) => setActiveNoteId(noteId)}
                        /* 2026-12-28 用户 图2：弹出注释输入时，选中的那几个字同步涂上荧光笔，看得见在给哪句写 */
                        pendingPick={composeOpen && blockPick ? blockPick : undefined}
                    />
                </div>
                {/* 工具条浮在整块上：不放进会滚动的纸里，否则靠纸顶时会被裁掉 */}
                {blockPick !== null ? (
                    <div className="bst-pick-layer">
                        <div
                            className="bst-src-pick"
                            style={{
                                left: Math.max(4, Math.min(blockPick.point.x + 8, (mergeViewRef.current?.clientWidth ?? 672) - 200)),
                                /* 一律放在松手点下方：系统选区菜单在选区上方弹出，放下面才不叠 */
                                top: Math.min(
                                    blockPick.point.y + 24,
                                    Math.max(4, (mergeViewRef.current?.clientHeight ?? 480) - 44),
                                ),
                            }}
                        >
                            <button
                                type="button"
                                className="bst-src-pick-xl"
                                onClick={() => {
                                    setSpanSource(blockPick, NAMES.wolinyu);
                                    setBlockPick(null);
                                    setAssignOpen(false);
                                    setComposeOpen(false);
                                    window.getSelection()?.removeAllRanges();
                                }}
                            >
                                下划线
                            </button>
                            <button
                                type="button"
                                className="bst-src-pick-xl"
                                onClick={() => {
                                    noteAiSeq.current += 1;
                                    setNoteDraft("");
                                    setNoteAiBusy(false);
                                    setNoteAiOk(hasNoteAi());
                                    setAssignOpen(false);
                                    setComposeOpen(true);
                                }}
                            >
                                注释
                            </button>
                            <button
                                type="button"
                                className={`bst-src-pick-xl${assignOpen ? " on" : ""}`}
                                onClick={() => {
                                    setComposeOpen(false);
                                    setAssignOpen(!assignOpen);
                                }}
                            >
                                归属变更
                            </button>
                        </div>

                        {/* 归属变更：这里没有「我」（「我」归划线管） */}
                        {assignOpen ? (
                            <div
                                className="bst-assign-pop"
                                style={{
                                    left: Math.max(4, Math.min(blockPick.point.x + 8, (mergeViewRef.current?.clientWidth ?? 672) - 200)),
                                    /* 跟在工具条下面，同样留在停留处下方 */
                                    top: Math.min(
                                        blockPick.point.y + 62,
                                        Math.max(4, (mergeViewRef.current?.clientHeight ?? 480) - 44),
                                    ),
                                }}
                            >
                                {(["pi", "kim"] as CaseIdentity[]).map((who) => (
                                    <button
                                        key={who}
                                        type="button"
                                        className={`bst-src-pick-btn ${who}`}
                                        onClick={() => {
                                            setSpanSource(blockPick, NAMES[who]);
                                            setBlockPick(null);
                                            setAssignOpen(false);
                                            window.getSelection()?.removeAllRanges();
                                        }}
                                    >
                                        {NAMES[who]}
                                    </button>
                                ))}
                                <button
                                    type="button"
                                    className="bst-src-pick-btn none"
                                    onClick={() => {
                                        setSpanSource(blockPick, null);
                                        setBlockPick(null);
                                        setAssignOpen(false);
                                        window.getSelection()?.removeAllRanges();
                                    }}
                                >
                                    不标
                                </button>
                            </div>
                        ) : null}

                        {/* 写注释：存下后直接进右边注释栏 */}
                        {composeOpen ? (
                            <div
                                className={`bst-note-compose${kbDock ? " is-docked" : ""}`}
                                style={
                                    kbDock
                                        ? { position: "fixed", top: kbDock.top, left: kbDock.left, width: kbDock.width, right: "auto" }
                                        : {
                                              left: Math.max(4, Math.min(blockPick.point.x + 8, (mergeViewRef.current?.clientWidth ?? 672) - 390)),
                                              /* 写作框也在下方，不跟系统菜单撞 */
                                              top: Math.min(
                                                  blockPick.point.y + 62,
                                                  Math.max(4, (mergeViewRef.current?.clientHeight ?? 480) - 52),
                                              ),
                                          }
                                }
                            >
                                <input
                                    className="bst-note-input"
                                    autoFocus
                                    maxLength={100}
                                    placeholder="这条想法：一句话"
                                    value={noteDraft}
                                    onChange={(e) => setNoteDraft(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === "Escape") {
                                            noteAiSeq.current += 1;
                                            setNoteAiBusy(false);
                                            setComposeOpen(false);
                                            return;
                                        }
                                        if (e.key !== "Enter" || e.shiftKey) return;
                                        e.preventDefault();
                                        const id = addSpanNote(blockPick, noteDraft);
                                        if (id) setActiveNoteId(id);
                                        noteAiSeq.current += 1;
                                        setNoteAiBusy(false);
                                        setComposeOpen(false);
                                        setBlockPick(null);
                                        window.getSelection()?.removeAllRanges();
                                    }}
                                />
                                <button
                                    type="button"
                                    className="bst-note-ai"
                                    disabled={noteAiBusy || !noteAiOk}
                                    title={noteAiOk ? "让 AI 顺着这句补一条，补完可改" : "没配辅助 API，先去设置里绑定"}
                                    onClick={() => void fillNoteWithAi(blockPick)}
                                >
                                    {noteAiBusy ? "补…" : "AI 补一句"}
                                </button>
                                <button
                                    type="button"
                                    disabled={!noteDraft.trim()}
                                    onClick={() => {
                                        const id = addSpanNote(blockPick, noteDraft);
                                        if (id) setActiveNoteId(id);
                                        noteAiSeq.current += 1;
                                        setNoteAiBusy(false);
                                        setComposeOpen(false);
                                        setBlockPick(null);
                                        window.getSelection()?.removeAllRanges();
                                    }}
                                >
                                    存下
                                </button>
                                <button
                                    type="button"
                                    className="bst-src-pick-cancel"
                                    onClick={() => {
                                        noteAiSeq.current += 1;
                                        setNoteAiBusy(false);
                                        setComposeOpen(false);
                                    }}
                                >
                                    取消
                                </button>
                            </div>
                        ) : null}
                    </div>
                ) : null}
                {/* 右侧注释栏：每张卡片带头像和名字，虚线指回正文那句 */}
                <aside
                    className="bst-note-rail"
                    /* 1994：确认删注释时，点注释栏里任意空白/别处（卡片自己会点不穿地取消）都算取消 */
                    onPointerDown={(e) => {
                        if (e.target === e.currentTarget) setDelConfirmId(null);
                    }}
                >
                    <div className="bst-note-rail-head">注释</div>
                    {notes.length === 0 ? (
                        <p className="bst-note-rail-empty">划中一句话，点「注释」写一句。</p>
                    ) : (
                        notes.map(({ n, quote, paragraph }) => {
                            /** 便条作者→显示名：默认是「我」，即岳霖玉 */
                            const who = n.author && n.author !== "我" ? n.author : FULL_NAME.wolinyu;
                            const face = avatars[who];
                            /* 2026-12-28 用户 图：注释栏窄，名字先不显示（只留头像，鼠标停上去看是谁） */
                            const byRow = (extra?: ReactNode) => (
                                <span className="bst-note-card-by" title={who}>
                                    {face ? (
                                        <img className="bst-note-card-face" src={face} alt="" />
                                    ) : (
                                        <span className="bst-note-card-face is-blank">
                                            {who.slice(0, 1)}
                                        </span>
                                    )}
                                    {extra}
                                </span>
                            );
                            /** 改字中：同一张卡片，只把正文那行换成输入框 */
                            if (editingNoteId === n.id) {
                                return (
                                    <div
                                        key={n.id}
                                        ref={(el) => {
                                            noteCardRefs.current[n.id] = el;
                                        }}
                                        className={`bst-note-card is-editing${activeNoteId === n.id ? " on" : ""}`}
                                    >
                                        {byRow()}
                                        <span className="bst-note-card-quote">{quote}</span>
                                        <input
                                            className="bst-note-edit-input"
                                            autoFocus
                                            maxLength={100}
                                            value={editNoteDraft}
                                            onChange={(e) => setEditNoteDraft(e.target.value)}
                                            onBlur={() => commitNoteEdit(n.id, editNoteDraft)}
                                            onKeyDown={(e) => {
                                                if (e.key === "Escape") {
                                                    e.preventDefault();
                                                    cancelNoteEdit();
                                                    return;
                                                }
                                                if (e.key === "Enter" && !e.shiftKey) {
                                                    e.preventDefault();
                                                    commitNoteEdit(n.id, editNoteDraft);
                                                }
                                            }}
                                        />
                                        <button
                                            type="button"
                                            className="bst-note-ai"
                                            disabled={editNoteAiBusy || !noteAiOk}
                                            title={
                                                noteAiOk
                                                    ? "让 AI 顺着这句补一条（会替换框里的字，回车/点空白才存）"
                                                    : "没配辅助 API，先去设置里绑定"
                                            }
                                            onMouseDown={(e) => {
                                                /* 别抢输入框焦点：不然先触发失焦把旧字存了 */
                                                e.preventDefault();
                                            }}
                                            onClick={() => void fillEditNoteWithAi(quote, paragraph)}
                                        >
                                            {editNoteAiBusy ? "补…" : "AI 补一句"}
                                        </button>
                                    </div>
                                );
                            }
                            return (
                                <div
                                    key={n.id}
                                    ref={(el) => {
                                        noteCardRefs.current[n.id] = el;
                                    }}
                                    role="button"
                                    tabIndex={0}
                                    className={`bst-note-card${activeNoteId === n.id ? " on" : ""}`}
                                    onPointerDown={(e) => {
                                        /* 1994：确认删注释时，点卡片里任意处（含「删」按钮）先取消；卡片不干别的 */
                                        if (delConfirmId === n.id) setDelConfirmId(null);
                                        /* 点「删」按钮那一下别让卡片抢高亮，把删除留给按钮自己的 onClick */
                                        if (!(e.target as HTMLElement).closest(".bst-note-del-confirm")) e.stopPropagation();
                                    }}
                                    onClick={() => {
                                        /* 正在确认删除：点卡片任意处先取消，不切换高亮 */
                                        if (delConfirmId === n.id) {
                                            setDelConfirmId(null);
                                            return;
                                        }
                                        setDelConfirmId(null);
                                        setActiveNoteId(activeNoteId === n.id ? null : n.id);
                                    }}
                                    onKeyDown={(e) => {
                                        if (e.key === "Enter" || e.key === " ") {
                                            e.preventDefault();
                                            setActiveNoteId(activeNoteId === n.id ? null : n.id);
                                        }
                                    }}
                                >
                                    {byRow(
                                        delConfirmId === n.id ? (
                                            <span className="bst-note-del-confirm">
                                                <button
                                                    type="button"
                                                    className="bst-note-del-yes"
                                                    title="确认删掉这条注释（点别处空白就取消）"
                                                    onMouseDown={(e) => {
                                                        e.preventDefault();
                                                    }}
                                                    onPointerDown={(e) => {
                                                        /* 1994：按在「删」上时别让外层把确认清掉（否则还没等到 onClick 就没了，点了没反应） */
                                                        e.stopPropagation();
                                                    }}
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        confirmDeleteNote(n.id);
                                                    }}
                                                >
                                                    删
                                                </button>
                                            </span>
                                        ) : (
                                            <button
                                                type="button"
                                                className="bst-note-del"
                                                title="删掉这条注释"
                                                onMouseDown={(e) => {
                                                    /* 别抢焦点/别触发卡片高亮 */
                                                    e.preventDefault();
                                                    e.stopPropagation();
                                                }}
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    askDeleteNote(n.id);
                                                }}
                                            >
                                                ×
                                            </button>
                                        ),
                                    )}
                                    <span className="bst-note-card-quote">{quote}</span>
                                    <span
                                        className="bst-note-card-text"
                                        title="点这里改这条注释"
                                        onPointerDown={() => {
                                            /* 1994：确认删注释时，点正文那行＝取消确认，不抢进改字（capture 层没了，改到这里挡） */
                                            if (delConfirmId === n.id) setDelConfirmId(null);
                                        }}
                                        onClick={(e) => {
                                            /* 点正文那行＝改字，不切换高亮 */
                                            e.stopPropagation();
                                            /* 正在确认删除：先取消，别顺手进改字 */
                                            if (delConfirmId === n.id) {
                                                setDelConfirmId(null);
                                                return;
                                            }
                                            startNoteEdit(n.id, n.text);
                                        }}
                                    >
                                        {n.text}
                                    </span>
                                </div>
                            );
                        })
                    )}
                </aside>
                {/* 卡片→正文的虚线：跟在注释栏后面，不挡点击 */}
                <svg className="bst-note-links" aria-hidden="true">
                    {noteLinks.map((l) => (
                        <line key={l.id} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} className="bst-note-link" />
                    ))}
                </svg>
            </div>
        );
    };

    /**
     * 就地菜单的内容（板面 / 线 / 便利贴）。位置由外面那层给：
     * 电脑端画在板子里（跟着板子缩放），手机端画在 .bst-stage 屏幕层（不跟着缩）。
     */
    const renderMenuBody = () => {
        if (!menu) return null;
        return (
            <>
                {menu.kind === "board" && (
                    <>
                        <b>板面</b>
                        <span className="bst-menu-board-sub">空白处右键 · 整理会全部归位</span>
                        <div className="bst-menu-row">
                            <button type="button" onClick={addSticky}>
                                贴便利贴
                            </button>
                            <button
                                type="button"
                                className="ghost"
                                onClick={() => {
                                    setCards((prev) => organizeCards(prev));
                                    setMenu(null);
                                }}
                            >
                                整理
                            </button>
                        </div>
                    </>
                )}

                {menu.kind === "line" && (
                    <>
                        <b>{lines.find((l) => l.id === menu.id)?.members.length} 份材料</b>
                        <div className="bst-menu-row">
                            <button type="button" className="ghost" onClick={cutLine}>
                                断开
                            </button>
                        </div>
                    </>
                )}

                {menu.kind === "sticky" && (() => {
                    const st = stickies.find((s) => s.id === menu.id);
                    if (!st) return null;
                    return st.author === "you" ? (
                        <>
                            <b>便利贴 · 我</b>
                            <textarea
                                className="bst-input"
                                autoFocus
                                rows={3}
                                value={draft}
                                maxLength={60}
                                onChange={(e) => setDraft(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === "Enter" && !e.shiftKey) {
                                        e.preventDefault();
                                        saveSticky();
                                    }
                                }}
                            />
                            <label className="bst-star-row">
                                <input
                                    type="checkbox"
                                    checked={starMark}
                                    onChange={(e) => setStarMark(e.target.checked)}
                                />
                                标为重点
                            </label>
                            <div className="bst-menu-row">
                                <button type="button" onClick={saveSticky}>
                                    写好
                                </button>
                                <button type="button" className="ghost" onClick={tearSticky}>
                                    撕掉
                                </button>
                            </div>
                        </>
                    ) : (
                        <>
                            <b>便利贴 · {NAMES[st.author]}</b>
                            <p className="bst-menu-note">{st.text}</p>
                            <div className="bst-menu-row">
                                <button type="button" className="ghost" onClick={() => setMenu(null)}>
                                    合上
                                </button>
                            </div>
                        </>
                    );
                })()}
            </>
        );
    };

    return (
        /* 手机端（接了手机端尺寸）：整个「顶栏 + 板子窗口」锁成 20:9 的框（跟制版台手机端预览一样），
           板子在这个框里居中、上下居中裁 → 呈现窗口固定，不再跟着手势动 */
        <div className={mobile && PL ? "bst-wrap is-phone" : "bst-wrap"}>
            <div className="bst-bar">
                <b>九号出口 · 无效点头</b>
                <span>2027고합0147</span>
            </div>

            <div className="bst-stage" ref={stageRef}>
                <div
                    className={`bst-canvas${phoneEdit && PL ? " is-phone-edit" : ""}`}
                    ref={canvasRef}
                    onPointerDown={(e) => {
                        if (e.target !== e.currentTarget) return;
                        // 制版台「手机端预览」：按住空白上下拖 = 挪板子的上下位置（只改 phone-layout.boardTop，不挪纸）
                        if (phoneEdit && PL) {
                            const visH = view.s > 0 ? stageBox.h / view.s : H;
                            const maxTop = Math.max(0, H - visH);
                            if (maxTop > 0.5) {
                                const frac = typeof PL.boardTop === "number" ? PL.boardTop : 0.5;
                                phoneDragRef.current = {
                                    sy: e.clientY,
                                    startTop: Math.min(maxTop, Math.max(0, frac * maxTop)),
                                    maxTop,
                                };
                                try {
                                    e.currentTarget.setPointerCapture(e.pointerId);
                                } catch {
                                    /* 没捕获到也能拖，只是松手在窗口外会丢一次 up */
                                }
                            }
                        }
                        // 手机端不再有「拖板子」：点空白就只是清掉选中/菜单
                        setSelCard(null);
                        setMenu(null);
                        setUnsealPrompt(null);
                    }}
                    onPointerMove={(e) => {
                        const d = phoneDragRef.current;
                        if (!d) return;
                        // 鼠标往下拖 → 板子内容跟着往下 → 露出来的顶边在板面上往小走
                        const dy = (e.clientY - d.sy) / (view.s || 1);
                        const next = Math.min(d.maxTop, Math.max(0, d.startTop - dy));
                        props.onPhoneTop?.(next / d.maxTop);
                    }}
                    onPointerUp={(e) => endPhoneDrag(e.currentTarget, e.pointerId)}
                    onPointerCancel={(e) => endPhoneDrag(e.currentTarget, e.pointerId)}
                    onContextMenu={(e) => {
                        e.preventDefault();
                        // 空白处（板面本身或它的底色/光层）才弹；纸、便利贴、线、钉子上不抢浏览器菜单
                        const el = e.target as HTMLElement;
                        if (el.closest(".bst-card, .bst-note, .bst-pin, .bst-thread, .bst-menu, .bst-consensus-block")) return;
                        const pt = toBoard(e.clientX, e.clientY);
                        setSelCard(null);
                        setDraft("");
                        setUnsealPrompt(null);
                        setMenu({ kind: "board", x: Math.max(0, Math.min(pt.x, W - 180)), y: Math.max(0, Math.min(pt.y, H - 96)) });
                    }}
                    style={{ width: W, height: H, transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})`, background: bg, backdropFilter: `blur(${design.blur}px)`, color: ink }}
                >
                    {/* 透明款：背后透出房间照片。现场款不画，就是透黑一块 */}
                    {design.preset === 1 ? (
                        <div
                            className={`bst-scene${phoneScene ? " is-phone" : ""}`}
                            style={{
                                backgroundImage: `url(${phoneScene ? PHONE_SCENE_SRC : SCENE_SRC})`,
                                filter: `blur(${design.blur}px)`,
                                /* 手机端：单独一张按可见比例 2.2:1 重裁的房间，只铺「板子露出来的那一条」；
                                   上下各多给 8 个板面单位，免得模糊把边缘吃出来 */
                                ...(phoneScene
                                    ? { inset: "auto", left: 0, width: W, top: phoneScene.top - 8, height: phoneScene.height + 16 }
                                    : null),
                            }}
                        />
                    ) : null}
                    {/* 玻璃底色：压在照片上面，照片才是“透过玻璃看见”，不是“贴在照片上” */}
                    <div className="bst-tint" style={{ background: bg }} />
                    <div className={`bs-light ${design.light}`} />
                    <div className="bs-grain" style={{ opacity: design.grain }} />

                    {(["wolinyu", "pi", "kim"] as CaseIdentity[]).map((who) => (
                        <div key={who} className="bst-colhead" style={{ left: COL_X[who] }}>
                            <b>{NAMES[who]}</b>
                        </div>
                    ))}
                    <div className="bst-colhead shared" style={{ left: SHARED_X }}>
                        <b>共识带</b>
                    </div>

                    {visible.map((c, ci) => {
                        const s = sizeOf(c.evidenceId, c.owner);
                        const rev = EV_BY_ID[c.evidenceId];
                        const cardPaper = paperFor(c.evidenceId, c.owner, overrides);
                        /** 这张纸在手机端按纸种对应的字号系数（电脑端恒为 1） */
                        const pf = phoneSizeOfKind(cardPaper?.kind ?? cardKind(c.evidenceId, c.owner, overrides)).fontScale;
                        return (
                            <div
                                key={c.key}
                                className={[
                                    "bst-card",
                                    /* 没有版面的卡（CCTV 节选帧这类）：手机端专用紧凑排版，标题两行要看得全 */
                                    c.slot !== "intake" && !cardPaper ? "bst-card-plain" : "",
                                    c.slot === "intake" ? "sealed" : "",
                                    unsealPrompt === c.key ? "unseal-armed" : "",
                                    selCard ? (groupKeys.has(c.key) ? "sib" : "dim") : "",
                                    dragKey === c.key ? "drag" : "",
                                ].join(" ")}
                                onPointerDown={(e) => {
                                    // 第二根手指落下（双指放大）不算拖纸：只认主动的那根
                                    if (mobile && !e.isPrimary) return;
                                    dragRef.current = { key: c.key, sx: e.clientX, sy: e.clientY, ox: c.x, oy: c.y, moved: false };
                                    setDragKey(c.key);
                                }}
                                onClick={() => openCard(c.key)}
                                style={{
                                    left: c.x,
                                    top: c.y,
                                    width: s.w,
                                    height: s.h,
                                    background: paper,
                                    boxShadow: shadow,
                                    transform: `rotate(${tiltOf(ci, design.tilt)}deg)`,
                                }}
                            >
                                {c.slot === "intake" ? (
                                    <>
                                        <span className="bst-card-id">{c.evidenceId}</span>
                                        <b>未拆封</b>
                                        <span className="bst-card-owner">{NAMES[c.owner]}</span>
                                        {unsealPrompt === c.key ? (
                                            <button
                                                type="button"
                                                className="bst-unseal"
                                                onPointerDown={(e) => e.stopPropagation()}
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    unsealCard(c.key);
                                                }}
                                            >
                                                拆封
                                            </button>
                                        ) : null}
                                    </>
                                ) : cardPaper ? (
                                    <div className="bst-paper-wrap">
                                        {/* 手机端要「纸变小、字变大」：纸按 462 / 字号系数 排版再缩到卡片宽 ——
                                            同一个 462 宽的设计稿，排版宽度越窄、字相对卡片就越大（电脑端系数 1，照旧 462） */}
                                        <div
                                            className="bst-paper-scale"
                                            style={{ width: 462 / pf, transform: `scale(${s.w / (462 / pf)})`, transformOrigin: "top left" }}
                                        >
                                            <PaperSheet doc={cardPaper} />
                                        </div>
                                        <span className="bst-paper-owner">{NAMES[c.owner]}</span>
                                    </div>
                                ) : (
                                    <>
                                        <span className="bst-card-id">{c.evidenceId}</span>
                                        <b>{c.title}</b>
                                        <span className="bst-card-owner">{NAMES[c.owner]}</span>
                                    </>
                                )}
                            </div>
                        );
                    })}

                    {/* 便利贴：贴在板上，跟纸、线分开；自己写的能改，角色贴的只能挪位置 */}
                    {stickies.map((n, ni) => (
                        <div
                            key={n.id}
                            className={["bst-note", dragSticky === n.id ? "drag" : "", n.star ? "star" : ""].join(" ")}
                            style={{ left: n.x, top: n.y, transform: `rotate(${tiltOf(ni, design.tilt)}deg)` }}
                            onPointerDown={(e) => {
                                // 第二根手指落下（双指放大）不算拖便利贴
                                if (mobile && !e.isPrimary) return;
                                e.stopPropagation();
                                const sx = e.clientX;
                                const sy = e.clientY;
                                const ox = n.x;
                                const oy = n.y;
                                let moved = false;
                                const mv = (ev: PointerEvent) => {
                                    const dx = (ev.clientX - sx) / view.s;
                                    const dy = (ev.clientY - sy) / view.s;
                                    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) moved = true;
                                    // 每一步都写回坐标，线才能实时跟着便利贴走
                                    setStickies((prev) =>
                                        prev.map((s) =>
                                            s.id === n.id
                                                ? { ...s, x: clamp(ox + dx, 0, W - 90), y: clamp(oy + dy, 0, H - 70) }
                                                : s,
                                        ),
                                    );
                                };
                                const up = () => {
                                    window.removeEventListener("pointermove", mv);
                                    window.removeEventListener("pointerup", up);
                                    lastMoved.current = moved;
                                    setDragSticky(null);
                                };
                                setDragSticky(n.id);
                                window.addEventListener("pointermove", mv);
                                window.addEventListener("pointerup", up);
                            }}
                            onClick={(e) => {
                                e.stopPropagation();
                                if (lastMoved.current) {
                                    lastMoved.current = false;
                                    return;
                                }
                                setDraft(n.text);
                                setStarMark(!!n.star);
                                setMenu({
                                    kind: "sticky",
                                    id: n.id,
                                    // 菜单钳在板内，别贴着右边缘弹出被裁掉
                                    x: Math.min(n.x + 90, W - 180),
                                    y: n.y,
                                });
                            }}
                        >
                            {n.text ? <PaperSheet doc={stickyDoc(n.text)} /> : <span className="bst-note-empty">…</span>}
                            <span className="bst-note-author" style={{ background: LABEL_BG[LABEL_COLOR_OF[n.author]], color: LABEL_INK }}>
                                {NAMES[n.author]}
                            </span>
                        </div>
                    ))}

                    {/* 便利贴的钉子：单独一层，才能压在线上面 */}
                    {stickies.map((n) => (
                        <i
                            key={`spin-${n.id}`}
                            className="bst-pin linkable"
                            style={{ left: n.x + 72, top: n.y - 3, background: pin }}
                            onPointerDown={(e) => startLink(`sticky:${n.id}`, e)}
                        />
                    ))}

                    {/* 纸角的钉子：按住拖到另一张纸/便利贴上，松手成一条线 */}
                    {visible.map((c) => {
                        const s = sizeOf(c.evidenceId, c.owner);
                        const p = pinPos(c, s);
                        return (
                            <i
                                key={`pin-${c.key}`}
                                className="bst-pin linkable"
                                style={{ left: p.x - 5, top: p.y - 5, background: pin }}
                                onPointerDown={(e) => startLink(c.key, e)}
                            />
                        );
                    })}

                    {/* 线：两端都连在钉子上 */}
                    <svg className="bst-thread" width={W} height={H}>
                        {lineGeom.map(({ line, ms }) => {
                            const pts: Array<[typeof ms[number], typeof ms[number]]> = [];
                            for (let i = 0; i < ms.length - 1; i += 1) pts.push([ms[i], ms[i + 1]]);
                            if (ms.length > 2) pts.push([ms[0], ms[ms.length - 1]]);
                            return pts.map(([a, b]) => {
                                const d = `M ${a.pinX} ${a.pinY} L ${b.pinX} ${b.pinY}`;
                                return (
                                    <g key={`${line.id}-${a.key}-${b.key}`}>
                                        <path d={d} fill="none" stroke={stroke} strokeWidth={1.8} strokeLinecap="round" opacity={0.9} />
                                        <path
                                            d={d}
                                            fill="none"
                                            stroke="transparent"
                                            strokeWidth={16}
                                            style={{ pointerEvents: "stroke", cursor: "pointer" }}
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                openLine(line.id, a.pinX, a.pinY);
                                            }}
                                        />
                                    </g>
                                );
                            });
                        })}
                        {/* 连线中：从起点钉拉到指针的预览线 */}
                        {linkDrag && anchors[linkDrag.fromKey] && (
                            <line
                                x1={anchors[linkDrag.fromKey].pinX}
                                y1={anchors[linkDrag.fromKey].pinY}
                                x2={linkDrag.x}
                                y2={linkDrag.y}
                                stroke={stroke}
                                strokeWidth={1.8}
                                strokeDasharray="4 3"
                                opacity={0.75}
                            />
                        )}
                    </svg>

                    {consensus.map((cs, ci) => {
                        const s = sizeOf(cs.ev);
                        const srcs = cards.filter((c) => c.evidenceId === cs.ev);
                        const pos = consPos[cs.ev] ?? { x: SHARED_X, y: cs.y };
                        return (
                            <div key={`cs-${cs.ev}`} className="bst-consensus-block" style={{ left: pos.x, top: pos.y }}>
                                <div
                                    /* 共识纸也是「没有版面」的卡：手机端/预览走紧凑排版，标题两行才装得下
                                       （2026-12-27 用户：手机预览的共识带还是显示不全） */
                                    className={["bst-card", "consensus", "bst-card-plain", dragCons === cs.ev ? "drag" : ""].join(" ")}
                                    style={{ width: s.w, height: s.h, background: paper, boxShadow: shadow, cursor: "grab", transform: `rotate(${tiltOf(ci, design.tilt)}deg)` }}
                                    onPointerDown={(e) => {
                                        if (e.button !== 0) return;
                                        // 第二根手指落下（双指放大）不算拖共识纸
                                        if (mobile && !e.isPrimary) return;
                                        const sx = e.clientX;
                                        const sy = e.clientY;
                                        const ox = pos.x;
                                        const oy = pos.y;
                                        let moved = false;
                                        setDragCons(cs.ev);
                                        const mv = (ev: PointerEvent) => {
                                            const dx = (ev.clientX - sx) / view.s;
                                            const dy = (ev.clientY - sy) / view.s;
                                            if (Math.abs(dx) > 3 || Math.abs(dy) > 3) moved = true;
                                            setConsPos((prev) => ({
                                                ...prev,
                                                [cs.ev]: { x: clamp(ox + dx, 0, W - s.w), y: clamp(oy + dy, 0, H - s.h) },
                                            }));
                                        };
                                        const up = () => {
                                            window.removeEventListener("pointermove", mv);
                                            window.removeEventListener("pointerup", up);
                                            lastMoved.current = moved;
                                            setDragCons(null);
                                        };
                                        window.addEventListener("pointermove", mv);
                                        window.addEventListener("pointerup", up);
                                    }}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        if (lastMoved.current) {
                                            lastMoved.current = false;
                                            return;
                                        }
                                        // 点共识纸＝打开合并阅读层（先处理中，再出完整件）
                                        setConsReader(cs.ev);
                                        setMergePhase("processing");
                                        setBlockPick(null);
                                        window.setTimeout(() => setMergePhase("done"), 900);
                                    }}
                                >
                                    <span className="bst-card-id">{cs.ev}</span>
                                    <b>{cs.title}</b>
                                    <span className="bst-card-owner">共识</span>
                                    <i className="bst-pin" style={{ left: s.w - 22, top: 5, background: pin }} />
                                </div>
                                <div className="bst-branches">
                                    {srcs.map((c) => (
                                        <button
                                            key={`br-${c.key}`}
                                            type="button"
                                            className="bst-branch"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setReader(c.key);
                                            }}
                                        >
                                            {NAMES[c.owner]}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        );
                    })}

                    {/* 电脑端：菜单照旧画在板子里（跟着板子缩放）；
                        手机端板子缩到一半，菜单跟缩后字只剩 5~6px → 改画在下面 .bst-stage 屏幕层 */}
                    {menu && !mobile && (
                        <div className={`bst-menu${menu.kind === "board" ? " bst-menu-board" : ""}`} style={{ left: menu.x, top: menu.y }}>
                            {renderMenuBody()}
                        </div>
                    )}
                </div>

                {/* 手机端菜单：按屏幕 1:1 画（不跟板子缩），位置 = 板面坐标换屏幕坐标，再钳在舞台里 */}
                {menu && mobile && (() => {
                    // 菜单宽 / 高（手机端 .pc-board .bst-menu 写死 width:232px，见 phone-case.css）
                    const mw = 232;
                    const mh = 250;
                    const x = Math.max(4, Math.min(view.x + menu.x * view.s, Math.max(4, stageBox.w - mw - 4)));
                    const y = Math.max(4, Math.min(view.y + menu.y * view.s, Math.max(4, stageBox.h - mh - 4)));
                    return (
                        <div
                            className={`bst-menu bst-menu-raised${menu.kind === "board" ? " bst-menu-board" : ""}`}
                            style={{ left: x, top: y }}
                        >
                            {renderMenuBody()}
                        </div>
                    );
                })()}

                {reader && (() => {
                    const rc = cardByKey[reader];
                    if (!rc) return null;
                    const rev = EV_BY_ID[rc.evidenceId];
                    const rp = paperFor(rc.evidenceId, rc.owner, overrides);
                    /** 文字类原件：打开划选编辑（合并件同款）；图片类保持只读 */
                    const editable = !!rp && isTextKind(rp.kind) && rp.blocks.length > 0 && !!editDoc;
                    return (
                        <div
                            className="bst-read"
                            onPointerDown={() => {
                                setReader(null);
                                setSelCard(null);
                                setBlockPick(null);
                                setDelConfirmId(null);
                            }}
                        >
                            <div className="bst-read-sheet" onPointerDown={(e) => e.stopPropagation()}>
                                {/* 2026-12-28 用户：并入共识挪到弹窗右上角，底部那行省给纸和注释栏 */}
                                <div className={`bst-read-head${group.length > 1 ? " has-merge" : ""}`}>
                                    <span className="bst-read-head-txt">
                                        <b>{rev?.name ?? rc.title}</b>
                                        <span>
                                            {rc.evidenceId} · {NAMES[rc.owner]}
                                            {group.length > 1 ? ` · 同源 ${group.length} 份` : ""}
                                        </span>
                                    </span>
                                    {group.length > 1 && (
                                        <button
                                            type="button"
                                            className="bst-merge-toggle"
                                            onClick={() => toggleMerge(rc.evidenceId)}
                                        >
                                            {merged[rc.evidenceId] ? "撤出共识" : "并入共识"}
                                        </button>
                                    )}
                                    {/* 2026-12-26 用户：手机端阅读层不要「合上」键了 —— 点空白就收（省一行给纸） */}
                                </div>
                                {editable && editDoc ? renderPaperEditor(editDoc) : (
                                    <div
                                        className={`bst-read-paper${mobile && rp && isImageKind(rp.kind) ? " bst-read-image" : ""}`}
                                        style={mobile && rp && isImageKind(rp.kind) ? imgFitStyle : undefined}
                                    >
                                        {rp ? (
                                            <PaperSheet doc={rp} />
                                        ) : (
                                            <p className="bst-read-note">这张还没有版面（案件包里没配纸）</p>
                                        )}
                                    </div>
                                )}
                                {/* 底部这行只剩「改这张纸」（手机端不开放制版台，整行不出现 → 纸更高） */}
                                {!mobile && (
                                    <div className="bst-read-acts">
                                        {/* 去制版台改这张纸：新标签页打开，带上「材料 + 人」。 */}
                                        <button
                                            type="button"
                                            className="bst-read-edit"
                                            onClick={() => {
                                                writeHandoff({
                                                    caseId: CASE.id,
                                                    evidenceId: rc.evidenceId,
                                                    evidenceName: rev?.name ?? rc.title,
                                                    owner: rc.owner,
                                                    doc: rp ?? createPaperDoc("police"),
                                                    at: Date.now(),
                                                });
                                                window.open("/paper-studio", "_blank");
                                            }}
                                        >
                                            {rp ? "改这张纸" : "给这张配纸"}
                                        </button>
                                    </div>
                                )}
                            </div>
                        </div>
                    );
                })()}

                {/* 共识带点开：图片类竖排三张，文字类出合并完整件（每段标来源） */}
                {consReader && (() => {
                    const ev = EV_BY_ID[consReader];
                    const kind = ev?.paper?.kind;
                    const isPicture = kind === "cctv_frame" || kind === "photo";
                    const srcs = cards.filter((c) => c.evidenceId === consReader);
                    return (
                        <div
                            className="bst-read"
                            onPointerDown={() => {
                                setConsReader(null);
                                setBlockPick(null);
                                setDelConfirmId(null);
                            }}
                        >
                            <div className="bst-read-sheet" onPointerDown={(e) => e.stopPropagation()}>
                                {/* 2026-12-28 用户：共识带的弹窗同样把「撤出共识」挪到右上角，材料往上提 */}
                                <div className="bst-read-head has-merge">
                                    <span className="bst-read-head-txt">
                                        <b>共识 · {ev?.name ?? consReader}</b>
                                        <span>
                                            {consReader} · 来源 {srcs.length} 份
                                        </span>
                                    </span>
                                    <button
                                        type="button"
                                        className="bst-merge-toggle"
                                        onClick={() => {
                                            toggleMerge(consReader);
                                            setConsReader(null);
                                        }}
                                    >
                                        撤出共识
                                    </button>
                                </div>

                                {mergePhase === "processing" ? (
                                    <div className="bst-merge-wait">
                                        <span className="bst-merge-dot" />
                                        正在处理：核对三份材料的缺失页……
                                    </div>
                                ) : isPicture ? (
                                    // 图片类：相同内容合成一张；有出入的按来源标注，签名并排
                                    // 2026-12-27 用户定：现场照片共识和各自来源一样可划选/注释（走 renderPaperEditor）；
                                    // 监控截图不能划选（isTextKind=false）保持只读，手机端照样挂 .bst-read-image 整张看全
                                    (() => {
                                        const picDocs = srcs
                                            .map((c) => ({ owner: c.owner, doc: paperFor(c.evidenceId, c.owner, overrides) }))
                                            .filter((x): x is { owner: CaseIdentity; doc: PaperDoc } => !!x.doc);
                                        const mergedPic = mergePictureDocs(picDocs);
                                        if (!mergedPic) {
                                            return srcs.map((c) => (
                                                <div key={`ms-${c.key}`} className="bst-merge-item">
                                                    {/* 图片类不能合并，所以标的是「谁的那份」（持有人），不是内容来源 */}
                                                    <span className="bst-merge-src">【{NAMES[c.owner]}】持有</span>
                                                </div>
                                            ));
                                        }
                                        const holders = Array.from(new Set(srcs.map((c) => NAMES[c.owner])));
                                        const srcTag = <span className="bst-merge-src">【{holders.join("、")}】持有</span>;
                                        if (isTextKind(mergedPic.kind) && mergedPic.blocks.length > 0 && editDoc) {
                                            return renderPaperEditor(editDoc, srcTag);
                                        }
                                        return (
                                            <div
                                                className={`bst-merge-stack${mobile ? " bst-read-image" : ""}`}
                                                style={mobile ? imgFitStyle : undefined}
                                            >
                                                <div className="bst-merge-item">
                                                    {srcTag}
                                                    <PaperSheet doc={mergedPic} />
                                                </div>
                                            </div>
                                        );
                                    })()
                                ) : ev?.mergedPaper ? (
                                    renderPaperEditor(editDoc ?? ev.mergedPaper)
                                ) : (
                                    <p className="bst-read-note">这份材料还没有合并件。</p>
                                )}
                                {/* 底部那行「撤出共识」已挪到标题行右上角（-217），这里不再留空行 */}
                            </div>
                        </div>
                    );
                })()}
            </div>
        </div>
    );
}
