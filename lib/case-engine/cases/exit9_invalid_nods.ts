// lib/case-engine/cases/exit9_invalid_nods.ts
// 测试案《九号出口 · 无效点头》（借鉴真实案件类型的虚构案，细节全虚构、不指向真人）。
// 只锁四根桩：真相 / 关键材料（含节选正文）/ 三层争点 / 结局判法。
// 其余（谁怎么递、庭上怎么争、说什么话）由剧情 AI 现场写 —— AI 不许新增证据、不许改正文。

import type { CasePackage } from "../types";
import { createPaperDoc } from "../../paper-studio/presets";

/**
 * E-02 的真纸：直接拿制版台的「讯问笔录」套版，再把这张案子的值填进去。
 * 纸与材料从此是同一份数据（2026-12-02）——改纸就是改材料，不会两头对不上。
 */
const E02_PAPER = {
    ...createPaperDoc("police"),
    // 抬头写本案实际机关：案子发生在西大门署，不是预设的首尔铜雀警察署
    orgName: "西大门警察署",
    orgKo: "서대문경찰서",
    title: "讯问笔录",
    titleSub: "피의자신문조서",
    no: "2027-형제-0147",
    pageLabel: "p.2 / 5",
    date: "2027. 03. 12.",
    meta: [
        { k: "案件编号", kSub: "사건번호", v: "2027-형제-0147" },
        { k: "嫌疑人", kSub: "피의자", v: "吴世理" },
        { k: "讯问日时", kSub: "신문일시", v: "2027. 03. 12. 01:10 ~ 02:40" },
        { k: "讯问人", kSub: "신문자", v: "警査 金成帝" },
        { k: "翻译", kSub: "통역", v: "（未入镜 / 栏位空）" },
    ],
    blocks: [
        { type: "p" as const, text: "23:41:07　警查金成帝到场。「움직이지 마」两次。对方未应答。" },
        { type: "gap" as const, text: "—— p.3 · p.4 未提供 ——" },
        { type: "q" as const, text: "问：是你先动手的吗。" },
        { type: "p" as const, text: "嫌疑人点头。" },
        { type: "gap" as const, text: "—— p.5 之后未提供 ——" },
        { type: "p" as const, text: "记录：嫌疑人点头承认先动手。" },
    ],
    signs: [
        { k: "嫌疑人", kSub: "피의자", v: "（指印）", style: "ink" as const },
        { k: "讯问人", kSub: "신문자", v: "警査 金成帝", font: "seongje" as const },
        { k: "翻译", kSub: "통역", v: "", style: "ink" as const },
    ],
    footer: "",
};

/**
 * E-02 三人各自手里的原件：同一份讯问笔录，落到谁手里只拿到自己那几页。
 * 三人拼起来才是完整版（见 E02_MERGED_PAPER）。
 */
const E02_PAPER_BY_OWNER = {
    // 我（岳霖玉）：只有翻译那一栏和签字页那几页
    wolinyu: {
        ...E02_PAPER,
        pageLabel: "p.2 / 5",
        blocks: [
            { type: "p" as const, text: "23:41:07　警查金成帝到场。「움직이지 마」两次。对方未应答。" },
            { type: "gap" as const, text: "—— p.3 · p.4 未提供 ——" },
            { type: "p" as const, text: "签名栏：办案警员、被告指印。翻译栏：空。" },
        ],
    },
    // 皮韩宇（检方）：拿到的是讯问的问答部分
    pi: {
        ...E02_PAPER,
        pageLabel: "p.3 / 5",
        blocks: [
            { type: "gap" as const, text: "—— p.1 · p.2 未提供 ——" },
            { type: "q" as const, text: "问：是你先动手的吗。" },
            { type: "p" as const, text: "嫌疑人点头。" },
            { type: "gap" as const, text: "—— p.4 · p.5 未提供 ——" },
        ],
    },
    // 金成帝（警方）：自己做的笔录，从头到尾都有
    kim: {
        ...E02_PAPER,
        pageLabel: "p.2 / 5",
        blocks: [
            { type: "p" as const, text: "23:41:07　警查金成帝到场。「움직이지 마」两次。对方未应答。" },
            { type: "gap" as const, text: "—— p.3 · p.4 未提供 ——" },
            { type: "q" as const, text: "问：是你先动手的吗。" },
            { type: "p" as const, text: "嫌疑人点头。" },
            { type: "gap" as const, text: "—— p.5 之后未提供 ——" },
            { type: "p" as const, text: "记录：嫌疑人点头承认先动手。" },
        ],
    },
};

/**
 * E-02 的共识合并件：金成帝那几页原件 + 我在翻译栏看到的。
 * 原件页码跳号（缺 1、4、5 页），并进共识后补齐；每段正文用荧光笔标出是谁那份。
 */
const E02_MERGED_PAPER = {
    ...E02_PAPER,
    pageLabel: "p.1 — 5 / 5",
    blocks: [
        { type: "hl" as const, text: "到场与制止", source: "金成帝" },
        { type: "p" as const, text: "23:40:58　接报 9 号出口有人争执，出警两人到场。", source: "金成帝" },
        { type: "p" as const, text: "23:41:07　警查金成帝到场。「음직이지 마」两次。对方未应答。", source: "金成帝" },
        { type: "hl" as const, text: "口头问答", source: "金成帝" },
        { type: "q" as const, text: "问：是你先动手的吗。", source: "金成帝" },
        { type: "p" as const, text: "嫌疑人点头。", source: "金成帝" },
        { type: "hl" as const, text: "点头的实际节奏", source: "我" },
        { type: "p" as const, text: "点头三次，间隔约零点八秒。", source: "我" },
        { type: "hl" as const, text: "记录与签名", source: "金成帝" },
        { type: "p" as const, text: "记录：嫌疑人点头承认先动手。签名栏：办案警员、被告指印。", source: "金成帝" },
        { type: "hl" as const, text: "翻译栏", source: "我" },
        { type: "p" as const, text: "翻译一栏空白，签名栏也空。全卷没有一处注明使用何种沟通方式。", source: "我" },
        { type: "gap" as const, text: "—— 缺页已补齐，无未提供页 ——" },
    ],
};

/**
 * E-06 的真纸：讯问在场人员记录（一张值班表）。
 */
const E06_PAPER = {
    ...createPaperDoc("police_duty"),
    // 同上：值班表也是西大门署出的，抬头不能跟预设走
    orgName: "西大门警察署",
    orgKo: "서대문경찰서",
    title: "在场人员记录",
    titleSub: "참석자 명부",
    no: "2027-형제-0147",
    pageLabel: "p.1 / 1",
    date: "2027. 03. 12.",
    meta: [
        { k: "案件编号", kSub: "사건번호", v: "2027-형제-0147" },
        { k: "讯问日时", kSub: "신문일시", v: "2027. 03. 12. 01:10" },
        { k: "在场人员", kSub: "참석자", v: "办案警员 2 名、值班组长 1 名" },
        { k: "翻译", kSub: "통역", v: "（栏位空白）" },
    ],
    blocks: [
        { type: "p" as const, text: "在场人员一栏：办案警员两名、值班组长一名。" },
        { type: "q" as const, text: "备注：嫌疑人可以正常沟通。" },
        { type: "gap" as const, text: "—— 未注明依据与沟通方式 ——" },
    ],
};

/**
 * E-06 三人各自手里的原件：值班表是警方的，其他人只拿到片段。
 */
const E06_PAPER_BY_OWNER = {
    // 我（岳霖玉）：只拿到翻译那栏相关的片段
    wolinyu: {
        ...E06_PAPER,
        pageLabel: "节选",
        blocks: [
            { type: "p" as const, text: "在场人员一栏：办案警员两名、值班组长一名。" },
            { type: "gap" as const, text: "—— 备注栏未提供 ——" },
            { type: "p" as const, text: "翻译一栏：空白。" },
        ],
    },
    // 皮韩宇（检方）：没有检方人员出席这场讯问，他只拿到自己问的那一栏
    pi: {
        ...E06_PAPER,
        pageLabel: "节选",
        blocks: [
            { type: "gap" as const, text: "—— 名单栏未提供 ——" },
            { type: "p" as const, text: "翻译一栏：空白。" },
            { type: "gap" as const, text: "—— 备注栏未提供 ——" },
        ],
    },
    // 金成帝（警方）：自己填的表，全都在
    kim: {
        ...E06_PAPER,
    },
};

/**
 * E-06 的共识合并件：金成帝那份值班表原件，加上我在翻译栏看到的。
 * 备注是金成帝自己写的，不是别人提供的信息——所以归金成帝。
 */
const E06_MERGED_PAPER = {
    ...E06_PAPER,
    pageLabel: "p.1 / 1（并后）",
    blocks: [
        { type: "hl" as const, text: "在场名单", source: "金成帝" },
        { type: "p" as const, text: "在场人员一栏：办案警员两名（金成帝、朴某）、值班组长一名。", source: "金成帝" },
        { type: "hl" as const, text: "备注", source: "金成帝" },
        { type: "q" as const, text: "备注：嫌疑人可以正常沟通。", source: "金成帝" },
        { type: "hl" as const, text: "翻译栏", source: "我" },
        { type: "p" as const, text: "翻译一栏空白，签名栏也空。", source: "我" },
        { type: "p" as const, text: "备注没有注明依据，也没有写用什么方式沟通。", source: "我" },
    ],
};

/**
 * E-01 的实物：打印出来的监控截图（cctv_frame）。
 * 机位写在 no 里烧在左上，时间码是 time 块烧在右下。
 */
const E01_PAPER = {
    ...createPaperDoc("cctv_frame"),
    no: "CAM 07",
    blocks: [{ type: "time" as const, text: "23:41:12" }],
};

/**
 * E-04 诊断书：套制版台「诊断书」模板（医院公文、圆章、official 版式）。
 * 受伤的是被抓腕拖行的被告吴世理（保安车东勋先动手），不是车东勋本人，所以患者写吴世理。
 */
const E04_PAPER = {
    ...createPaperDoc("medical"),
    orgName: "首尔圣母医院",
    orgKo: "서울성모병원",
    title: "诊　断　书",
    titleSub: "진단서",
    no: "2027-응급-0312",
    pageLabel: "急诊记录 · 节选",
    date: "2027. 03. 12.",
    meta: [
        { k: "患者姓名", kSub: "환자 성명", v: "吴世理" },
        { k: "出生日期", kSub: "생년월일", v: "1996. 08. 04." },
        { k: "就诊日时", kSub: "진료일시", v: "2027. 03. 12. 02:55" },
        { k: "科别", kSub: "진료과", v: "急诊医学科" },
        { k: "病名", kSub: "병명", v: "左腕舟骨骨裂（未移位）" },
        { k: "用途", kSub: "용도", v: "侦查参考用" },
    ],
    blocks: [
        { type: "hl" as const, text: "医　见", sub: "소　견" },
        { type: "p" as const, text: "左腕舟骨骨裂，未移位，石膏固定四到六周。" },
        { type: "p" as const, text: "备注：腕部皮肤有环状淤痕，符合被握住后挣脱，不符合推倒时用手撑地。伤在腕，不在掌。" },
    ],
    signs: [
        { k: "医师姓名", kSub: "의사 성명", v: "朴在勋", font: "other" as const },
        { k: "执照编号", kSub: "면허번호", v: "第 1102-0345 号" },
    ],
    footer: "",
};

/**
 * E-05 写字板照片：套制版台「现场照片」相纸模板；画面＝被告当夜在写字板上写的辩解。
 */
const E05_PAPER = {
    ...createPaperDoc("photo"),
    // 当夜 00:07 在警署门口拍的：抬头必须跟本案一致（西大门署），不照搬预设的铜雀署
    orgName: "西大门警察署",
    orgKo: "서대문경찰서",
    title: "写字板 · 现场照片",
    titleSub: "현장 사진",
    no: "00:07",
    pageLabel: "",
    date: "2027. 03. 12.",
    meta: [
        { k: "拍摄时间", kSub: "촬영시각", v: "2027. 03. 12. 00:07" },
        { k: "拍摄对象", kSub: "대상", v: "吴世理手中的写字板" },
        { k: "拍摄人", kSub: "촬영자", v: "（不详）" },
    ],
    blocks: [
        { type: "q" as const, text: "「我点头只是在说我听到了。请更正笔录。」" },
        { type: "gap" as const, text: "—— 下半行没拍全 ——" },
    ],
    signs: [],
    footer: "",
    scene: "clipboard" as const,
};

/** E-03 第一次讯问录像：套「监控截图」模板（画面就是纸，机位与时间码烧在画面里） */
const E03_PAPER = {
    ...createPaperDoc("cctv_frame"),
    title: "讯问录像 · 截图",
    no: "讯问室 CAM-2",
    blocks: [{ type: "time" as const, text: "08:03" }],
    date: "2027. 03. 12.",
};

/** F-01 2024 年商铺纠纷记录：套「报案回执」模板；报警人栏是被告本人（不是被报警人） */
const F01_PAPER = {
    ...createPaperDoc("police_report"),
    orgName: "西大门警察署",
    orgKo: "서대문경찰서",
    title: "报案受理回执",
    titleSub: "신고 접수증",
    no: "2024-형제-0912",
    pageLabel: "旧档 · 节选",
    date: "2024. 09. 12.",
    meta: [
        { k: "报案人", kSub: "신고인", v: "吴世理" },
        { k: "受理日", kSub: "접수일", v: "2024. 09. 12." },
        { k: "事由", kSub: "사건", v: "商铺货箱失窃" },
    ],
    blocks: [
        { type: "p" as const, text: "报案人一栏：吴世理。事由：替店主寻找被偷的货箱。" },
        { type: "gap" as const, text: "—— 卷宗只留这一页，前后缺 ——" },
    ],
    signs: [],
    footer: "",
};

/** F-02 30 米外目击者陈述：套「陈述笔录」模板；匿名 112 记录 */
const F02_PAPER = {
    ...createPaperDoc("police_statement"),
    orgName: "西大门警察署",
    orgKo: "서대문경찰서",
    title: "陈述笔录",
    titleSub: "진술조서",
    no: "2027-형제-0147",
    pageLabel: "112 记录 · 节选",
    date: "2027. 03. 12.",
    meta: [
        { k: "陈述人", kSub: "진술인", v: "匿名目击者" },
        { k: "方位", kSub: "위치", v: "约 30 米外" },
        { k: "条件", kSub: "조건", v: "夜间 · 通道照明故障 · 未戴眼镜" },
    ],
    blocks: [
        { type: "q" as const, text: "「那个聋子推的。」" },
        { type: "p" as const, text: "询问时天已黑，通道照明故障；目击者自述未戴眼镜，距离约三十米。" },
    ],
    signs: [],
    footer: "",
};

export const EXIT9_INVALID_NODS: CasePackage = {
    id: "exit9_invalid_nods",
    title: "九号出口 · 无效点头",
    caseNo: "2027고합0147",
    meta: {
        date: "2027-04-01 21:03",
        place: "首尔 · 鹰岩站 9 号出口",
        deliveredBy: "崔永进",
        deliveredLine: "明天这个庭，翻译这边你先看一眼。",
    },
    truth: "保安车东勋先动手抓住被告左腕往外拖；被告三次点头是「我正在听」的回应信号，不是「同意先动手」。",

    acts: [
        { id: "investigate", title: "侦查幕（本版不开放）", playableIdentities: [] },
        { id: "prosecute", title: "起诉幕（本版不开放）", playableIdentities: [] },
        {
            id: "trial",
            title: "庭审幕",
            playableIdentities: ["wolinyu"],
            // 12 分钟只是这个案子的设定值；真实时长以案件包/剧情为准，不给＝本幕不计时
            timeBudgetMin: 12,
        },
    ],

    evidence: [
        {
            id: "E-01",
            name: "CCTV 节选帧 23:41:12",
            paper: E01_PAPER,
            sectionMark: "节选 · 2027고합0147 · 附件 3",
            desc: "三帧定格：23:41:12 保安右手扣住被告左腕；23:41:15 往回一带；23:41:19 被告单膝着地、货箱脱手。帧号从 22:58 直接跳到 23:39——中间四十多分钟没有记录。",
            pointsTo: ["scene"],
            initialAccess: { wolinyu: "granted" },
            photo: { cam: "CAM 07", tc: "23:41:12" },
            tailLeft: "指向：谁先动手",
            notes: [
                {
                    who: "金成帝 · 现场",
                    layer: "scene",
                    text: "他自己说的，不是我引导的。这句我可以作证。",
                },
            ],
            check: {
                label: "对帧",
                minutes: 3,
                result: "抓腕那一帧在被告抬手护住货箱之后。不是他先伸手，是他先被抓住才挣开。",
            },
        },
        {
            id: "E-02",
            name: "西大门署现场笔录（节选）",
            paper: E02_PAPER,
            paperByOwner: E02_PAPER_BY_OWNER,
            mergedPaper: E02_MERGED_PAPER,
            sectionMark: "节选 · 页码自 2/5 起",
            desc: "记录写：「问：是你先动手的吗。嫌疑人点头。记录：嫌疑人点头承认先动手。」页眉标 2/5，缺第 1、4 页。签名栏有办案警员与被告指印，翻译栏是空的。",
            excerpt: {
                head: "경찰 조서 现场笔录",
                pages: "p.2 / 5",
                blocks: [
                    { kind: "p", text: "23:41:07　警查金成帝到场。「움직이지 마」两次。对方未应答。" },
                    { kind: "gap", text: "—— p.3 · p.4 未提供 ——" },
                    { kind: "q", text: "问：是你先动手的吗。" },
                    { kind: "p", text: "嫌疑人点头。" },
                    { kind: "gap", text: "—— p.5 之后未提供 ——" },
                    { kind: "p", text: "记录：嫌疑人点头承认先动手。签名栏：办案警员、被告指印。翻译栏：空。" },
                ],
            },
            notes: [
                {
                    who: "金成帝 · 现场",
                    layer: "scene",
                    text: "他自己说的，不是我引导的。这句我可以作证。",
                },
                {
                    who: "皮韩宇 · 程序",
                    layer: "procedure",
                    text: "这段没有同步录音，辩方会从这里打。",
                },
                {
                    who: "岳霖玉 · 语义",
                    layer: "semantics",
                    text: "他连点三次头，间隔零点八秒——那是「听到了」，不是「听懂了」。",
                    mine: true,
                },
            ],
            tailLeft: "指向：他听懂了吗",
            pointsTo: ["procedure"],
            initialAccess: { wolinyu: "granted" },
            check: {
                label: "抠措辞",
                minutes: 2,
                result: "问句是封闭式的，被告的动作只有「点头」两个字，记录却把它写成「承认」。中间跳了一步。",
            },
        },
        {
            id: "E-03",
            name: "第一次讯问录像",
            paper: E03_PAPER,
            aliases: ["讯问录像", "第一次讯问", "讯问画面", "讯问全程", "录像"],
            sectionMark: "节选 · 前 22 分钟",
            desc: "画面二十二分四十一秒。第 8 分 03 秒，警员说「点头就是不反对吧」，被告点头；第 9 分 12 秒同一句又问一次，被告又点头。全程没有手语翻译入镜，桌面上没有写字板。",
            excerpt: {
                head: "讯问录像 · 截图",
                pages: "第 8 分 03 秒",
                blocks: [
                    { kind: "q", text: "「点头就是不反对吧」" },
                    { kind: "p", text: "被告点头。" },
                    { kind: "gap", text: "—— 全程无手语翻译入镜 ——" },
                ],
            },
            pointsTo: ["procedure", "semantics"],
            initialAccess: { wolinyu: "pending", pi: "granted", kim: "granted" },
            lockedNote: "庭审许可才能调取。与你无关的部分，不会出现在你这里。",
            ask: {
                to: "pi",
                draft: "皮检察官，第一次讯问的完整录像能不能调一份给我？我只需要看翻译是否在场、点头出现在哪一句之后。",
            },
            check: {
                label: "过录像",
                minutes: 4,
                result: "两次点头都跟在「点头就是不反对吧」这句之后。第 9 分 12 秒那次之后，被告低头在写字板上写了字，镜头没拍到内容。",
            },
        },
        {
            id: "E-04",
            name: "吴世理诊断书",
            paper: E04_PAPER,
            sectionMark: "节选 · 急诊记录",
            desc: "急诊记录：左腕舟骨骨裂，未移位，石膏固定四到六周。备注栏写着：腕部皮肤有环状淤痕，符合被握住后挣脱，不符合推倒时用手撑地。",
            pointsTo: ["scene"],
            initialAccess: { wolinyu: "granted" },
            check: {
                label: "看伤",
                minutes: 1,
                result: "环状淤痕加骨裂方向：被握住挣脱，不是被推倒撑地。伤在腕，不在掌。",
            },
        },
        {
            id: "E-05",
            name: "吴世理写字板照片",
            paper: E05_PAPER,
            sectionMark: "节选 · 拍摄于 00:07",
            desc: "巴掌大的写字板，当夜 00:07 拍下：一行歪扭的字——「我点头只是在说我听到了。请更正笔录。」下面还压着半行没拍全的字。",
            excerpt: {
                head: "현장 메모 · 写字板",
                pages: "拍摄 00:07",
                blocks: [
                    { kind: "q", text: "「我点头只是在说我听到了。请更正笔录。」" },
                    { kind: "gap", text: "—— 下半行没拍全 ——" },
                ],
            },
            tailLeft: "指向：他自己怎么说的",
            pointsTo: ["semantics"],
            initialAccess: { wolinyu: "granted" },
            check: {
                label: "认字",
                minutes: 1,
                result: "照片时间是 00:07，笔录制作时间是 00:41。异议写在笔录之前，不是事后翻供。",
            },
        },
        {
            id: "E-06",
            name: "讯问在场人员记录",
            paper: E06_PAPER,
            paperByOwner: E06_PAPER_BY_OWNER,
            mergedPaper: E06_MERGED_PAPER,
            aliases: ["在场人员记录", "在场记录", "值班表", "翻译那栏", "翻译一栏", "在场人员"],
            sectionMark: "节选 · 值班表",
            desc: "在场人员一栏：办案警员两名、值班组长一名。翻译一栏空白。备注写着「嫌疑人可以正常沟通」，没有注明依据，也没有写用什么方式沟通。",
            pointsTo: ["procedure"],
            initialAccess: { wolinyu: "pending", pi: "granted" },
            lockedNote: "在场人员记录在警署手里，需要警员点头。",
            ask: {
                to: "kim",
                draft: "金警官，讯问当日的在场人员记录能给我一份吗？我需要看翻译那一栏是怎么填的。",
            },
            check: {
                label: "核对在场",
                minutes: 2,
                result: "所有在场人员记录里都没有翻译。备注「可以正常沟通」没有依据、没有方式——这句话本身就是问题。",
            },
        },
        {
            id: "F-01",
            name: "2024 年商铺纠纷记录",
            paper: F01_PAPER,
            sectionMark: "节选 · 旧档",
            desc: "报警人一栏写的是被告本人。那一次他是替店主找被偷的货箱，不是被报警的人。卷宗里只留了这一页，前后都没有。",
            pointsTo: [],
            initialAccess: { wolinyu: "granted" },
            redHerring: true,
            check: {
                label: "翻旧档",
                minutes: 1,
                result: "他是报警的那个人。这一页如果被当成「前科」递上去，会被打回。",
            },
        },
        {
            id: "F-02",
            name: "30 米外目击者陈述",
            paper: F02_PAPER,
            sectionMark: "节选 · 112 记录",
            desc: "匿名 112 记录：一名三十米外的目击者称「那个聋子推的」。询问时天已经黑了，通道照明故障；目击者自述没戴眼镜。",
            pointsTo: [],
            initialAccess: { wolinyu: "granted" },
            redHerring: true,
            check: {
                label: "核条件",
                minutes: 1,
                result: "天黑、灯坏、没戴眼镜、三十米。这个人看见的多半是轮廓。",
            },
        },
    ],

    disputes: [
        { layer: "scene", text: "伤是摔出来的，不是被推出去的。" },
        { layer: "procedure", text: "没有翻译、没有同步录音的讯问笔录，效力站不住。" },
        { layer: "semantics", text: "聋人的点头是「我在听」的回应信号，不是同意。" },
    ],

    endings: [
        {
            id: "filed",
            title: "已采纳",
            text: "交出语义层材料，并核过 E-03 / E-06 —— 法院不采信「点头承认」。",
        },
        {
            id: "noted",
            title: "记下不动",
            text: "只交了观察 —— 法院把意见记下，本案继续走。",
        },
        {
            id: "rejected",
            title: "打回",
            text: "引用了断链（前科、目击证言之类）—— 驳回，理由：超出翻译职责范围。不惩罚，待办保留。",
        },
    ],

    openingTodos: ["看", "求", "核", "记"],

    todos: [
        {
            key: "E-03",
            text: "讯问录像还没拿到",
            why: "待授权 · 要跟庭审法官说",
            evidenceId: "E-03",
            action: "ask",
        },
        {
            key: "E-06",
            text: "在场人员记录也没到手",
            why: "待授权 · 得让警员开口",
            evidenceId: "E-06",
            action: "ask",
        },
        {
            key: "E-02",
            text: "「他没反应」这句话还没核",
            why: "笔录缺同步录音 · 你会核得动",
            evidenceId: "E-02",
            action: "check",
        },
        {
            key: "E-01",
            text: "保安先伸手那一帧还没记",
            why: "CCTV 23:41:12 · 可以记下来",
            evidenceId: "E-01",
            action: "read",
        },
        {
            key: "—",
            text: "要不要把语义那层提给崔检",
            why: "提了就是交出去了；不提，明天庭上没人知道",
            action: "note",
        },
    ],

    timeline: [
        { at: "23:38", label: "报警" },
        { at: "23:41", label: "冲突", accent: true },
        { at: "23:44", label: "支援" },
    ],

    comms: [
        {
            from: "皮韩宇",
            role: "检事",
            at: "21:58",
            text: "后天的庭，你要以手语翻译身份出庭。别紧张，就站我旁边，跟着我的语速走。",
        },
        {
            from: "金成帝",
            role: "警查",
            at: "22:06",
            text: "那个聋的，笔录上自己点的头。明天别翻错，别再让他糊弄过去。",
        },
    ],

    glossary: [
        {
            title: "点头",
            text: "韩语手语里，点头不是「同意」，更像「听到你了 / 继续」。在需要确认的场合，它还有一层：「我听懂了」。两件事差得很远。",
        },
    ],

    sites: [
        {
            id: "court",
            name: "案件查询",
            ko: "대법원 나의사건검색",
            org: "COURT OF KOREA",
            style: "court",
            identity: "岳霖玉",
            account: "yue.linyu",
            content: {
                title: "案件查询结果",
                ko: "사건 검색 결과",
                sub: "2027 고 합 0147",
                rows: [
                    { k: "案件名", ko: "사건명", v: "伤害 폭행" },
                    { k: "法院", ko: "법원", v: "首尔西部地方法院 서울서부지법" },
                    { k: "受理日", ko: "접수일", v: "2027.03.27" },
                    { k: "下次庭期", ko: "다음 기일", v: "2027.04.02" },
                ],
                badge: "可打印 인쇄",
            },
        },
        {
            id: "prosecution",
            name: "检察门户",
            ko: "검찰 포털",
            org: "INTERNAL · 内部系统",
            style: "prosecution",
            identity: "皮韩宇",
            account: "pihy0000",
            content: {
                title: "检察门户",
                ko: "검찰 포털",
                table: {
                    head: ["案号 사건번호", "嫌疑人 피의자", "进度 진행", "检察官 검사"],
                    rows: [
                        ["2027고합0147", "吴世理 오세리", "公判 공판", "皮韩宇 피한우"],
                        ["2027고단0214", "金基贤 김기현", "侦查 수사", "皮韩宇 피한우"],
                        ["2027고단0198", "朴正宇 박정우", "起诉 기소", "郑夏俊 정하준"],
                        ["2027고단0201", "李汉娜 이한나", "不移送 불송치", "皮韩宇 피한우"],
                    ],
                },
            },
            sneaky: {
                account: "不存在的账号",
                content: {
                    title: "检察门户",
                    ko: "검찰 포털",
                    table: {
                        head: ["案号 사건번호", "嫌疑人 피의자", "进度 진행", "检察官 검사"],
                        rows: [
                            ["2027고합0147", "吴世理 오세리", "公判 공판", "皮韩宇 피한우"],
                            ["2027고단0214", "金基贤 김기현", "侦查 수사", "皮韩宇 피한우"],
                        ],
                    },
                },
                trace: "用皮韩宇的工号登了检察门户",
                risk: 12,
                evidenceId: "E-03",
            },
        },
        {
            id: "police",
            name: "警务综合系统",
            ko: "경찰 종합시스템",
            org: "경찰청 · POLICE",
            style: "police",
            identity: "金成帝",
            account: "kim_sd",
            content: {
                title: "西大门警察署",
                ko: "서대문경찰서",
                cards: [
                    {
                        title: "西大门警察署 · 案件受理",
                        ko: "서대문경찰서 · 사건 접수",
                        meta: "2027-03-12 03:12 · 案号 2027-0291",
                        secret: true,
                    },
                    {
                        title: "值班记录",
                        ko: "당직 근무 기록",
                        meta: "2027-03-12 · 金成帝 김성제 · 22:00–08:00",
                    },
                ],
                action: "案件详情查询 사건 상세 조회",
            },
            sneaky: {
                account: "金成帝的工号",
                content: {
                    title: "西大门警察署",
                    ko: "서대문경찰서",
                    cards: [
                        {
                            title: "西大门警察署 · 案件受理",
                            ko: "서대문경찰서 · 사건 접수",
                            meta: "2027-03-12 03:12 · 案号 2027-0291",
                            secret: true,
                        },
                        {
                            title: "值班记录",
                            ko: "당직 근무 기록",
                            meta: "2027-03-12 · 金成帝 김성제 · 22:00–08:00",
                        },
                    ],
                },
                trace: "用工号翻了警署值班记录",
                risk: 16,
                evidenceId: "E-06",
            },
        },
    ],

    protocol: {
        open: "崔永进转来庭审参考卷（节选）。",
        settle: "岳霖玉提交语义层材料，法院对「点头承认」不予采信。",
    },
};