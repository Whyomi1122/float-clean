"use client";

// 案件 App · 半屏抽屉（v5 复刻）
// 口径：视觉照 原型 v5 · 视图与节选；这里不写台词、不调 AI，只读案件包 + 改 session。

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import "./case-app.css";

import { Toggle } from "@/components/ui/form";
import { CASES } from "@/lib/case-engine/cases";
import {
    accessOf,
    canRead,
    checkEvidence,
    createSession,
    recordObservation,
    requestEvidence,
    submitCase,
    updateDraft,
    markDraftSent,
} from "@/lib/case-engine/engine";
import { isInjectEnabled, setInjectEnabled } from "@/lib/case-engine/inject";
import { syncStoryDeliveries } from "@/lib/case-engine/link";
import {
    isCaseEnabledFor,
    loadCaseSession,
    saveCaseSession,
    setBoundScript,
} from "@/lib/case-engine/storage";
import { loadEnsembleScripts } from "@/lib/ensemble-storage";
import type { CaseEvidence, CasePackage, CaseSession, CaseTodo } from "@/lib/case-engine/types";

const DEFAULT_CASE_ID = CASES[0]?.id ?? "";

const IDENTITY_LABEL: Record<string, string> = {
    wolinyu: "岳霖玉",
    pi: "皮韩宇",
    kim: "金成帝",
    court: "法院",
};

const IDENTITY_ROLE: Record<string, string> = {
    wolinyu: "手语翻译",
    pi: "检事",
    kim: "警查",
    court: "庭审",
};

type Screen = "home" | "evidence" | "result" | "comms" | "todos" | "request" | "traces" | "file" | "ending";

export function CaseAppDrawer(props: {
    scriptId: string;
    scriptTitle?: string;
    onClose: () => void;
    onPrefillInput?: (text: string) => void;
}) {
    const { scriptId, scriptTitle, onClose, onPrefillInput } = props;

    const [bound, setBound] = useState(() => isCaseEnabledFor(scriptId));
    const [session, setSession] = useState<CaseSession | null>(null);
    const [screen, setScreen] = useState<Screen>("home");
    const [evidenceId, setEvidenceId] = useState<string | null>(null);
    const [notice, setNotice] = useState("");
    const [result, setResult] = useState<{ text: string; spent: number } | null>(null);
    const [noteOpen, setNoteOpen] = useState(false);
    const [noteText, setNoteText] = useState("");
    const [draftText, setDraftText] = useState("");
    const [ending, setEnding] = useState<{ title: string; text: string } | null>(null);

    const pkg: CasePackage | null = useMemo(
        () => CASES.find((c) => c.id === (session?.caseId ?? DEFAULT_CASE_ID)) ?? null,
        [session?.caseId],
    );

    const commit = (next: CaseSession) => {
        setSession(next);
        saveCaseSession(next);
    };

    // 打开＝结算一次：剧情递到手的材料在这里解锁
    useEffect(() => {
        setBound(isCaseEnabledFor(scriptId));
        setScreen("home");
        setEvidenceId(null);
        setResult(null);
        setEnding(null);
        setNoteOpen(false);
        const saved = loadCaseSession(scriptId, DEFAULT_CASE_ID, "wolinyu");
        if (!saved) {
            setSession(null);
            setNotice("");
            return;
        }
        const p = CASES.find((c) => c.id === saved.caseId);
        const script = loadEnsembleScripts().find((s) => s.id === scriptId);
        const synced = p && script ? syncStoryDeliveries(p, saved, script.turns) : null;
        if (synced && synced.deliveries.length > 0) {
            saveCaseSession(synced.session);
            setSession(synced.session);
            setNotice(`剧情把${synced.deliveries.map((d) => d.name).join("、")}递到你手上了。`);
            return;
        }
        setSession(saved);
        setNotice("");
    }, [scriptId]);

    useEffect(() => {
        if (!notice) return;
        const t = window.setTimeout(() => setNotice(""), 3200);
        return () => window.clearTimeout(t);
    }, [notice]);

    const readableCount = pkg && session ? pkg.evidence.filter((e) => canRead(accessOf(session, e.id))).length : 0;

    const todoState = (pkg && session ? (pkg.todos ?? []) : []).map((t) => ({
        todo: t,
        done: pkg && session ? isTodoDone(pkg, session, t) : false,
    }));
    const openTodos = todoState.filter((t) => !t.done).length;

    const go = (s: Screen) => {
        setScreen(s);
        setNoteOpen(false);
        setNoteText("");
        if (s !== "evidence" && s !== "result") setEvidenceId(null);
    };

    const openEvidence = (id: string) => {
        setEvidenceId(id);
        setScreen("evidence");
        setNoteOpen(false);
        setNoteText("");
        setResult(null);
    };

    // ---------------- 动作 ----------------
    const doCheck = (id: string) => {
        if (!pkg || !session) return;
        const before = session.minutesLeft;
        const r = checkEvidence(pkg, session, id);
        if (!r.ok) {
            setNotice(r.reason ?? "现在核不了");
            return;
        }
        commit(r.session);
        const spent = typeof before === "number" && typeof r.session.minutesLeft === "number" ? before - r.session.minutesLeft : 0;
        setResult({ text: r.value ?? "", spent });
        setScreen("result");
    };

    const doRequest = (id: string) => {
        if (!pkg || !session) return;
        const r = requestEvidence(pkg, session, id);
        if (!r.ok) {
            setNotice(r.reason ?? "这份材料不能求");
            return;
        }
        commit(r.session);
        setDraftText(r.value ?? "");
        setEvidenceId(id);
        setScreen("request");
    };

    const doNote = (id: string) => {
        if (!session) return;
        const r = recordObservation(session, noteText, id, 2);
        if (!r.ok) {
            setNotice(r.reason ?? "记不进去");
            return;
        }
        commit(r.session);
        setNoteOpen(false);
        setNoteText("");
        setNotice("记下了。");
    };

    const doSubmit = () => {
        if (!pkg || !session) return;
        const r = submitCase(pkg, session);
        commit(r.session);
        const title = pkg.endings.find((e) => e.id === r.value?.endingId)?.title ?? "结算";
        setEnding({ title, text: r.value?.text ?? "" });
        setScreen("ending");
    };

    const startCase = () => {
        if (!pkg) return;
        const s = createSession(pkg, scriptId, "wolinyu");
        commit(s);
        go("home");
    };

    if (typeof document === "undefined") return null;

    const ev = pkg && evidenceId ? pkg.evidence.find((e) => e.id === evidenceId) : undefined;
    const statusLabel = session?.status === "filed" ? "已结 · 采信" : session?.status === "noted" ? "已结 · 备查" : session?.status === "void" ? "已结 · 打回" : "未结";

    return createPortal(
        <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/30" onClick={onClose}>
            <div
                className="case-app w-full max-w-[560px]"
                style={{ animation: "modalSoftRise 0.24s cubic-bezier(0.16,1,0.3,1)" }}
                onClick={(e) => e.stopPropagation()}
            >
                <div className="grab">
                    <i />
                </div>

                {!bound ? (
                    <>
                        <AppBar title={scriptTitle || pkg?.title || "案件"} sub="CASE · NOT BOUND" onClose={onClose} />
                        <div className="body">
                            <BindScreen scriptTitle={scriptTitle} onBind={() => {
                                setBoundScript({ id: scriptId, title: scriptTitle ?? "" });
                                setBound(true);
                            }} />
                        </div>
                    </>
                ) : !pkg ? (
                    <>
                        <AppBar title="案件" sub="NO CASE" onClose={onClose} />
                        <div className="body">
                            <div className="hint">这个版本里还没有案件包。</div>
                        </div>
                    </>
                ) : !session ? (
                    <>
                        <AppBar title={pkg.title} sub={`CASE ${pkg.caseNo}`} onClose={onClose} />
                        <div className="body">
                            <StartScreen pkg={pkg} onStart={startCase} />
                        </div>
                    </>
                ) : (
                    <>
                        <AppBar
                            title={screen === "home" ? pkg.title : screenTitle(screen, ev)}
                            sub={
                                screen === "home"
                                    ? `CASE ${pkg.caseNo} · ${statusLabel} · 我的视图`
                                    : screen === "evidence" && ev
                                      ? `${ev.id} · ${ev.sectionMark ?? "节选"}`
                                      : `${pkg.caseNo} · 岳霖玉`
                            }
                            onBack={screen === "home" ? undefined : () => go(screen === "result" ? "evidence" : "home")}
                            onClose={onClose}
                        />

                        {screen === "home" && <IdBar onLocked={() => setNotice("他的手机还没到手。要在剧情里拿到，才能换到他的视图。")} />}
                        {screen === "traces" && <RiskBar risk={session.risk} />}

                        <div className="body">
                            {screen === "home" && (
                                <HomeBody
                                    pkg={pkg}
                                    session={session}
                                    readableCount={readableCount}
                                    onEvidence={openEvidence}
                                    onComms={() => go("comms")}
                                />
                            )}
                            {screen === "evidence" && ev && (
                                <EvidenceBody
                                    pkg={pkg}
                                    session={session}
                                    ev={ev}
                                    noteOpen={noteOpen}
                                    noteText={noteText}
                                    onNoteText={setNoteText}
                                    onOpenNote={() => setNoteOpen(true)}
                                    onCancelNote={() => {
                                        setNoteOpen(false);
                                        setNoteText("");
                                    }}
                                    onSaveNote={() => doNote(ev.id)}
                                    onCheck={() => doCheck(ev.id)}
                                    onRequest={() => doRequest(ev.id)}
                                />
                            )}
                            {screen === "result" && ev && result && (
                                <ResultBody pkg={pkg} ev={ev} result={result} />
                            )}
                            {screen === "comms" && <CommsBody pkg={pkg} session={session} />}
                            {screen === "todos" && (
                                <TodosBody items={todoState} onPick={(t) => (t.evidenceId ? openEvidence(t.evidenceId) : setNotice("这条得在剧情里说，App 里记不了。"))} />
                            )}
                            {screen === "request" && ev && (
                                <RequestBody
                                    ev={ev}
                                    text={draftText}
                                    onChange={(v) => {
                                        setDraftText(v);
                                        const r = updateDraft(session, ev.id, v);
                                        if (r.ok) commit(r.session);
                                    }}
                                />
                            )}
                            {screen === "traces" && <TracesBody session={session} />}
                            {screen === "file" && (
                                <div>
                                    <div className="card">
                                        <div style={{ fontSize: 10, letterSpacing: ".18em", color: "var(--red)" }}>SUBMIT · 交材料</div>
                                        <h3 style={{ margin: "8px 0 6px", fontSize: 14 }}>你现在能交的，只有这些</h3>
                                        <p style={{ margin: 0, fontSize: 12, lineHeight: 1.85, color: "var(--ink-2)" }}>
                                            我的批注 {session.observations.length} 条 · 已核 {session.checkedIds.length} 份 ·
                                            可读 {readableCount}/{pkg.evidence.length} 份。
                                        </p>
                                    </div>
                                    <div className="hint">
                                        交出去的东西不会退回来。语义层立不起来、只引用前科或目击证言，庭上会被打回。
                                    </div>
                                </div>
                            )}
                            {screen === "ending" && ending && (
                                <div style={{ paddingTop: 6 }}>
                                    <div className="card">
                                        <div style={{ fontSize: 10, letterSpacing: ".18em", color: "var(--ink-3)" }}>RESULT · 结算</div>
                                        <h3 style={{ margin: "8px 0 6px", fontSize: 15 }}>{ending.title}</h3>
                                        <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.9, color: "var(--ink-2)" }}>{ending.text}</p>
                                    </div>
                                    <div className="hint">结果会作为归档的一句话由剧情接走，App 不写台词。</div>
                                </div>
                            )}

                            {screen === "home" && <InjectRow />}
                        </div>

                        <div className="bar2">
                            {screen === "home" && (
                                <>
                                    <div className="stat">
                                        <span>
                                            庭间休息 <b>{session.minutesLeft ?? "—"}</b> 分钟
                                        </span>
                                        <span>
                                            <i className="bdot" />
                                            待办 <b>{openTodos}</b>
                                        </span>
                                    </div>
                                    <button type="button" className="btn ghost" onClick={() => go("todos")}>
                                        待办
                                    </button>
                                    <button type="button" className="btn" onClick={() => go("file")}>
                                        交材料
                                    </button>
                                </>
                            )}
                            {screen === "evidence" && ev && (
                                <>
                                    <div className="stat">
                                        <span>{accessLabel(accessOf(session, ev.id))}</span>
                                        {session.checkedIds.includes(ev.id) && (
                                            <span>
                                                <i className="bdot" />
                                                核过
                                            </span>
                                        )}
                                    </div>
                                    {!canRead(accessOf(session, ev.id)) && ev.ask ? (
                                        <button type="button" className="btn" onClick={() => doRequest(ev.id)}>
                                            求这份
                                        </button>
                                    ) : ev.check && !session.checkedIds.includes(ev.id) ? (
                                        <button type="button" className="btn" onClick={() => doCheck(ev.id)}>
                                            核 · {ev.check.minutes ?? 0} 分钟
                                        </button>
                                    ) : (
                                        <button type="button" className="btn ghost" onClick={() => go("home")}>
                                            回案卷
                                        </button>
                                    )}
                                </>
                            )}
                            {screen === "result" && (
                                <button type="button" className="btn ghost" onClick={() => go("evidence")}>
                                    回材料
                                </button>
                            )}
                            {screen === "comms" && (
                                <button type="button" className="btn ghost" onClick={() => go("home")}>
                                    回案卷
                                </button>
                            )}
                            {screen === "todos" && (
                                <button type="button" className="btn ghost" onClick={() => go("home")}>
                                    回案卷
                                </button>
                            )}
                            {screen === "traces" && (
                                <button type="button" className="btn ghost" onClick={() => go("home")}>
                                    回案卷
                                </button>
                            )}
                            {screen === "request" && ev && (
                                <button
                                    type="button"
                                    className="btn"
                                    disabled={!draftText.trim()}
                                    onClick={() => {
                                        const r = markDraftSent(session, ev.id);
                                        if (r.ok) commit(r.session);
                                        onPrefillInput?.(draftText.trim());
                                        onClose();
                                    }}
                                >
                                    回剧情室去说
                                </button>
                            )}
                            {screen === "file" && (
                                <button type="button" className="btn" onClick={doSubmit}>
                                    提交
                                </button>
                            )}
                            {screen === "ending" && (
                                <button type="button" className="btn" onClick={onClose}>
                                    关闭
                                </button>
                            )}
                        </div>
                    </>
                )}

                {notice && <div className="toast">{notice}</div>}
            </div>
        </div>,
        document.body,
    );
}

// ---------------------------------------------------------------- 屏

function AppBar(props: { title: string; sub: string; onBack?: () => void; onClose: () => void }) {
    return (
        <div className="appbar">
            <div style={{ display: "flex", alignItems: "flex-start", minWidth: 0 }}>
                {props.onBack && (
                    <button type="button" className="back" onClick={props.onBack} aria-label="返回">
                        ‹
                    </button>
                )}
                <div style={{ minWidth: 0 }}>
                    <div className="t1" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {props.title}
                    </div>
                    <div className="t2">{props.sub}</div>
                </div>
            </div>
            <button type="button" className="x" onClick={props.onClose} aria-label="关闭">
                ✕
            </button>
        </div>
    );
}

function IdBar(props: { onLocked: () => void }) {
    return (
        <div className="idbar">
            <span className="lb">视图</span>
            <button type="button" className="on">
                岳霖玉
            </button>
            <button type="button" className="lk" onClick={props.onLocked}>
                🔒 皮韩宇
            </button>
            <button type="button" className="lk" onClick={props.onLocked}>
                🔒 金成帝
            </button>
        </div>
    );
}

function RiskBar(props: { risk: number }) {
    const pct = Math.max(4, Math.min(100, Math.round((props.risk / 100) * 100)));
    return (
        <div className="risk">
            <div className="lb">
                <span>Exposure · 暴露风险</span>
                <b>
                    {Math.round(props.risk)} / 100
                </b>
            </div>
            <div className="tr">
                <div className="fl" style={{ width: `${pct}%` }} />
            </div>
        </div>
    );
}

function HomeBody(props: {
    pkg: CasePackage;
    session: CaseSession;
    readableCount: number;
    onEvidence: (id: string) => void;
    onComms: () => void;
}) {
    const { pkg, session, readableCount, onEvidence, onComms } = props;
    const excerptEv = pkg.evidence.find((e) => e.excerpt && canRead(accessOf(session, e.id)));
    const comms = allComms(pkg, session);
    const myNotes = session.observations.slice(-2);
    const mySemantic = pkg.evidence.flatMap((e) => (e.notes ?? []).filter((n) => n.mine)).slice(0, 2);

    return (
        <div>
            {excerptEv?.excerpt && (
                <>
                    <Section title="Selected pages · 节选" count="1 页" />
                    <ExcerptCard ev={excerptEv} onClick={() => onEvidence(excerptEv.id)} />
                </>
            )}

            {myNotes.length > 0 && (
                <>
                    <Section title="My note · 我的批注" count={`${session.observations.length} 条`} />
                    <div className="card">
                        {myNotes.map((o, i) => (
                            <div key={`${o.at}-${i}`} className="note mine">
                                <span className="who">岳霖玉 · 语义</span>
                                {o.text}
                            </div>
                        ))}
                    </div>
                </>
            )}

            {myNotes.length === 0 && mySemantic.length > 0 && (
                <>
                    <Section title="My note · 我的批注" count="语义" />
                    <div className="card">
                        {mySemantic.map((n, i) => (
                            <div key={`${n.who}-${i}`} className="note mine">
                                <span className="who">{n.who}</span>
                                {n.text}
                            </div>
                        ))}
                    </div>
                </>
            )}

            {comms.length > 0 && (
                <>
                    <Section title="Messages · 通讯" count={`${comms.length} 条`} />
                    {comms.slice(0, 2).map((c, i) => (
                        <MsgCard key={i} from={c.from} role={c.role} at={c.at} text={c.text} />
                    ))}
                    {comms.length > 2 && (
                        <div className="vi">
                            <b onClick={onComms}>看全部 {comms.length} 条</b>
                        </div>
                    )}
                </>
            )}

            <Section title="Evidence · 证据" count={`${readableCount} / ${pkg.evidence.length}`} />
            {pkg.evidence.map((e) => (
                <EvidenceCard key={e.id} ev={e} session={session} onClick={() => onEvidence(e.id)} />
            ))}

            {pkg.timeline && pkg.timeline.length > 0 && (
                <>
                    <Section title="Timeline · 时间线" count={`${pkg.timeline[0].at}—${pkg.timeline[pkg.timeline.length - 1].at}`} />
                    <div className="tl">
                        <div className="bar" />
                        {pkg.timeline.map((n, i) => {
                            const left = pkg.timeline!.length === 1 ? 50 : 12 + (i / (pkg.timeline!.length - 1)) * 76;
                            return (
                                <div key={`${n.at}-${i}`}>
                                    <div className={`pin${n.accent ? " a" : ""}`} style={{ left: `${left}%` }} />
                                    <div className={`lb${n.accent ? " a" : ""}`} style={{ left: `${left}%` }}>
                                        {n.at} {n.label}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </>
            )}
        </div>
    );
}

function EvidenceBody(props: {
    pkg: CasePackage;
    session: CaseSession;
    ev: CaseEvidence;
    noteOpen: boolean;
    noteText: string;
    onNoteText: (v: string) => void;
    onOpenNote: () => void;
    onCancelNote: () => void;
    onSaveNote: () => void;
    onCheck: () => void;
    onRequest: () => void;
}) {
    const { pkg, session, ev } = props;
    const access = accessOf(session, ev.id);
    const readable = canRead(access);

    if (!readable) {
        return (
            <div>
                <div className="ev locked">
                    <span className="sticker">{ev.id}</span>
                    <h4>{ev.name}</h4>
                    <p>{ev.lockedNote ?? "没有权限。"}</p>
                    <div className="tail">
                        <span>{ev.sectionMark}</span>
                        <span>{accessLabel(access)}</span>
                    </div>
                </div>
                {ev.ask && (
                    <>
                        <div className="vi">
                            <b onClick={props.onRequest}>求 · {ev.ask.to === "court" ? "庭审法官" : IDENTITY_LABEL[ev.ask.to] ?? "对方"}</b>
                        </div>
                        <div className="hint">求只会生成一段话，回剧情室自己说。递到之前，这里一直是虚线卡。</div>
                    </>
                )}
            </div>
        );
    }

    return (
        <div>
            {ev.photo && (
                <div className="ph" style={{ marginBottom: 10 }}>
                    <span className="rec">● REC</span>
                    <span className="tc">
                        {ev.photo.cam} · {ev.photo.tc}
                    </span>
                </div>
            )}

            {ev.excerpt ? (
                <ExcerptCard ev={ev} />
            ) : (
                <div className="card">
                    <div style={{ fontSize: 10, letterSpacing: ".18em", color: "var(--ink-3)" }}>{ev.id} · 节选</div>
                    <p style={{ margin: "6px 0 0", fontSize: 12.5, lineHeight: 1.9 }}>{ev.desc}</p>
                </div>
            )}

            {(ev.notes ?? []).filter((n) => n.mine).map((n, i) => (
                <div key={i} className="note mine">
                    <span className="who">{n.who}</span>
                    {n.text}
                </div>
            ))}

            {session.observations
                .filter((o) => o.evidenceId === ev.id)
                .map((o, i) => (
                    <div key={`o-${i}`} className="note mine">
                        <span className="who">岳霖玉 · 我记的</span>
                        {o.text}
                    </div>
                ))}

            <div className="vi">
                <b className="mut">{accessLabel(access)}</b>
                {ev.check && (
                    <b onClick={props.onCheck} style={session.checkedIds.includes(ev.id) ? { opacity: 0.5 } : undefined}>
                        {session.checkedIds.includes(ev.id) ? "已核过" : `核 · ${ev.check.minutes ?? 0} 分钟`}
                    </b>
                )}
                {!props.noteOpen && <b onClick={props.onOpenNote}>记一条</b>}
            </div>

            {props.noteOpen && (
                <div style={{ marginTop: 10 }}>
                    <textarea
                        className="ta"
                        rows={3}
                        maxLength={60}
                        placeholder="一句话，60 字以内（会挂在这份材料上）"
                        value={props.noteText}
                        onChange={(e) => props.onNoteText(e.target.value)}
                    />
                    <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                        <button type="button" className="btn ghost" onClick={props.onCancelNote}>
                            算了
                        </button>
                        <button type="button" className="btn" onClick={props.onSaveNote} disabled={!props.noteText.trim()}>
                            记下 · 2 分钟
                        </button>
                    </div>
                </div>
            )}

            <div className="hint">这句话只有你自己看得到。要不要提给崔检，是另一件事。</div>
        </div>
    );
}

function ResultBody(props: { pkg: CasePackage; ev: CaseEvidence; result: { text: string; spent: number } }) {
    const { pkg, ev, result } = props;
    const gloss = pkg.glossary?.[0];
    return (
        <div>
            <div className="sec">
                <span>Evidence · 核出来的</span>
                <i />
            </div>
            <div className="ev">
                <span className="sticker">{ev.id} · 已核</span>
                <h4>{ev.check?.label ?? "核对"}</h4>
                <p>{result.text}</p>
                <div className="tail">
                    <span>{ev.sectionMark}</span>
                    <span>{result.spent > 0 ? `扣 ${result.spent} 分钟` : "没扣时间"}</span>
                </div>
            </div>
            {gloss && (
                <div className="gloss">
                    <b>{gloss.title}</b>
                    <p>{gloss.text}</p>
                </div>
            )}
            <div className="hint">核过的东西不会变。想写进批注，回材料页点「记一条」。</div>
        </div>
    );
}

function CommsBody(props: { pkg: CasePackage; session: CaseSession }) {
    const all = allComms(props.pkg, props.session);
    return (
        <div>
            <div className="sec">
                <span>Messages · 通讯</span>
                <i />
                <em>{all.length} 条</em>
            </div>
            {all.map((c, i) => (
                <MsgCard key={i} from={c.from} role={c.role} at={c.at} text={c.text} />
            ))}
            <div className="hint">这些都是别人塞来的。你回不了 —— 要回就在剧情室里回。</div>
        </div>
    );
}

function TodosBody(props: {
    items: { todo: CaseTodo; done: boolean }[];
    onPick: (t: CaseTodo) => void;
}) {
    return (
        <div>
            <div className="sec">
                <span>Open items · 待办</span>
                <i />
                <em>
                    {props.items.filter((i) => !i.done).length} / {props.items.length}
                </em>
            </div>
            {props.items.map((it, i) => (
                <button key={i} type="button" className={`todo${it.done ? " done" : ""}`} onClick={() => props.onPick(it.todo)}>
                    <span className="k">{it.todo.key}</span>
                    <span className="txt">
                        {it.todo.text}
                        <span className="why">{it.done ? "已办" : it.todo.why}</span>
                    </span>
                    <span className="go">›</span>
                </button>
            ))}
            <div className="hint">待办只列她还惦记的，不替她判断轻重。</div>
        </div>
    );
}

function RequestBody(props: { ev: CaseEvidence; text: string; onChange: (v: string) => void }) {
    const target = props.ev.ask?.to ?? "court";
    return (
        <div>
            <div className="card">
                <div style={{ fontSize: 10, letterSpacing: ".18em", color: "var(--ink-3)" }}>要说的人</div>
                <div style={{ marginTop: 6, fontSize: 14, fontWeight: 600 }}>
                    {IDENTITY_LABEL[target] ?? "对方"} <span style={{ fontSize: 11, color: "var(--ink-3)", fontWeight: 400 }}>· {IDENTITY_ROLE[target] ?? ""}</span>
                </div>
                <p style={{ margin: "6px 0 0", fontSize: 11.5, lineHeight: 1.85, color: "var(--ink-2)" }}>
                    想调 {props.ev.name}。话说得太硬会被驳，太软又像求人。
                </p>
            </div>

            <div className="sec">
                <span>你要说的话</span>
                <i />
                <em>可以改</em>
            </div>
            <textarea className="ta" rows={4} value={props.text} onChange={(e) => props.onChange(e.target.value)} />

            <div className="hint">App 不会替你发出去。这段话会填进剧情室的输入框，按不按发送，你自己决定。</div>
        </div>
    );
}

function TracesBody(props: { session: CaseSession }) {
    const traces = props.session.traces;
    return (
        <div>
            <div className="sec">
                <span>Mark · 痕迹</span>
                <i />
                <em>{traces.length} 次</em>
            </div>
            {traces.length === 0 && <div className="hint">还没有痕迹。翻不该翻的东西，才会留下。</div>}
            {traces.map((t, i) => (
                <div key={`${t.at}-${i}`} className="trace">
                    <span className="k">MARK</span>
                    <span className="tx">
                        <b>{t.text}</b>
                    </span>
                    <span className="lk">🔒</span>
                </div>
            ))}
            <div className="hint">痕迹只能减分，不能删。「只是看一眼」也是越界 —— 生活场景和案子记在同一本账上。</div>
            <div className="sec">
                <span>Who knows · 谁知道</span>
                <i />
            </div>
            <div className="card">
                <div className="note">
                    <span className="who">他们看到的你</span>
                    一个在法庭上帮人说话的人。
                </div>
                <div className="note mine">
                    <span className="who">你实际做的</span>
                    已经翻了 0 份不该翻的东西 · 留了 {traces.length} 条痕迹。
                </div>
            </div>
        </div>
    );
}

function StartScreen(props: { pkg: CasePackage; onStart: () => void }) {
    const { pkg } = props;
    return (
        <div>
            <div className="card" style={{ marginTop: 4 }}>
                <div style={{ fontSize: 9, letterSpacing: ".2em", color: "var(--red)" }}>FROM · {pkg.meta.deliveredBy}</div>
                <h3 style={{ margin: "8px 0 6px", fontSize: 14 }}>{pkg.title}</h3>
                <p style={{ margin: 0, fontSize: 12, lineHeight: 1.85, color: "var(--ink-2)" }}>{pkg.meta.deliveredLine}</p>
                <div style={{ marginTop: 10, display: "flex", justifyContent: "space-between", fontSize: 10, color: "var(--ink-3)" }}>
                    <span>{pkg.caseNo}</span>
                    <span>{pkg.meta.date}</span>
                </div>
            </div>
            <div className="hint">开案以后，这一份就是你能看的全部。没给的页、没给的卷，都在别人手里。</div>
            <button type="button" className="btn" style={{ width: "100%", marginTop: 12 }} onClick={props.onStart}>
                进案卷
            </button>
            <InjectRow />
        </div>
    );
}

function BindScreen(props: { scriptTitle?: string; onBind: () => void }) {
    return (
        <div>
            <div className="card" style={{ marginTop: 4 }}>
                <div style={{ fontSize: 9, letterSpacing: ".2em", color: "var(--ink-3)" }}>CASE · 未绑定</div>
                <h3 style={{ margin: "8px 0 6px", fontSize: 14 }}>本剧本还没开案</h3>
                <p style={{ margin: 0, fontSize: 12, lineHeight: 1.85, color: "var(--ink-2)" }}>
                    一个剧本只认一个绑定。绑上之后，剧情那边才知道你手上这桩案子 —— 每轮多读一段案件状态（≤600 字），案结了就自动停。
                </p>
                <div style={{ marginTop: 10, fontSize: 10, color: "var(--ink-3)" }}>绑的是「{props.scriptTitle || "当前剧本"}」</div>
            </div>
            <button type="button" className="btn" style={{ width: "100%", marginTop: 12 }} onClick={props.onBind}>
                就绑这个剧本
            </button>
        </div>
    );
}

function InjectRow() {
    const [on, setOn] = useState(() => isInjectEnabled());
    return (
        <div className="row" style={{ cursor: "default", marginTop: 12 }}>
            <div style={{ flex: 1 }}>
                <div className="name">案件状态进剧情</div>
                <div className="meta">开着才让剧情知道这桩案子；结案后自动不再读。</div>
            </div>
            <Toggle
                checked={on}
                onChange={(v) => {
                    setOn(v);
                    setInjectEnabled(v);
                }}
            />
        </div>
    );
}

// ---------------------------------------------------------------- 零件

function Section(props: { title: string; count?: string }) {
    return (
        <div className="sec">
            <span>{props.title}</span>
            <i />
            {props.count && <em>{props.count}</em>}
        </div>
    );
}

function ExcerptCard(props: { ev: CaseEvidence; onClick?: () => void }) {
    const { ev } = props;
    const ex = ev.excerpt;
    if (!ex) return null;
    const inner = (
        <div className="excerpt" style={{ marginBottom: 8 }}>
            <div className="head">
                <b>{ex.head}</b>
                <span className="pg">{ex.pages}</span>
            </div>
            <div className="doc">
                {ex.blocks.map((b, i) =>
                    b.kind === "gap" ? (
                        <div key={i} className="gap">
                            <i />
                            <span>{b.text}</span>
                            <i />
                        </div>
                    ) : (
                        <p key={i} className={b.kind === "q" ? "q" : undefined}>
                            {b.text}
                        </p>
                    ),
                )}
            </div>
        </div>
    );
    if (!props.onClick) return inner;
    return (
        <button
            type="button"
            onClick={props.onClick}
            style={{ display: "block", width: "100%", textAlign: "left", background: "none", border: "none", padding: 0, font: "inherit", color: "inherit", cursor: "pointer" }}
        >
            {inner}
        </button>
    );
}

function EvidenceCard(props: { ev: CaseEvidence; session: CaseSession; onClick: () => void }) {
    const { ev, session } = props;
    const access = accessOf(session, ev.id);
    const readable = canRead(access);
    const checked = session.checkedIds.includes(ev.id);
    if (!readable) {
        return (
            <div className="ev locked">
                <span className="sticker">{ev.id}</span>
                <h4>{ev.name}</h4>
                <p>{ev.lockedNote ?? "没有权限。"}</p>
                <div className="tail">
                    <span>{ev.sectionMark}</span>
                    <span className={`chip open`}>{accessLabel(access)}</span>
                </div>
            </div>
        );
    }
    return (
        <button type="button" className="ev" onClick={props.onClick}>
            <span className="sticker">{ev.id}</span>
            <h4>{ev.name}</h4>
            <p style={{ overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" }}>{ev.desc}</p>
            <div className="tail">
                <span>
                    {ev.tailLeft ?? ev.sectionMark ?? ""}
                </span>
                <span className={`chip ${checked ? "done" : "open"}`}>{checked ? "核过" : accessLabel(access)}</span>
            </div>
        </button>
    );
}

function MsgCard(props: { from: string; role?: string; at: string; text: string }) {
    return (
        <div className="msg">
            <div className="av">{props.from.slice(0, 1)}</div>
            <div className="bd">
                <div className="who">
                    {props.from}
                    {props.role ? ` · ${props.role}` : ""} · {props.at}
                </div>
                <p>{props.text}</p>
            </div>
        </div>
    );
}

// ---------------------------------------------------------------- 工具

function accessLabel(a: string): string {
    if (a === "granted") return "已授权";
    if (a === "pending") return "待授权";
    if (a === "obtained") return "非常规";
    return "锁";
}

function screenTitle(screen: Screen, ev?: CaseEvidence): string {
    if (screen === "evidence") return ev?.name ?? "材料";
    if (screen === "result") return "核出来的";
    if (screen === "comms") return "通讯";
    if (screen === "todos") return "待办";
    if (screen === "request") return "求";
    if (screen === "traces") return "痕迹与风险";
    if (screen === "file") return "交材料";
    if (screen === "ending") return "结算";
    return "案件";
}

function allComms(pkg: CasePackage, session: CaseSession): { from: string; role?: string; at: string; text: string }[] {
    const preset = (pkg.comms ?? []).map((c) => ({ from: c.from, role: c.role, at: c.at, text: c.text }));
    const live = session.comms.map((c) => {
        const isMe = c.from === session.identity;
        const time = new Date(c.at);
        const hh = String(time.getHours()).padStart(2, "0");
        const mm = String(time.getMinutes()).padStart(2, "0");
        return {
            from: isMe ? "我" : IDENTITY_LABEL[c.from] ?? "剧情",
            role: isMe ? "" : IDENTITY_ROLE[c.from] ?? "",
            at: `${hh}:${mm}`,
            text: c.text,
        };
    });
    return [...preset, ...live];
}

function isTodoDone(pkg: CasePackage, session: CaseSession, t: CaseTodo): boolean {
    if (!t.evidenceId) return session.observations.length > 0;
    const access = accessOf(session, t.evidenceId);
    if (t.action === "read") return canRead(access);
    if (t.action === "check") return session.checkedIds.includes(t.evidenceId);
    if (t.action === "ask") return canRead(access) || session.drafts.some((d) => d.evidenceId === t.evidenceId && d.sent);
    return session.observations.some((o) => o.evidenceId === t.evidenceId);
}
