// lib/case-engine/engine.ts
// 案件 App 的引擎：纯函数，不碰存储、不调 AI、不碰界面。
// 铁律：AI 不许新增证据、不许改材料正文；真相绝不进注入；台词归剧情 AI。

import type {
    CaseAccess,
    CaseEvidence,
    CaseIdentity,
    CaseMaterial,
    CasePackage,
    CaseSession,
} from "./types";

export interface CaseResult<T = undefined> {
    ok: boolean;
    reason?: string;
    session: CaseSession;
    value?: T;
}

const OBS_MAX = 60;

export function findEvidence(pkg: CasePackage, evidenceId: string): CaseEvidence | undefined {
    return pkg.evidence.find((e) => e.id === evidenceId);
}

export function accessOf(session: CaseSession, evidenceId: string): CaseAccess {
    return session.access[evidenceId] ?? "locked";
}

/** 已授权 / 非常规获得 都能看；待授权与锁死不能 */
export function canRead(access: CaseAccess): boolean {
    return access === "granted" || access === "obtained";
}

function touch(session: CaseSession, now: number): CaseSession {
    return { ...session, updatedAt: now };
}

function spend(session: CaseSession, minutes: number | undefined): CaseSession {
    if (!minutes || session.minutesLeft === null) return session;
    return { ...session, minutesLeft: Math.max(0, session.minutesLeft - minutes) };
}

/** 开案：按案件包给初始权限，按本幕给剩余分钟 */
export function createSession(
    pkg: CasePackage,
    ensembleScriptId: string,
    identity: CaseIdentity,
    now: number = Date.now(),
): CaseSession {
    const act = pkg.acts.find((a) => a.playableIdentities.includes(identity)) ?? pkg.acts[pkg.acts.length - 1];
    const access: Record<string, CaseAccess> = {};
    for (const e of pkg.evidence) access[e.id] = e.initialAccess[identity] ?? "locked";
    // 开局就在她手上的：算「已收下、未拆封」，让她自己一张张拆
    const materials: Record<string, CaseMaterial> = {};
    for (const e of pkg.evidence) {
        const a = access[e.id];
        if (a === "granted" || a === "obtained") {
            materials[e.id] = { evidenceId: e.id, state: "held", offerCount: 1, at: now };
        }
    }
    return {
        id: `case-${now}-${identity}`,
        ensembleScriptId,
        caseId: pkg.id,
        identity,
        actId: act?.id ?? "trial",
        status: "active",
        access,
        checkedIds: [],
        materials,
        minutesLeft: typeof act?.timeBudgetMin === "number" ? act.timeBudgetMin : null,
        observations: [],
        comms: [],
        drafts: [],
        traces: [],
        risk: 0,
        todosDone: [],
        submitted: false,
        endingId: null,
        createdAt: now,
        updatedAt: now,
    };
}

/** 核一次（零 AI，扣分钟，结果来自案件包） */
export function checkEvidence(
    pkg: CasePackage,
    session: CaseSession,
    evidenceId: string,
    now: number = Date.now(),
): CaseResult<string> {
    const ev = findEvidence(pkg, evidenceId);
    if (!ev) return { ok: false, reason: "材料不存在", session };
    if (!canRead(accessOf(session, evidenceId))) return { ok: false, reason: "没有这份材料的权限", session };
    if (!ev.check) return { ok: false, reason: "这份材料没有可核的东西", session };
    if (session.checkedIds.includes(evidenceId)) {
        return { ok: true, session, value: ev.check.result };
    }
    let next = { ...session, checkedIds: [...session.checkedIds, evidenceId] };
    next = spend(next, ev.check.minutes);
    return { ok: true, session: touch(next, now), value: ev.check.result };
}

/** 求：只生成一份「可改的草稿」，不发送、不扣分钟（发送由玩家自己点） */
export function requestEvidence(
    pkg: CasePackage,
    session: CaseSession,
    evidenceId: string,
    now: number = Date.now(),
): CaseResult<string> {
    const ev = findEvidence(pkg, evidenceId);
    if (!ev?.ask) return { ok: false, reason: "这份材料不能求", session };
    const draft = { evidenceId, text: ev.ask.draft, at: now, sent: false };
    const exists = session.drafts.some((d) => d.evidenceId === evidenceId && !d.sent);
    if (exists) return { ok: true, session, value: ev.ask.draft };
    return { ok: true, session: touch({ ...session, drafts: [...session.drafts, draft] }, now), value: ev.ask.draft };
}

export function updateDraft(
    session: CaseSession,
    evidenceId: string,
    text: string,
    now: number = Date.now(),
): CaseResult {
    const idx = session.drafts.findIndex((d) => d.evidenceId === evidenceId && !d.sent);
    if (idx < 0) return { ok: false, reason: "没有这份草稿", session };
    const drafts = session.drafts.map((d, i) => (i === idx ? { ...d, text } : d));
    return { ok: true, session: touch({ ...session, drafts }, now) };
}

/** 发送＝草稿进聊天室输入框；App 本身不对外发任何消息，这里只登记「已发」 */
export function markDraftSent(
    session: CaseSession,
    evidenceId: string,
    now: number = Date.now(),
): CaseResult<string> {
    const idx = session.drafts.findIndex((d) => d.evidenceId === evidenceId && !d.sent);
    if (idx < 0) return { ok: false, reason: "没有这份草稿", session };
    const target = session.drafts[idx];
    const text = target.text.trim();
    if (!text) return { ok: false, reason: "草稿是空的", session };
    const drafts = session.drafts.map((d, i) => (i === idx ? { ...d, sent: true } : d));
    const comms = [...session.comms, { from: session.identity, text, at: now, source: "delivery" as const }];
    const access = { ...session.access };
    if (access[evidenceId] === "locked") access[evidenceId] = "pending";
    return {
        ok: true,
        session: touch({ ...session, drafts, comms, access }, now),
        value: text,
    };
}

/** 剧情把材料递到手（由面板的「拿到」或剧情投递触发） */
export function receiveEvidence(
    session: CaseSession,
    evidenceId: string,
    now: number = Date.now(),
    unusual = false,
): CaseResult {
    const access = { ...session.access, [evidenceId]: unusual ? ("obtained" as CaseAccess) : ("granted" as CaseAccess) };
    const traces = unusual
        ? [...session.traces, { text: `非常规获得：${evidenceId}`, at: now, risk: 3 }]
        : session.traces;
    const risk = unusual ? session.risk + 3 : session.risk;
    return { ok: true, session: touch({ ...session, access, traces, risk }, now) };
}

/** 记：写一条观察（≤60 字），可挂材料；扣剧情分钟 */
export function recordObservation(
    session: CaseSession,
    text: string,
    evidenceId?: string,
    minutes?: number,
    now: number = Date.now(),
): CaseResult<string> {
    const clean = text.replace(/\s+/g, " ").trim().slice(0, OBS_MAX);
    if (!clean) return { ok: false, reason: "记的内容是空的", session };
    let next = {
        ...session,
        observations: [...session.observations, { evidenceId, text: clean, at: now, minutes }],
    };
    next = spend(next, minutes);
    return { ok: true, session: touch(next, now), value: clean };
}

/** 越界：案件与生活同一本账（痕迹 + 曝光 + 风险值） */
export function addTrace(
    session: CaseSession,
    text: string,
    risk = 1,
    now: number = Date.now(),
): CaseResult {
    const traces = [...session.traces, { text, at: now, risk }];
    return { ok: true, session: touch({ ...session, traces, risk: session.risk + risk }, now) };
}

/** 待办四格：看 → 求 → 核 → 记（按依赖排序，数字在左） */
export function computeTodos(
    pkg: CasePackage,
    session: CaseSession,
): { id: string; label: string; done: boolean }[] {
    const hasChecked = session.checkedIds.length > 0;
    const hasDraft = session.drafts.length > 0;
    const hasObs = session.observations.length > 0;
    const flags: Record<string, boolean> = {
        看: hasChecked || hasObs || session.todosDone.includes("看"),
        求: hasDraft,
        核: hasChecked,
        记: hasObs,
    };
    return pkg.openingTodos.map((label) => ({ id: label, label, done: flags[label] ?? false }));
}

/** 判法：只算结局 id，不写台词 */
export function computeEnding(pkg: CasePackage, session: CaseSession): string {
    const checked = new Set(session.checkedIds);
    const readable = (id: string) => canRead(accessOf(session, id));
    const semanticCovered = pkg.evidence.filter(
        (e) => e.pointsTo.includes("semantics") && readable(e.id) && checked.has(e.id),
    ).length;

    const citesRedHerring = session.observations.some((o) => {
        const ev = o.evidenceId ? findEvidence(pkg, o.evidenceId) : undefined;
        return !!ev?.redHerring;
    });

    // 引用了断链（前科、目击证言之类），语义层又没立起来 → 打回
    if (citesRedHerring && semanticCovered === 0) return "rejected";
    if (checked.has("E-03") && checked.has("E-06") && semanticCovered >= 2) return "filed";
    if (session.observations.length > 0 || session.comms.length > 0) return "noted";
    return "rejected";
}

/** 交材料（结算）：算出结局，写入 session */
export function submitCase(
    pkg: CasePackage,
    session: CaseSession,
    now: number = Date.now(),
): CaseResult<{ endingId: string; text: string }> {
    const endingId = computeEnding(pkg, session);
    const ending = pkg.endings.find((e) => e.id === endingId);
    const status = endingId === "rejected" ? "void" : "active";
    return {
        ok: true,
        session: touch(
            { ...session, submitted: true, endingId, status: endingId === "filed" ? "filed" : endingId === "noted" ? "noted" : status },
            now,
        ),
        value: { endingId, text: ending?.text ?? "" },
    };
}
// ── 材料五态（2026-12-02）────────────────────────────────────────
// 一条路：递来 → （打回 | 收下）→ 打开 → 归档。只能往前，不能回头。
// 递来是剧情的事（这里只提供动作）；收不收、看不看是玩家点出来的。

export const DEFAULT_DECLINE_DRAFT = "这卷我不接，第 3 页起的东西我不能用。";
export const DEFAULT_ACCEPT_DRAFT = "我先收下，等下我细看。";

/**
 * 材料递入三选一（2026-12-17 用户定）：
 *   阅读 = 拆封并打开；不动输入框
 *   拒收 = 退回，输入框填「这份××我不收。请你合理的融入该段对话」
 *   搁置 = 先收下不拆（未拆封），输入框填「这份××暂时先不看。请你合理的融入该段对话」
 * ×× 一律用材料全名（可能一次递多份）；材料编号不写进台词。
 */
export function declineDraftText(name: string): string {
    return `这份${name}我不收。请你合理的融入该段对话`;
}

export function holdDraftText(name: string): string {
    return `这份${name}暂时先不看。请你合理的融入该段对话`;
}

/**
 * 拒收后再递的概率：按「已被拒收次数」递减（第 1 次拒收后 70%），越往后越低但不归零。
 * 掷骰时机由剧情 AI 在预想到再次递出之前自己决定，这里只提供数值。
 */
export const REOFFER_CHANCES = [0.7, 0.5, 0.35, 0.25, 0.18];
export const REOFFER_FLOOR = 0.12;

/** offerCount = 已被递到面前的次数；被拒收时等于已拒收次数。 */
export function reofferChance(offerCount: number): number {
    const i = Math.max(0, Math.min(REOFFER_CHANCES.length - 1, offerCount - 1));
    return Math.max(REOFFER_FLOOR, offerCount > REOFFER_CHANCES.length ? REOFFER_FLOOR : REOFFER_CHANCES[i]);
}

export function materialOf(session: CaseSession, evidenceId: string): CaseMaterial | undefined {
    return session.materials[evidenceId];
}

/** 只有「已读」与「已归档」能看正文；其余（含未拆封）一律只见封皮 */
export function canViewMaterial(session: CaseSession, evidenceId: string): boolean {
    const m = session.materials[evidenceId];
    return !!m && (m.state === "opened" || m.state === "archived");
}

function putMaterial(session: CaseSession, m: CaseMaterial, now: number): CaseSession {
    return touch({ ...session, materials: { ...session.materials, [m.evidenceId]: m } }, now);
}

/** 剧情递到她面前（同一个材料可以再递：次数越往后，注入里门槛越高） */
export function offerMaterial(
    session: CaseSession,
    evidenceId: string,
    now: number = Date.now(),
): CaseResult<CaseMaterial> {
    const cur = session.materials[evidenceId];
    if (!cur) {
        const fresh: CaseMaterial = { evidenceId, state: "offered", offerCount: 1, at: now };
        return { ok: true, session: putMaterial(session, fresh, now), value: fresh };
    }
    if (cur.state === "offered") return { ok: true, session, value: cur };
    if (cur.state === "declined") {
        const again: CaseMaterial = {
            ...cur,
            state: "offered",
            offerCount: cur.offerCount + 1,
            at: now,
            declinedAt: undefined,
        };
        return { ok: true, session: putMaterial(session, again, now), value: again };
    }
    if (cur.state === "held") return { ok: false, reason: "她已经收下了，不用再递", session };
    return { ok: false, reason: "这份已经读过了，不再递", session };
}

/** 打回：只在「递来」这一步能用；同时把她要说的那句记下来（等她自己发） */
export function declineMaterial(
    session: CaseSession,
    evidenceId: string,
    draft: string = DEFAULT_DECLINE_DRAFT,
    now: number = Date.now(),
): CaseResult<string> {
    const cur = session.materials[evidenceId];
    if (!cur) return { ok: false, reason: "这份材料还没递到手上", session };
    if (cur.state !== "offered") return { ok: false, reason: "已经过了能打回的那一步", session };
    const next: CaseMaterial = { ...cur, state: "declined", at: now, declinedAt: now, draft };
    return { ok: true, session: putMaterial(session, next, now), value: draft };
}

/** 收下＝未拆封；顺带把权限记成「已到手上」 */
export function acceptMaterial(
    session: CaseSession,
    evidenceId: string,
    draft: string = DEFAULT_ACCEPT_DRAFT,
    now: number = Date.now(),
): CaseResult<string> {
    const cur = session.materials[evidenceId];
    if (!cur) return { ok: false, reason: "这份材料还没递到手上", session };
    if (cur.state === "declined") return { ok: false, reason: "已经打回了，要等对方再递", session };
    if (cur.state !== "offered") return { ok: false, reason: "已经收下了", session };
    const next: CaseMaterial = { ...cur, state: "held", at: now, draft };
    const access = { ...session.access };
    // 收下就是到手：锁死、待授权（求过但没来）都一并转成已授权
    if (access[evidenceId] !== "granted" && access[evidenceId] !== "obtained") {
        access[evidenceId] = "granted";
    }
    const put = putMaterial({ ...session, access }, next, now);
    return { ok: true, session: put, value: draft };
}

/** 阅读（三选一第一项）：一步完成拆封 + 打开；只能从 offered 走。 */
export function readIncomingMaterial(
    session: CaseSession,
    evidenceId: string,
    now: number = Date.now(),
): CaseResult {
    const cur = session.materials[evidenceId];
    if (!cur) return { ok: false, reason: "这份材料还没递到手上", session };
    if (cur.state === "declined") return { ok: false, reason: "已经拒收了，要等对方再递", session };
    if (cur.state === "opened" || cur.state === "archived") return { ok: true, session };
    const access = { ...session.access };
    if (access[evidenceId] !== "granted" && access[evidenceId] !== "obtained") {
        access[evidenceId] = "granted";
    }
    const next: CaseMaterial = { ...cur, state: "opened", at: now };
    return { ok: true, session: putMaterial({ ...session, access }, next, now) };
}

/** 打开＝已读，不可逆（界面上先给中视图，放大是另一回事） */
export function openMaterial(
    session: CaseSession,
    evidenceId: string,
    now: number = Date.now(),
): CaseResult {
    const cur = session.materials[evidenceId];
    if (!cur) return { ok: false, reason: "这份材料还没递到手上", session };
    if (cur.state === "offered") return { ok: false, reason: "还没收下，不能直接打开", session };
    if (cur.state === "declined") return { ok: false, reason: "已经打回了，要等对方再递", session };
    if (cur.state === "opened" || cur.state === "archived") return { ok: true, session };
    const next: CaseMaterial = { ...cur, state: "opened", at: now };
    return { ok: true, session: putMaterial(session, next, now) };
}

/** 归档：打开之后唯一能往外走的一条 */
export function archiveMaterial(
    session: CaseSession,
    evidenceId: string,
    now: number = Date.now(),
): CaseResult {
    const cur = session.materials[evidenceId];
    if (!cur) return { ok: false, reason: "这份材料还没递到手上", session };
    if (cur.state !== "opened") return { ok: false, reason: "只有读过的才能归档", session };
    const next: CaseMaterial = { ...cur, state: "archived", at: now };
    return { ok: true, session: putMaterial(session, next, now) };
}

/** 还摆在面前、等玩家决定的（一次只该有一份，多了就是剧情递得太密） */
export function pendingOffers(session: CaseSession): CaseMaterial[] {
    return Object.values(session.materials).filter((m) => m.state === "offered");
}

/** 收下但没拆的（材料盒里的「未拆封」） */
export function unopenedMaterials(session: CaseSession): CaseMaterial[] {
    return Object.values(session.materials).filter((m) => m.state === "held");
}
