import type { OrgId, PaperDoc, PaperKind, PaperLayout, PaperSealSpec } from "./types";

/**
 * 机构（样式 + 抬头 + 文号规则）
 * 视觉基准：站点色卡（定稿 B 版）+ 原型 v5
 * 文字口径：中文主导、韩文辅助
 */
export interface PaperOrg {
    id: OrgId;
    /** 中文名 */
    name: string;
    /** 抬头韩文小字 */
    ko: string;
    /** 文号前缀示例 */
    noPrefix: string;
    /** 默认版式 */
    layout: PaperLayout;
}

export const PAPER_ORGS: Record<OrgId, PaperOrg> = {
    court: {
        id: "court",
        name: "首尔中央地方法院",
        ko: "서울중앙지방법원",
        noPrefix: "2027고합",
        layout: "official",
    },
    prosecution: {
        id: "prosecution",
        name: "首尔中央地方检察厅",
        ko: "서울중앙지방검찰청",
        noPrefix: "2027형제",
        layout: "table",
    },
    police: {
        id: "police",
        name: "首尔铜雀警察署",
        ko: "서울동작경찰서",
        noPrefix: "2027-형제-",
        layout: "typewriter",
    },
    hospital: {
        id: "hospital",
        name: "首尔圣母医院",
        ko: "서울성모병원",
        noPrefix: "2027-",
        layout: "official",
    },
};

/**
 * 四种印章，写死（2026-12-02 用户定）：
 *   法院 = 圆章 · 检察 = 椭圆章 · 警署 = 方章 · 通用 = 简章（只有「印」）
 * 纸一出来就按机构盖好，不需要人也不需 AI 指定形状颜色；
 * 「通用」留给 AI 自由安排（医院这种不属于三家的走通用）。
 */
const GENERAL_SEAL: PaperSealSpec = { text: "印", shape: "round", color: "#a6403a" };

export const PAPER_SEALS: Record<OrgId, PaperSealSpec> = {
    court: { arc: "서울중앙지방법원", text: "印", shape: "round", color: "#a6403a" },
    prosecution: { arc: "서울중앙지방검찰청", text: "印", shape: "oval", color: "#a6403a" },
    police: { text: "경찰서인", shape: "square", color: "#a6403a" },
    hospital: GENERAL_SEAL,
};

/** 给 AI / 通用纸用的空白章，想自由发挥时基于它改 */
export const GENERAL_PAPER_SEAL = GENERAL_SEAL;

/**
 * 盖章规则：法院 / 检察 / 警署 写死，任何旧草稿里的 seal 都不认；
 * 只有通用章（没有弧字那款）允许 override（留给 AI 自由安排）。
 */
export function resolvePaperSeal(orgId: OrgId, override?: PaperSealSpec | null): PaperSealSpec {
    const fixed = PAPER_SEALS[orgId];
    if (!fixed.arc && override && override.text.trim()) return override;
    return fixed;
}

export const PAPER_KIND_ORG: Record<PaperKind, OrgId> = {
    court: "court",
    court_assign: "court",
    court_summons: "court",
    court_decision: "court",
    court_warrant: "court",
    court_record: "court",
    court_schedule: "court",
    court_service: "court",
    police: "police",
    prosec: "prosecution",
    prosec_indict: "prosecution",
    prosec_noncharge: "prosecution",
    prosec_transfer: "prosecution",
    prosec_arrest: "prosecution",
    prosec_visit: "prosecution",
    medical: "hospital",
    photo: "police",
};

const FICTION_NOTE = "本文件为虚构创作素材，不指向任何真实机构与人物。";

/** 每种纸的默认骨架（中文主导、韩文辅助） */
function buildPaperDoc(kind: PaperKind): PaperDoc {
    const orgId = PAPER_KIND_ORG[kind];
    const org = PAPER_ORGS[orgId];

    if (kind === "court") {
        return {
            version: 1,
            kind,
            orgId,
            title: "判　决　书",
            titleSub: "판결문",
            no: `${org.noPrefix}0147`,
            pageLabel: "p.1",
            meta: [
                { k: "案件编号", kSub: "사건번호", v: `${org.noPrefix}0147` },
                { k: "案件名", kSub: "사건명", v: "伤害致死" },
                { k: "被告人", kSub: "피고인", v: "金成帝" },
                { k: "检察官", kSub: "검사", v: "皮韩宇" },
                { k: "辩护人", kSub: "변호인", v: "无辩护人" },
                { k: "宣告日", kSub: "선고일", v: "2027. 11. 30." },
            ],
            blocks: [
                { type: "hl", text: "主　文", sub: "주 문" },
                { type: "p", text: "被告人判处有期徒刑 ○ 年。" },
                { type: "hl", text: "理　由", sub: "이 유" },
                { type: "hl", text: "一、犯罪事实", sub: "1. 범죄사실" },
                {
                    type: "p",
                    text: "被告人于 2027 年 11 月 30 日 23 时 41 分许，在首尔铜雀区某路口一带与被害人发生争执，将被害人推倒致其死亡。",
                },
                { type: "hl", text: "二、证据要点", sub: "2. 증거의 요지" },
                { type: "p", text: "有现场监控影像、现场勘验笔录、被告人讯问笔录在卷可查。" },
                { type: "hl", text: "三、量刑理由", sub: "3. 양형의 이유" },
                { type: "p", text: "综合犯罪经过、结果之严重性与被告人认罪态度，判处如主文所示。" },
            ],
            extras: [],
            signs: [{ k: "审判长 法官", kSub: "재판장", v: "（签名）" }],
            date: "2027. 11. 30.",
            footer: FICTION_NOTE,
            tone: "cream",
            layout: org.layout,
        };
    }

    // ── 法院第二批：8 张中的其余 7 张 ─────────────────────────────

    if (kind === "court_assign") {
        return {
            version: 1,
            kind,
            orgId,
            title: "通译人指定决定",
            titleSub: "통역인 지정결정",
            no: `${org.noPrefix}0147 결정`,
            pageLabel: "p.1",
            meta: [
                { k: "案件编号", kSub: "사건번호", v: `${org.noPrefix}0147` },
                { k: "案件名", kSub: "사건명", v: "伤害" },
                { k: "被告人", kSub: "피고인", v: "吴世理" },
                { k: "指定人", kSub: "지정인", v: "岳霖玉（手语通译）" },
                { k: "申请", kSub: "신청", v: "检察官 皮韩宇" },
                { k: "指定日", kSub: "지정일", v: "2027. 04. 01." },
            ],
            blocks: [
                { type: "hl", text: "主　文", sub: "주 문" },
                { type: "p", text: "本案指定岳霖玉为被告人吴世理的手语通译人。" },
                { type: "hl", text: "理　由", sub: "이 유" },
                {
                    type: "p",
                    text: "被告人系语后失聪者，不能以口语陈述；依《刑事诉讼法》第 180 条第 2 款，作出如上决定。",
                },
            ],
            extras: [],
            signs: [{ k: "审判长 法官", kSub: "재판장 판사", v: "（签名）" }],
            date: "2027. 04. 01.",
            footer: FICTION_NOTE,
            tone: "cream",
            layout: "official",
        };
    }

    if (kind === "court_summons") {
        return {
            version: 1,
            kind,
            orgId,
            title: "被告人传票",
            titleSub: "피고인 소환장",
            no: `${org.noPrefix}0147`,
            pageLabel: "p.1",
            meta: [
                { k: "案件编号", kSub: "사건번호", v: `${org.noPrefix}0147` },
                { k: "罪名", kSub: "죄명", v: "伤害" },
                { k: "被告人", kSub: "피고인", v: "吴世理" },
                { k: "住址", kSub: "주거", v: "首尔西大门区○○洞" },
                { k: "出席日时", kSub: "출석일시", v: "2027. 04. 02. 10:00" },
                { k: "法庭", kSub: "법정", v: "第 3 号法庭" },
            ],
            blocks: [
                { type: "p", text: "请于上述日时到上述法庭出席。" },
                { type: "p", text: "被告人有权委托辩护人；因听障需要手语通译的，法庭已指定通译人在场。" },
                { type: "p", text: "无正当理由不出席时，可认定有逃亡之虞，签发拘捕令状。" },
            ],
            extras: [],
            signs: [{ k: "审判长 法官", kSub: "재판장 판사", v: "（签名）" }],
            date: "2027. 03. 30.",
            footer: FICTION_NOTE,
            tone: "white",
            layout: "official",
        };
    }

    if (kind === "court_decision") {
        return {
            version: 1,
            kind,
            orgId,
            title: "决　定　书",
            titleSub: "결정서",
            no: `${org.noPrefix}0147 결정`,
            pageLabel: "p.1",
            meta: [
                { k: "案件编号", kSub: "사건번호", v: `${org.noPrefix}0147` },
                { k: "申请事项", kSub: "신청사항", v: "证据采纳（第一次讯问录像）" },
                { k: "申请人", kSub: "신청인", v: "检察官 皮韩宇" },
                { k: "决定日", kSub: "결정일", v: "2027. 04. 02." },
            ],
            blocks: [
                { type: "hl", text: "主　文", sub: "주 문" },
                { type: "p", text: "准予采纳第一次讯问录像为证据。" },
                { type: "hl", text: "理　由", sub: "이 유" },
                { type: "p", text: "该录像与笔录记载存在时间差，有核实必要，异议不成立。" },
            ],
            extras: [],
            signs: [{ k: "审判长 法官", kSub: "재판장 판사", v: "（签名）" }],
            date: "2027. 04. 02.",
            footer: FICTION_NOTE,
            tone: "cream",
            layout: "official",
        };
    }

    if (kind === "court_warrant") {
        return {
            version: 1,
            kind,
            orgId,
            title: "拘　捕　令　状",
            titleSub: "체포영장",
            no: `${org.noPrefix}0147 영장`,
            pageLabel: "p.1",
            meta: [
                { k: "案件编号", kSub: "사건번호", v: `${org.noPrefix}0147` },
                { k: "罪名", kSub: "죄명", v: "伤害" },
                { k: "嫌疑人", kSub: "피의자", v: "吴世理" },
                { k: "有效期限", kSub: "유효기간", v: "签发日起 7 日" },
                { k: "执行机关", kSub: "집행기관", v: "首尔铜雀警察署" },
                { k: "签发日", kSub: "발부일", v: "2027. 03. 12." },
            ],
            blocks: [
                { type: "p", text: "依《刑事诉讼法》签发本令状，准予拘捕上记嫌疑人并押送至首尔铜雀警察署。" },
                { type: "p", text: "执行时应出示本令状。" },
            ],
            extras: [],
            signs: [{ k: "法官", kSub: "판사", v: "（签名）" }],
            date: "2027. 03. 12.",
            footer: FICTION_NOTE,
            tone: "white",
            layout: "official",
        };
    }

    if (kind === "court_record") {
        return {
            version: 1,
            kind,
            orgId,
            title: "审　判　笔　录",
            titleSub: "공판조서",
            no: `${org.noPrefix}0147`,
            pageLabel: "p.1 / 3",
            meta: [
                { k: "开庭日时", kSub: "공판일시", v: "2027. 04. 02. 10:00" },
                { k: "法院", kSub: "법원", v: org.name },
                { k: "法庭", kSub: "법정", v: "第 3 号法庭" },
                { k: "出庭人", kSub: "출석자", v: "审判长・检察官 皮韩宇・辩护人・被告人 吴世理・通译人 岳霖玉" },
                { k: "公开", kSub: "공개", v: "公开" },
            ],
            blocks: [
                { type: "hl", text: "权利告知", sub: "권리 고지" },
                { type: "p", text: "已告知被告人有权拒绝陈述、并可就有利事实陈述，被告人表示理解。" },
                { type: "time", text: "10:07" },
                { type: "q", text: "问：被告人在警署讯问时，是否有点头？" },
                { type: "p", text: "答：（通译）被告人称，点头只表示听到了问题。" },
                { type: "hl", text: "异　议", sub: "이 의" },
                { type: "p", text: "通译人提出异议：笔录将「听到了」记为「承认」，请求更正。审判长命书记官记载该异议。" },
                { type: "gap", text: "p.2 · p.3 未提供" },
            ],
            extras: [],
            signs: [
                { k: "审判长", kSub: "재판장", v: "（签名）" },
                { k: "书记官", kSub: "서기관", v: "（签名）" },
                { k: "通译人", kSub: "통역인", v: "岳霖玉", font: "yerin" },
            ],
            date: "2027. 04. 02.",
            footer: FICTION_NOTE,
            tone: "white",
            layout: "typewriter",
        };
    }

    if (kind === "court_schedule") {
        return {
            version: 1,
            kind,
            orgId,
            title: "审　判　期　日",
            titleSub: "재판기일",
            no: `${org.noPrefix}0147`,
            pageLabel: "p.1",
            meta: [
                { k: "案件编号", kSub: "사건번호", v: `${org.noPrefix}0147` },
                { k: "案件名", kSub: "사건명", v: "伤害" },
                { k: "被告人", kSub: "피고인", v: "吴世理" },
                { k: "审判部", kSub: "재판부", v: "刑事第 ○ 部" },
            ],
            blocks: [
                {
                    type: "table",
                    text: "期日|时间|法庭|进行事项\n2027.04.02|10:00|第 3 号|第一次公审（证据调查）\n2027.04.09|10:00|第 3 号|证人询问\n2027.04.16|14:00|第 3 号|辩论・指定宣判期日",
                },
            ],
            extras: [],
            signs: [{ k: "书记官", kSub: "서기관", v: "（签名）" }],
            date: "2027. 03. 30.",
            footer: FICTION_NOTE,
            tone: "white",
            layout: "table",
        };
    }

    if (kind === "court_service") {
        return {
            version: 1,
            kind,
            orgId,
            title: "送　达　证　书",
            titleSub: "송달증서",
            no: `${org.noPrefix}0147 송달`,
            pageLabel: "p.1",
            meta: [
                { k: "送达文书", kSub: "송달문서", v: "被告人传票" },
                { k: "受送达人", kSub: "수령인", v: "吴世理" },
                { k: "送达地址", kSub: "송달장소", v: "首尔西大门区○○洞" },
                { k: "送达日时", kSub: "송달일시", v: "2027. 03. 31. 15:20" },
                { k: "送达方法", kSub: "송달방법", v: "邮寄（登记）" },
            ],
            blocks: [{ type: "p", text: "上记文书已于上述日时送达受送达人，特此证明。" }],
            extras: [],
            signs: [{ k: "送达人", kSub: "송달인", v: "（签名）" }],
            date: "2027. 03. 31.",
            footer: FICTION_NOTE,
            tone: "white",
            layout: "official",
        };
    }

    if (kind === "police") {
        return {
            version: 1,
            kind,
            orgId,
            title: "嫌疑人讯问笔录",
            titleSub: "피의자신문조서",
            no: `${org.noPrefix}0147`,
            pageLabel: "p.2 / 5",
            meta: [
                { k: "嫌疑人姓名", kSub: "피의자 성명", v: "金成帝" },
                { k: "住民编号", kSub: "주민등록번호", v: "□□□□□□-□□□□□□□" },
                { k: "住址", kSub: "주소", v: "首尔铜雀区○○洞" },
                { k: "职业", kSub: "직업", v: "无业" },
                { k: "讯问时间", kSub: "신문일시", v: "2027. 11. 30. 23:41 ~ 00:20" },
                { k: "讯问地点", kSub: "신문장소", v: "铜雀警察署调查科 3 号室" },
                { k: "讯问人", kSub: "신문자", v: "警査 金成帝" },
                { k: "参与人", kSub: "참여자", v: "翻译 岳霖玉" },
            ],
            blocks: [
                { type: "hl", text: "权利告知", sub: "권리 고지" },
                { type: "p", text: "已告知其有权拒绝陈述并委托律师，嫌疑人表示理解。" },
                { type: "time", text: "23:41:07" },
                { type: "q", text: "问：你到达现场时，对方已经倒下了吗。" },
                { type: "p", text: "答：是。我倒地之后不到一分钟，他就过来了。" },
                { type: "gap", text: "p.3 · p.4 未提供" },
                { type: "p", text: "记录：嫌疑人点头承认先动手。签名栏：办案警员、被告指印。翻译栏：空。" },
            ],
            extras: [],
            signs: [
                { k: "嫌疑人", kSub: "피의자", v: "（签名或指印）" },
                { k: "讯问人", kSub: "신문자", v: "警査 金成帝" },
                { k: "翻译", kSub: "통역인", v: "岳霖玉" },
            ],
            date: "2027. 11. 30.",
            footer: FICTION_NOTE,
            tone: "white",
            layout: org.layout,
        };
    }

    if (kind === "prosec") {
        return {
            version: 1,
            kind,
            orgId,
            title: "侦查报告",
            titleSub: "수사보고서",
            no: `${org.noPrefix}0147-보고01`,
            pageLabel: "内部 · 限阅",
            meta: [
                { k: "案件编号", kSub: "사건번호", v: `${org.noPrefix}0147` },
                { k: "呈送", kSub: "수신", v: "检察官 皮韩宇" },
                { k: "报告人", kSub: "보고자", v: "侦查官 崔永进" },
                { k: "报告时间", kSub: "보고일시", v: "2027. 11. 30. 22:58" },
            ],
            blocks: [
                { type: "hl", text: "标题", sub: "제목" },
                { type: "p", text: "现场监控调取与初步核查结果报告" },
                { type: "hl", text: "经过", sub: "경위" },
                { type: "p", text: "2027 年 11 月 30 日 23 时 38 分接报警后，铜雀警察署调查科通报已保管现场监控，经调取核实如下。" },
                { type: "hl", text: "内容", sub: "내용" },
                { type: "p", text: "一、CAM 07 影像 23:41:12 帧中，确认嫌疑人与被害人对峙画面。" },
                { type: "p", text: "二、该帧之后约 4 秒内，连续拍摄到被害人倒地画面。" },
                { type: "hl", text: "处置及结果", sub: "조치 및 결과" },
                { type: "p", text: "影像原件已录入扣押清单，副本入卷。" },
                { type: "hl", text: "报告人意见", sub: "보고자의견" },
                { type: "p", text: "需将被害人陈述与影像时间顺序比对后另行报告。" },
            ],
            extras: [],
            signs: [{ k: "报告人", kSub: "보고자", v: "侦查官 崔永进" }],
            date: "2027. 11. 30.",
            footer: FICTION_NOTE,
            tone: "white",
            layout: org.layout,
        };
    }

    // ── 检察第二批：起诉 / 不起诉 / 移送目录 / 报批捕 / 接见 ─────────

    if (kind === "prosec_indict") {
        return {
            version: 1,
            kind,
            orgId,
            title: "起　诉　书",
            titleSub: "공소장",
            no: `${org.noPrefix}0147`,
            pageLabel: "p.1",
            meta: [
                { k: "案件编号", kSub: "사건번호", v: `${org.noPrefix}0147` },
                { k: "被告人", kSub: "피고인", v: "吴世理" },
                { k: "住民编号", kSub: "주민등록번호", v: "□□□□□□-□□□□□□□" },
                { k: "职业", kSub: "직업", v: "自营（小商店）" },
                { k: "住址", kSub: "주거", v: "首尔西大门区○○洞" },
                { k: "罪名", kSub: "죄명", v: "伤害" },
                { k: "拘留与否", kSub: "구속여부", v: "未拘留（不拘留起诉）" },
            ],
            blocks: [
                { type: "hl", text: "公诉事实", sub: "공소사실" },
                {
                    type: "p",
                    text: "被告人于 2027 年 3 月 11 日 23 时 40 分许，在首尔西大门区鹰岩站 9 号出口附近，与被害人发生争执，推倒被害人致其受伤（左手腕骨裂）。",
                },
                { type: "hl", text: "证据材料", sub: "증거자료" },
                { type: "p", text: "现场监控影像、现场勘验笔录、被害人诊断书、被告人讯问笔录（节选）。" },
                { type: "hl", text: "适用法条", sub: "적용법조" },
                { type: "p", text: "《刑法》第 257 条第 1 项（伤害）。" },
            ],
            extras: [],
            signs: [{ k: "检察官", kSub: "검사", v: "皮韩宇", font: "hanwoo" }],
            date: "2027. 03. 25.",
            footer: FICTION_NOTE,
            tone: "white",
            layout: "official",
        };
    }

    if (kind === "prosec_noncharge") {
        return {
            version: 1,
            kind,
            orgId,
            title: "不起诉理由通知书",
            titleSub: "불기소이유통지서",
            no: `${org.noPrefix}0147 불기소`,
            pageLabel: "p.1",
            meta: [
                { k: "① 案件编号", v: `${org.noPrefix}0147` },
                { k: "② 告诉（告发）人", v: "车东勋（保安）" },
                { k: "③ 嫌疑人姓名", kSub: "피의자", v: "吴世理" },
                { k: "④ 住民编号", v: "□□□□□□-□□□□□□□" },
                { k: "⑤ 罪名", kSub: "죄명", v: "伤害" },
                { k: "⑥ 处分检察官", v: "皮韩宇" },
                { k: "⑦ 处分日期", v: "2027. 04. 20." },
                { k: "⑧ 处分要旨", v: "不起诉（嫌疑不足）" },
            ],
            blocks: [
                { type: "hl", text: "不起诉理由", sub: "불기소 이유" },
                {
                    type: "p",
                    text: "现场监控帧号存在缺失，无法确认先行动手一方；嫌疑人在讯问中的点头不具备承认意义，其陈述与写字板异议一致。认定犯罪事实的证据不足。",
                },
            ],
            extras: [],
            signs: [{ k: "检察厅长", kSub: "공소청장", v: "（印章）" }],
            date: "2027. 04. 20.",
            footer: FICTION_NOTE,
            tone: "white",
            layout: "table",
        };
    }

    if (kind === "prosec_transfer") {
        return {
            version: 1,
            kind,
            orgId,
            title: "案卷移送目录",
            titleSub: "기록목록",
            no: `${org.noPrefix}0147 기록`,
            pageLabel: "p.1",
            meta: [
                { k: "案件编号", kSub: "사건번호", v: `${org.noPrefix}0147` },
                { k: "移送机关", kSub: "송치기관", v: "首尔铜雀警察署" },
                { k: "受移送机关", kSub: "수송기관", v: org.name },
                { k: "移送日", kSub: "송치일", v: "2027. 03. 25." },
                { k: "页数合计", kSub: "총면수", v: "共 ○ 页" },
            ],
            blocks: [
                {
                    type: "table",
                    text: "顺序|文书名|页数|备注\n1|事件移送书|1|\n2|现场勘验笔录|4|\n3|嫌疑人讯问笔录|5|p.3·p.4 缺失\n4|被害人陈述笔录|2|\n5|诊断书|1|\n6|现场监控调取确认书|2|帧号跳号\n7|监控影像副本|—|另附光碟",
                },
            ],
            extras: [],
            signs: [{ k: "制作人", kSub: "작성자", v: "警査 金成帝", font: "seongje" }],
            date: "2027. 03. 25.",
            footer: FICTION_NOTE,
            tone: "white",
            layout: "table",
        };
    }

    if (kind === "prosec_arrest") {
        return {
            version: 1,
            kind,
            orgId,
            title: "拘捕令状申请书",
            titleSub: "구속영장청구서",
            no: `${org.noPrefix}0147 영장`,
            pageLabel: "p.1",
            meta: [
                { k: "受信", kSub: "수신", v: "首尔中央地方法院院长" },
                { k: "案件编号", kSub: "사건번호", v: `${org.noPrefix}0147` },
                { k: "嫌疑人", kSub: "피의자", v: "吴世理" },
                { k: "住民编号", kSub: "주민등록번호", v: "□□□□□□-□□□□□□□" },
                { k: "职业", kSub: "직업", v: "自营（小商店）" },
                { k: "住址", kSub: "주거", v: "首尔西大门区○○洞" },
                { k: "罪名", kSub: "죄명", v: "伤害" },
                { k: "辩护人", kSub: "변호인", v: "无" },
            ],
            blocks: [
                { type: "hl", text: "犯罪事实及拘捕必要理由", sub: "범죄사실 및 구속 필요 이유" },
                {
                    type: "p",
                    text: "嫌疑人于 2027 年 3 月 11 日推倒被害人致左手腕骨裂，有再犯及影响证人之虑，需予拘捕。",
                },
                { type: "hl", text: "必要考虑事项", sub: "필요적 고려사항" },
                { type: "p", text: "☐ 犯罪重大性　☐ 再犯危险　☑ 对被害人与重要参考人的威胁之虑" },
                { type: "hl", text: "请求有效期超过 7 日的理由", sub: "유효기간" },
                { type: "p", text: "无特别事由，请求 7 日。" },
            ],
            extras: [],
            signs: [{ k: "检察官", kSub: "검사", v: "皮韩宇", font: "hanwoo" }],
            date: "2027. 03. 12.",
            footer: FICTION_NOTE,
            tone: "white",
            layout: "table",
        };
    }

    if (kind === "prosec_visit") {
        return {
            version: 1,
            kind,
            orgId,
            title: "接见记录",
            titleSub: "접견기록",
            no: `${org.noPrefix}0147 접견`,
            pageLabel: "p.1",
            meta: [
                { k: "案件编号", kSub: "사건번호", v: `${org.noPrefix}0147` },
                { k: "被接见人", kSub: "피접견자", v: "吴世理" },
                { k: "接见人", kSub: "접견인", v: "岳霖玉" },
                { k: "关系", kSub: "관계", v: "手语通译人" },
                { k: "接见日时", kSub: "접견일시", v: "2027. 03. 18. 14:00 ~ 14:20" },
                { k: "场所", kSub: "장소", v: "西大门警察署接见室 2" },
                { k: "在场人", kSub: "입회인", v: "警査 金成帝" },
            ],
            blocks: [
                {
                    type: "table",
                    text: "时间|接见内容\n14:00|确认写字板异议一行系本人所写\n14:07|说明庭审时点头与承认的区别\n14:15|确认无受到威胁或劝诱\n14:20|接见结束",
                },
            ],
            extras: [],
            signs: [
                { k: "接见人", kSub: "접견인", v: "岳霖玉", font: "yerin" },
                { k: "在场人", kSub: "입회인", v: "警査 金成帝", font: "seongje" },
            ],
            date: "2027. 03. 18.",
            footer: FICTION_NOTE,
            tone: "white",
            layout: "table",
        };
    }

    if (kind === "medical") {
        return {
            version: 1,
            kind,
            orgId,
            title: "诊　断　书",
            titleSub: "진단서",
            no: "2027-1123",
            pageLabel: "",
            meta: [
                { k: "患者姓名", kSub: "환자 성명", v: "金成帝" },
                { k: "出生日期", kSub: "생년월일", v: "1994. 03. 12." },
                { k: "性别", kSub: "성별", v: "男" },
                { k: "病名", kSub: "병명", v: "头部挫伤、脑震荡疑似" },
                { k: "发病日", kSub: "발병일", v: "2027. 11. 30." },
                { k: "诊断日", kSub: "진단일", v: "2027. 12. 01." },
                { k: "用途", kSub: "용도", v: "侦查参考用" },
            ],
            blocks: [
                { type: "hl", text: "医　见", sub: "소 견" },
                {
                    type: "p",
                    text: "上述患者来诊时可见头部挫伤及轻度脑震荡征象，建议 24 小时内留院观察。",
                },
            ],
            extras: [],
            signs: [
                { k: "医师姓名", kSub: "의사 성명", v: "（签名）" },
                { k: "执照编号", kSub: "면허번호", v: "第 ○○-○○○○○ 号" },
            ],
            date: "2027. 12. 01.",
            footer: FICTION_NOTE,
            tone: "white",
            layout: org.layout,
        };
    }

    return {
        version: 1,
        kind: "photo",
        orgId,
        title: "现场照片",
        titleSub: "현장사진",
        no: "CAM 07",
        pageLabel: "",
        meta: [
            { k: "拍摄人", kSub: "촬영자", v: "警査 金成帝" },
            { k: "拍摄地点", kSub: "촬영장소", v: "首尔铜雀区○○路 12" },
            { k: "备注", kSub: "비고", v: "23:41:12 帧" },
        ],
        blocks: [{ type: "p", text: "被害人倒地位置，自巷口方向拍摄。" }],
        extras: [],
        signs: [],
        date: "2027. 11. 30.",
        footer: FICTION_NOTE,
        tone: "white",
        layout: "official",
    };
}

/** 对外出口：补上机构默认印章、签名默认手写体 */
export function createPaperDoc(kind: PaperKind): PaperDoc {
    const doc = buildPaperDoc(kind);
    return {
        ...doc,
        signs: doc.signs.map((sign) => ({ ...sign, style: sign.style ?? "hand" })),
        seal: doc.seal ?? PAPER_SEALS[doc.orgId],
    };
}
