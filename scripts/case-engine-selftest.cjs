// 案件引擎纯函数自测（不碰 kv / React）。跑法：
//   npx tsc -p scripts/tsconfig.selftest.json
//   node scripts/case-engine-selftest.cjs
// 结束后可删 .tmp-case-test。
const { EXIT9_INVALID_NODS: pkg } = require("../.tmp-case-test/case-engine/cases/exit9_invalid_nods.js");
const E = require("../.tmp-case-test/case-engine/engine.js");

let pass = 0;
let fail = 0;
function ok(name, cond, extra) {
    if (cond) { pass += 1; console.log("PASS", name); }
    else { fail += 1; console.log("FAIL", name, extra === undefined ? "" : extra); }
}

let s = E.createSession(pkg, "script-x", "wolinyu", 1000);
ok("初始授权 granted", s.access["E-01"] === "granted" && s.access["E-05"] === "granted");
ok("初始授权 pending", s.access["E-03"] === "pending" && s.access["E-06"] === "pending");
ok("初始分钟 12", s.minutesLeft === 12, s.minutesLeft);

let r = E.checkEvidence(pkg, s, "E-03", 2000);
ok("未授权不能核", r.ok === false, r.reason);

r = E.checkEvidence(pkg, s, "E-01", 2000);
ok("核 E-01 成功", r.ok === true && r.value.includes("抓腕"));
ok("核 E-01 扣 3 分钟", r.session.minutesLeft === 9, r.session.minutesLeft);
ok("核过记入 checked", r.session.checkedIds.includes("E-01"));
s = r.session;

const again = E.checkEvidence(pkg, s, "E-01", 3000);
ok("重复核不重复扣分", again.session.minutesLeft === 9 && again.value === r.value);

r = E.receiveEvidence(s, "E-03", 4000);
ok("投递后 granted", r.session.access["E-03"] === "granted");
s = r.session;
r = E.checkEvidence(pkg, s, "E-03", 5000);
ok("E-03 核扣 4 分钟", r.session.minutesLeft === 5, r.session.minutesLeft);
s = r.session;

const d0 = E.requestEvidence(pkg, s, "E-06", 6000);
ok("求生成草稿", d0.ok === true && d0.session.drafts.length === 1);
ok("草稿默认未发送", d0.session.drafts[0].sent === false);
s = E.updateDraft(d0.session, "E-06", "金警官，记录给我一份。", 6500).session;
const sent = E.markDraftSent(s, "E-06", 7000);
ok("发送后记入通讯", sent.ok === true && sent.session.comms.length === 1 && sent.session.drafts[0].sent === true);
ok("发送后转为 pending", sent.session.access["E-06"] === "pending", sent.session.access["E-06"]);
s = sent.session;

const obs = E.recordObservation(s, "  抓腕帧在护箱之后   多出来的空白   ", "E-01", 1, 8000);
ok("观察压缩空白并截断", obs.value.length <= 60 && !obs.value.includes("\n"), obs.value);
s = obs.session;

const todos = E.computeTodos(pkg, s);
ok("待办四格", todos.length === 4 && todos.find((t) => t.id === "核").done === true && todos.find((t) => t.id === "记").done === true);

// 结局 A：只引用断链（red herring）、语义层没立起来 → rejected
let onlyRed = E.createSession(pkg, "script-x", "wolinyu", 9000);
onlyRed = E.recordObservation(onlyRed, "旧档案有一页，像是前科", "F-01", 0, 9100).session;
ok("只引用断链 → rejected", E.computeEnding(pkg, onlyRed) === "rejected", E.computeEnding(pkg, onlyRed));

// 结局 B：核过 E-03 + E-06 + 语义层两份 → filed
let full = E.receiveEvidence(s, "E-06", 10000).session;
full = E.checkEvidence(pkg, full, "E-06", 10100).session;
full = E.checkEvidence(pkg, full, "E-05", 10200).session;
ok("语义层覆盖 2 份", ["E-03", "E-05"].every((id) => full.checkedIds.includes(id)));
ok("完整走完 → filed", E.computeEnding(pkg, full) === "filed", E.computeEnding(pkg, full));

const sub = E.submitCase(pkg, full, 11000);
ok("结案写入 filed", sub.session.submitted === true && sub.session.status === "filed");
ok("结案返回判法文本", sub.value.text.length > 0);

// 结局 C：什么都没做 → rejected（不算惩罚，待办保留）
const fresh = E.createSession(pkg, "script-x", "wolinyu", 12000);
ok("空白开局 → rejected", E.computeEnding(pkg, fresh) === "rejected");

// 真相不进任何可读文本
const blob = JSON.stringify([todos, sub.value]);
ok("材料正文里没有真相原文", !JSON.stringify(pkg.evidence).includes("保安先动手") && !blob.includes("保安先动手"), "truth 泄漏");

// ---------------------------------------------------------------- 剧情 → App
const L = require("../.tmp-case-test/case-engine/link.js");

let linkBase = E.createSession(pkg, "script-x", "wolinyu", 20000);
linkBase = E.requestEvidence(pkg, linkBase, "E-03", 20100).session;
linkBase = E.updateDraft(linkBase, "E-03", "崔检察官，第一次讯问的录像能给我一份吗。", 20200).session;
linkBase = E.markDraftSent(linkBase, "E-03", 21000).session;

const early = L.syncStoryDeliveries(pkg, linkBase, [{ content: "崔永进：这份讯问录像我调出来了。", timestamp: new Date(9000).toISOString() }], 22000);
ok("求之前的回合不解锁", early.deliveries.length === 0 && early.session.access["E-03"] === "pending");

const refusal = L.syncStoryDeliveries(pkg, linkBase, [{ content: "崔永进：讯问录像我暂时不能给你。", timestamp: new Date(22000).toISOString() }], 23000);
ok("拒绝句不解锁", refusal.deliveries.length === 0 && refusal.session.access["E-03"] === "pending");

const noMention = L.syncStoryDeliveries(pkg, linkBase, [{ content: "崔永进：下雨了，早点回去。", timestamp: new Date(22000).toISOString() }], 23000);
ok("不提材料不解锁", noMention.deliveries.length === 0 && noMention.session.access["E-03"] === "pending");

const gave = L.syncStoryDeliveries(pkg, linkBase, [{ content: "崔永进：这份讯问录像我调出来了，你拿去看。", timestamp: new Date(22000).toISOString() }], 24000);
ok("剧情递到 → 递到面前", gave.deliveries.length === 1 && gave.session.materials["E-03"].state === "offered", gave.session.materials["E-03"]);
ok("递到留一条通讯", gave.session.comms.some((c) => c.source === "story" && c.text.includes("录像")));
ok("递到还没收下，不能核", E.checkEvidence(pkg, gave.session, "E-03", 24500).ok === false);
const accd = E.acceptMaterial(gave.session, "E-03", undefined, 24600).session;
ok("收下后才到手", accd.access["E-03"] === "granted");
const opd = E.openMaterial(accd, "E-03", 24700).session;
ok("打开后才可核", E.checkEvidence(pkg, opd, "E-03", 25000).ok === true);

// 打回后剧情再递：第二次递出（offerCount +1）
let reOffer = E.declineMaterial(gave.session, "E-03", undefined, 26000).session;
const second = L.syncStoryDeliveries(pkg, reOffer, [{ content: "崔永进：这份讯问录像你拿着吧。", timestamp: new Date(27000).toISOString() }], 28000);
ok("打回后能再递", second.deliveries.length === 1 && second.session.materials["E-03"].state === "offered");
ok("再递次数 +1", second.session.materials["E-03"].offerCount === 2, second.session.materials["E-03"].offerCount);

const unasked = L.syncStoryDeliveries(pkg, E.createSession(pkg, "script-x", "wolinyu", 26000), [{ content: "崔永进：值班表我调出来了，你看看。", timestamp: new Date(27000).toISOString() }], 28000);
ok("没求过不递", unasked.deliveries.length === 0 && unasked.session.access["E-06"] === "pending");

// 汇总与退出放到文件最后（五态用例之后）
// ---------------------------------------------------------------- 材料五态（2026-12-02）
let five = E.createSession(pkg, "script-x", "wolinyu", 20000);
ok("开局在手上的算「未拆封」", five.materials["E-01"]?.state === "held", five.materials["E-01"]);
ok("没到手的不算材料", five.materials["E-06"] === undefined);
ok("未拆封看不到正文", E.canViewMaterial(five, "E-01") === false);
ok("没到手不能打开", E.openMaterial(five, "E-06", 20100).ok === false);

let opened = E.openMaterial(five, "E-01", 20200).session;
ok("打开后为已读", opened.materials["E-01"].state === "opened");
ok("已读能看正文", E.canViewMaterial(opened, "E-01") === true);
ok("已读不能再递", E.offerMaterial(opened, "E-01", 20300).ok === false);
ok("未读不能归档", E.archiveMaterial(opened, "E-05", 20400).ok === false);
const archived = E.archiveMaterial(opened, "E-01", 20500).session;
ok("已读可以归档", archived.materials["E-01"].state === "archived");
ok("归档后仍能看", E.canViewMaterial(archived, "E-01") === true);

// 递来 → 打回 → 再递 → 收下 → 打开（E-06 开局不在手上）
const offer = E.offerMaterial(archived, "E-06", 21000);
ok("递来成功", offer.ok === true && offer.session.materials["E-06"].state === "offered");
ok("递来未收下不能打开", E.openMaterial(offer.session, "E-06", 21100).ok === false);
ok("递来的会进待决定清单", E.pendingOffers(offer.session).some((m) => m.evidenceId === "E-06"));

const dec = E.declineMaterial(offer.session, "E-06", undefined, 21200);
ok("打回成功并带草稿", dec.ok === true && (dec.value ?? "").length > 0);
ok("打回后为 declined", dec.session.materials["E-06"].state === "declined");
ok("打回后不能收下", E.acceptMaterial(dec.session, "E-06", undefined, 21300).ok === false);
ok("打回后不能打开", E.openMaterial(dec.session, "E-06", 21400).ok === false);

const re = E.offerMaterial(dec.session, "E-06", 21500);
ok("打回后可以再递", re.ok === true && re.session.materials["E-06"].state === "offered");
ok("再递次数 +1", re.session.materials["E-06"].offerCount === 2, re.session.materials["E-06"].offerCount);

const acc = E.acceptMaterial(re.session, "E-06", "我先收下，等下我细看。", 21700);
ok("收下后为 held", acc.session.materials["E-06"].state === "held");
ok("收下顺带给权限", acc.session.access["E-06"] === "granted", acc.session.access["E-06"]);
ok("收下后不能打回", E.declineMaterial(acc.session, "E-06", undefined, 21800).ok === false);
ok("收下后可以打开", E.openMaterial(acc.session, "E-06", 21900).ok === true);
ok("未拆封清单里有东西", E.unopenedMaterials(five).length > 0);

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
