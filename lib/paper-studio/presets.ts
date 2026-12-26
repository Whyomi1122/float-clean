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
    general: {
        id: "general",
        // 通用纸没有抬头（名字留空，纸面不画抬头栏）
        name: "",
        ko: "",
        noPrefix: "",
        layout: "note",
    },
};

/**
 * 五个印章，写死（2026-12-02 用户定，第三版）：一抬头一章
 *   法院 = 圆章双圈 · 检察 = 椭圆双圈 · 警署 = 方章
 *   医院 = 圆章单圈（弧 서울성모병원） · 通用 = 圆章单圈无弧字（只一个「印」）
 * 纸一出来就按机构盖好，人机都不用选；只有「通用」允许 override。
 */
const GENERAL_SEAL: PaperSealSpec = { text: "印", shape: "round", color: "#a6403a", ring: "single" };

export const PAPER_SEALS: Record<OrgId, PaperSealSpec> = {
    court: { arc: "서울중앙지방법원", text: "印", shape: "round", color: "#a6403a", ring: "double" },
    prosecution: { arc: "서울중앙지방검찰청", text: "印", shape: "oval", color: "#a6403a", ring: "double" },
    police: { text: "경찰서인", shape: "square", color: "#a6403a" },
    hospital: { arc: "서울성모병원", text: "印", shape: "round", color: "#a6403a", ring: "single" },
    general: GENERAL_SEAL,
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
    police_statement: "police",
    police_inspection: "police",
    police_search: "police",
    police_seizure: "police",
    police_cctv: "police",
    police_call: "police",
    police_report: "police",
    police_duty: "police",
    police_attendance: "police",
    prosec: "prosecution",
    prosec_indict: "prosecution",
    prosec_noncharge: "prosecution",
    prosec_transfer: "prosecution",
    prosec_arrest: "prosecution",
    prosec_visit: "prosecution",
    medical: "hospital",
    hospital_er: "hospital",
    hospital_prescription: "hospital",
    hospital_receipt: "hospital",
    general_cover: "general",
    general_fax: "general",
    general_receipt: "general",
    general_sticky: "general",
    general_note: "general",
    general_clipping: "general",
    general_id: "general",
    cctv_frame: "police",
    photo: "police",
};

/**
 * 页脚那行虚构声明（2026-12-26 用户定）：清空——模板里也不再印。
 * 常量留着（各模板的 footer: FICTION_NOTE 都还引用它），要恢复只改这一行。
 */
const FICTION_NOTE = "";

/** 纸上盖指印用的素材（public 下：整枚完整椭圆指纹，透明底、暗红墨；v2 换过文件，避开旧图缓存） */
export const PAPER_FINGERPRINT_SRC = "/paper-fingerprint-v2.png";

/** 签名栏里写这些字（且没标字体）就当成指印：盖图不排字 */
export function isFingerprintSign(sign: { v: string; style?: "hand" | "ink" | "print" }): boolean {
    return sign.style === "print" || /^[（(]?指印[）)]?$/.test(sign.v.trim());
}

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
                { k: "案件编号", kSub: "사건번호", v: `${org.noPrefix}0147` },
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

    // ── 警署第二批：陈述 / 勘验 / 搜查 / 扣押 / 监控 / 通话 / 报案 / 值班 ──

    if (kind === "police_statement") {
        return {
            version: 1,
            kind,
            orgId,
            title: "陈述笔录",
            titleSub: "진술조서",
            no: `${org.noPrefix}0147`,
            pageLabel: "p.1 / 2",
            meta: [
                { k: "案件编号", kSub: "사건번호", v: `${org.noPrefix}0147` },
                { k: "陈述人姓名", kSub: "진술인 성명", v: "车东勋" },
                { k: "出生日期", kSub: "생년월일", v: "1988. 07. 02." },
                { k: "职业", kSub: "직업", v: "保安（○○大厦）" },
                { k: "住址", kSub: "주소", v: "首尔西大门区○○洞" },
                { k: "与案件关系", kSub: "관계", v: "报案人（被害人）" },
                { k: "陈述日时", kSub: "진술일시", v: "2027. 03. 12. 01:40 ~ 02:15" },
                { k: "陈述地点", kSub: "진술장소", v: "铜雀警察署调查科 3 号室" },
                { k: "在场人", kSub: "입회인", v: "无" },
                { k: "方位", kSub: "위치", v: "首尔铜雀区鹰岩站 9 号出口附近" },
                { k: "条件", kSub: "조건", v: "夜间 · 照明正常" },
            ],
            blocks: [
                { type: "hl", text: "陈述内容", sub: "진술 내용" },
                { type: "time", text: "01:42" },
                { type: "q", text: "问：当时对方先动手吗？" },
                { type: "p", text: "答：是他先推的我。我只是抓住他的手腕，怕他再打。" },
                { type: "q", text: "问：你有受伤吗？" },
                { type: "p", text: "答：左手腕有点疼，去医院看了，骨裂。" },
                { type: "hl", text: "备注", sub: "비고" },
                { type: "p", text: "陈述人拒绝在笔录上签名，称「要等律师看过再说」。" },
            ],
            extras: [],
            signs: [
                { k: "陈述人", kSub: "진술인", v: "（拒绝签名）", style: "ink" },
                { k: "记录人", kSub: "작성자", v: "警査 金成帝", font: "seongje" },
            ],
            date: "2027. 03. 12.",
            footer: FICTION_NOTE,
            tone: "white",
            layout: "typewriter",
        };
    }

    if (kind === "police_inspection") {
        return {
            version: 1,
            kind,
            orgId,
            title: "现场勘验笔录",
            titleSub: "검증조서",
            no: `${org.noPrefix}0147 검증`,
            pageLabel: "p.1 / 4",
            meta: [
                { k: "案件编号", kSub: "사건번호", v: `${org.noPrefix}0147` },
                { k: "勘验日时", kSub: "검증일시", v: "2027. 03. 12. 00:10 ~ 01:05" },
                { k: "场所", kSub: "장소", v: "鹰岩站 9 号出口外 8 米人行道" },
                { k: "天气", kSub: "날씨", v: "阴，无降水，地面干燥" },
                { k: "勘验人", kSub: "검증자", v: "警査 金成帝" },
                { k: "在场人", kSub: "입회인", v: "报案人 车东勋" },
            ],
            blocks: [
                { type: "hl", text: "勘验情况", sub: "검증 경과" },
                {
                    type: "p",
                    text: "到场时被害人已送医；现场地面可见摩擦痕一处，长约 40cm，位于 9 号出口右劐 3 米。未发现血迹。",
                },
                { type: "hl", text: "提取物", sub: "채취물" },
                { type: "p", text: "一、地面摩擦痕照片 6 张。二、附近店铺监控探头位置记录 1 份。" },
                { type: "gap", text: "p.2 · p.3 未提供" },
            ],
            extras: [],
            signs: [
                { k: "勘验人", kSub: "검증자", v: "警査 金成帝", font: "seongje" },
                { k: "在场人", kSub: "입회인", v: "车东勋", font: "other" },
            ],
            date: "2027. 03. 12.",
            footer: FICTION_NOTE,
            tone: "white",
            layout: "typewriter",
        };
    }

    if (kind === "police_search") {
        return {
            version: 1,
            kind,
            orgId,
            title: "搜查记录",
            titleSub: "수색조서",
            no: `${org.noPrefix}0147 수색`,
            pageLabel: "p.1",
            meta: [
                { k: "案件编号", kSub: "사건번호", v: `${org.noPrefix}0147` },
                { k: "搜查票编号", kSub: "영장번호", v: "2027-수색-○号" },
                { k: "搜查日时", kSub: "수색일시", v: "2027. 03. 13. 10:00 ~ 10:40" },
                { k: "场所", kSub: "장소", v: "嫌疑人住所（西大门区○○洞）" },
                { k: "执行人", kSub: "집행자", v: "警査 金成帝" },
                { k: "在场人", kSub: "참여자", v: "嫌疑人 吴世理・手语通译人 岳霖玉" },
                { k: "见证人", kSub: "입회인", v: "房东 ○○○" },
            ],
            blocks: [
                { type: "hl", text: "搜查经过", sub: "수색 경과" },
                {
                    type: "p",
                    text: "出示搜查票后开始搜查，嫌疑人全程在场，手语通译人同步传译。未发现与本案相关凶器或药物。",
                },
                { type: "hl", text: "结果", sub: "결과" },
                { type: "p", text: "扣押写字板 1 块（已拍照后返还）。其余无可扣押物。" },
            ],
            extras: [],
            signs: [
                { k: "执行人", kSub: "집행자", v: "警査 金成帝", font: "seongje" },
                { k: "见证人", kSub: "입회인", v: "○○○", font: "other" },
            ],
            date: "2027. 03. 13.",
            footer: FICTION_NOTE,
            tone: "white",
            layout: "typewriter",
        };
    }

    if (kind === "police_seizure") {
        return {
            version: 1,
            kind,
            orgId,
            title: "扣押清单",
            titleSub: "압수목록",
            no: `${org.noPrefix}0147 압수`,
            pageLabel: "p.1",
            meta: [
                { k: "案件编号", kSub: "사건번호", v: `${org.noPrefix}0147` },
                { k: "扣押日时", kSub: "압수일시", v: "2027. 03. 12. 00:40" },
                { k: "场所", kSub: "장소", v: "鹰岩站 9 号出口" },
                { k: "执行人", kSub: "집행자", v: "警査 金成帝" },
                { k: "持有人", kSub: "보유자", v: "吴世理" },
                { k: "保管编号", kSub: "보관번호", v: "2027-압-○号" },
            ],
            blocks: [
                {
                    type: "table",
                    text: "编号|品名|数量|特征|备注\n1|写字板|1|A4 大小，带笔槽|已拍照，当日返还\n2|手机|1|黑色，屏幕破一角|未解锁\n3|外套|1|深灰色|袖口有拉扯痕",
                },
            ],
            extras: [],
            signs: [
                { k: "执行人", kSub: "집행자", v: "警査 金成帝", font: "seongje" },
                { k: "持有人", kSub: "보유자", v: "吴世理", font: "other" },
            ],
            date: "2027. 03. 12.",
            footer: FICTION_NOTE,
            tone: "white",
            layout: "table",
        };
    }

    if (kind === "police_cctv") {
        return {
            version: 1,
            kind,
            orgId,
            title: "监控图像资料调取确认书",
            titleSub: "영상자료 확인서",
            no: `${org.noPrefix}0147 영상`,
            pageLabel: "p.1",
            meta: [
                { k: "案件编号", kSub: "사건번호", v: `${org.noPrefix}0147` },
                { k: "提供机关", kSub: "제공기관", v: "○○大厦管理处" },
                { k: "影像编号", kSub: "영상번호", v: "CAM 07" },
                { k: "摄像位置", kSub: "설치위치", v: "大厦西侧外墙，朝 9 号出口" },
                { k: "摄录时段", kSub: "촬영기간", v: "2027. 03. 11. 22:00 ~ 03. 12. 01:00" },
                { k: "调取日时", kSub: "확인일시", v: "2027. 03. 12. 03:20" },
                { k: "调取人", kSub: "확인자", v: "警査 金成帝" },
            ],
            blocks: [
                {
                    type: "table",
                    text: "文件|时段|状态|备注\nCAM07_2258|22:58 ~ 23:39|缺失|设备重启，无存档\nCAM07_2340|23:39 ~ 23:41|完整|\nCAM07_2341|23:41:12|关键帧|已有截帧\nCAM07_2342|23:41 ~ 00:20|完整|",
                },
            ],
            extras: [],
            signs: [
                { k: "提供人", kSub: "제공자", v: "管理处 ○○○", font: "other" },
                { k: "调取人", kSub: "확인자", v: "警査 金成帝", font: "seongje" },
            ],
            date: "2027. 03. 12.",
            footer: FICTION_NOTE,
            tone: "white",
            layout: "table",
        };
    }

    if (kind === "police_call") {
        return {
            version: 1,
            kind,
            orgId,
            title: "通话详单",
            titleSub: "통화내역",
            no: `${org.noPrefix}0147 통화`,
            pageLabel: "p.1 / 2",
            meta: [
                { k: "案件编号", kSub: "사건번호", v: `${org.noPrefix}0147` },
                { k: "号码", kSub: "번호", v: "010-○○○○-○○○○" },
                { k: "机主", kSub: "명의자", v: "吴世理" },
                { k: "期间", kSub: "기간", v: "2027. 03. 11. 00:00 ~ 23:59" },
                { k: "出具机关", kSub: "발급기관", v: "○○通信（依法提交）" },
            ],
            blocks: [
                {
                    type: "table",
                    text: "时间|对方号码|时长|备注\n09:12|02-○○○-○○○○|1分20秒|商店座机\n14:05|010-○○○○-○○○○|0分45秒|\n21:30|112|2分10秒|报警\n21:33|112|0分30秒|回拨",
                },
                { type: "p", text: "注：23:40 至 23:52 间无通话记录。" },
            ],
            extras: [],
            signs: [{ k: "制作人", kSub: "작성자", v: "警査 金成帝", font: "seongje" }],
            date: "2027. 03. 14.",
            footer: FICTION_NOTE,
            tone: "white",
            layout: "table",
        };
    }

    if (kind === "police_report") {
        return {
            version: 1,
            kind,
            orgId,
            title: "报案受理回执",
            titleSub: "신고접수증",
            no: `${org.noPrefix}0147 접수`,
            pageLabel: "p.1",
            meta: [
                { k: "受理编号", kSub: "접수번호", v: "2027-신고-○号" },
                { k: "报案日时", kSub: "신고일시", v: "2027. 03. 11. 23:41" },
                { k: "报案人", kSub: "신고인", v: "车东勋（保安）" },
                { k: "受理日", kSub: "접수일", v: "2027. 03. 11." },
                { k: "事由", kSub: "사건", v: "在鹰岩站 9 号出口被人推倒" },
                { k: "联络方式", kSub: "연락처", v: "010-○○○○-○○○○" },
                { k: "内容要旨", kSub: "내용요지", v: "在鹰岩站 9 号出口被人推倒" },
                { k: "接收警员", kSub: "접수자", v: "警査 金成帝" },
                { k: "处理结果", kSub: "처리결과", v: "到场处置，立伤害案" },
            ],
            blocks: [
                { type: "hl", text: "受理内容", sub: "접수 내용" },
                {
                    type: "p",
                    text: "报案人称被一名聋哑男子推倒，左手腕疼痛；已叫救护车送医。报案人强调「是他先动手」。",
                },
            ],
            extras: [],
            signs: [{ k: "接收警员", kSub: "접수자", v: "警査 金成帝", font: "seongje" }],
            date: "2027. 03. 11.",
            footer: FICTION_NOTE,
            tone: "white",
            layout: "table",
        };
    }

    if (kind === "police_duty") {
        return {
            version: 1,
            kind,
            orgId,
            title: "值班表",
            titleSub: "근무표",
            no: `${org.noPrefix}○월`,
            pageLabel: "",
            meta: [
                { k: "所属", kSub: "소속", v: "刑事科 巡查 3 组" },
                { k: "日期", kSub: "일자", v: "2027. 03. 11." },
                { k: "编制人", kSub: "작성자", v: "警査 金成帝" },
            ],
            blocks: [
                {
                    type: "table",
                    text: "时段|警员|区域|备注\n09:00 ~ 18:00|巡查 ○○○|站内及周边|\n18:00 ~ 02:00|警査 金成帝|鹰岩站一带|主导\n18:00 ~ 02:00|巡查 ○○○|大兴站一带|\n02:00 ~ 09:00|巡查 ○○○|全区域|夜勤",
                },
            ],
            extras: [],
            signs: [{ k: "编制人", kSub: "작성자", v: "警査 金成帝", font: "seongje" }],
            date: "2027. 03. 01.",
            footer: FICTION_NOTE,
            tone: "white",
            layout: "table",
        };
    }

    /**
     * 在场人员记录（2026-12-26 新增，用户点头）：以前案件借「值班表」这张纸改，
     * 现在制版台自己一张纸，标题 / 字段 / 正文都在这儿定，证据板只填值。
     */
    if (kind === "police_attendance") {
        return {
            version: 1,
            kind,
            orgId,
            title: "在场人员记录",
            titleSub: "참석자 명부",
            no: `${org.noPrefix}0147`,
            pageLabel: "p.1 / 1",
            meta: [
                { k: "案件编号", kSub: "사건번호", v: `${org.noPrefix}0147` },
                { k: "讯问日时", kSub: "신문일시", v: "2027. 03. 12. 01:10" },
                { k: "在场人员", kSub: "참석자", v: "办案警员 2 名、值班组长 1 名" },
                { k: "翻译", kSub: "통역", v: "（栏位空白）" },
            ],
            blocks: [
                { type: "p", text: "在场人员一栏：办案警员两名、值班组长一名。" },
                { type: "q", text: "备注：嫌疑人可以正常沟通。" },
                { type: "gap", text: "—— 未注明依据与沟通方式 ——" },
            ],
            extras: [],
            signs: [{ k: "编制人", kSub: "작성자", v: "警査 金成帝", font: "seongje" }],
            date: "2027. 03. 12.",
            footer: FICTION_NOTE,
            tone: "white",
            layout: "table",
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

    if (kind === "hospital_er") {
        return {
            version: 1,
            kind,
            orgId,
            title: "急诊记录",
            titleSub: "응급기록",
            no: `${org.noPrefix}ER-0312`,
            pageLabel: "p.1",
            meta: [
                { k: "患者姓名", kSub: "환자 성명", v: "车东勋" },
                { k: "出生日期", kSub: "생년월일", v: "1988. 07. 02." },
                { k: "性别", kSub: "성별", v: "男" },
                { k: "到院时间", kSub: "내원시간", v: "2027. 03. 12. 00:22" },
                { k: "分诊等级", kSub: "중증도", v: "3 级（非紧急）" },
                { k: "来院方式", kSub: "내원경로", v: "119 救护车" },
                { k: "接诊医师", kSub: "담당의", v: "○○○" },
            ],
            blocks: [
                { type: "hl", text: "主诉", sub: "주소" },
                { type: "p", text: "左手腕疼痛、活动受限 1 小时。" },
                { type: "hl", text: "现病史", sub: "현병력" },
                { type: "p", text: "患者自述当晚 23 时 40 分左右与他人发生争执后被人推倒，左手着地。" },
                { type: "hl", text: "检查与处置", sub: "검사 및 처치" },
                { type: "p", text: "X 光：左桡骨远端骨裂。已固定，嘱一周后复诊。患者神志清楚，无头部外伤。" },
            ],
            extras: [],
            signs: [
                { k: "接诊医师", kSub: "담당의", v: "（签名）" },
                { k: "记录护士", kSub: "간호사", v: "（签名）" },
            ],
            date: "2027. 03. 12.",
            footer: FICTION_NOTE,
            tone: "white",
            layout: "table",
        };
    }

    if (kind === "hospital_prescription") {
        return {
            version: 1,
            kind,
            orgId,
            title: "处　方　笺",
            titleSub: "처방전",
            no: `${org.noPrefix}1123`,
            pageLabel: "p.1",
            meta: [
                { k: "患者姓名", kSub: "환자 성명", v: "车东勋" },
                { k: "出生日期", kSub: "생년월일", v: "1988. 07. 02." },
                { k: "诊断", kSub: "진단", v: "左桡骨远端骨裂" },
                { k: "处方日", kSub: "처방일", v: "2027. 03. 12." },
                { k: "医师", kSub: "의사", v: "○○○" },
            ],
            blocks: [
                {
                    type: "table",
                    text: "药名|用法|用量|天数\n아세트아미노펜 500mg|口服|1 片 / 次，3 次 / 日|7 天\n오메프라졸 20mg|口服|1 粒 / 日|7 天",
                },
                { type: "p", text: "嘱：患部固定，避免提重物；一周后骨科复诊。" },
            ],
            extras: [],
            signs: [
                { k: "医师", kSub: "의사", v: "（签名）" },
                { k: "调剂", kSub: "조제", v: "（签名）" },
            ],
            date: "2027. 03. 12.",
            footer: FICTION_NOTE,
            tone: "white",
            layout: "official",
        };
    }

    if (kind === "hospital_receipt") {
        return {
            version: 1,
            kind,
            orgId,
            title: "医疗费收据",
            titleSub: "진료비영수증",
            no: `${org.noPrefix}0312-07`,
            pageLabel: "",
            meta: [
                { k: "患者姓名", kSub: "환자 성명", v: "车东勋" },
                { k: "就诊日", kSub: "진료일", v: "2027. 03. 12." },
                { k: "收款人", kSub: "수납자", v: "○○○" },
            ],
            blocks: [
                {
                    type: "table",
                    text: "项目|金额\n急诊挂号|○,○○○\nX 光检查|○,○○○\n定额处置|○,○○○\n药品|○,○○○\n合计|○,○○○韩元",
                },
                { type: "p", text: "支付方式：银行卡。" },
            ],
            extras: [],
            signs: [{ k: "收款人", kSub: "수납자", v: "（盖章）" }],
            date: "2027. 03. 12.",
            footer: FICTION_NOTE,
            tone: "white",
            layout: "note",
        };
    }

    if (kind === "general_cover") {
        return {
            version: 1,
            kind,
            orgId,
            title: "束　卷　封　皮",
            titleSub: "철표지",
            no: "",
            pageLabel: "",
            meta: [
                { k: "交来人", kSub: "전달자", v: "崔永进" },
                { k: "内容", kSub: "내용", v: "（未写）" },
                { k: "时间", kSub: "시간", v: "2027. 04. 01. 21:03" },
                { k: "共几页", kSub: "면수", v: "3 页" },
            ],
            blocks: [
                { type: "p", text: "内容见原件。" },
                { type: "gap", text: "拆封前不得阅看" },
            ],
            extras: [],
            signs: [
                { k: "交来人", kSub: "전달자", v: "崔永进", font: "other" },
                { k: "收取人", kSub: "수령인", v: "", style: "ink" },
            ],
            date: "2027. 04. 01.",
            footer: "",
            tone: "cream",
            layout: "note",
        };
    }

    if (kind === "general_fax") {
        return {
            version: 1,
            kind,
            orgId,
            title: "传　真　件",
            titleSub: "팩스",
            no: "",
            pageLabel: "p.1 / 2",
            meta: [
                { k: "发信人", kSub: "발신인", v: "（未写）" },
                { k: "发信机关", kSub: "발신처", v: "○○鉴定所" },
                { k: "受信人", kSub: "수신인", v: "皮韩宇 检察官" },
                { k: "发送时间", kSub: "송신일시", v: "2027. 03. 20. 09:14" },
                { k: "页数", kSub: "면수", v: "2 页" },
            ],
            blocks: [
                { type: "p", text: "贵厅委托之鉴定事项，结果如下：" },
                { type: "p", text: "送检写字板表面未检出可识别指纹；笔槽内提取微量皮屑，已入库备查。" },
                { type: "gap", text: "p.2 未提供（传真中断）" },
            ],
            extras: [],
            signs: [{ k: "发信机关", kSub: "발신처", v: "○○鉴定所（章）", style: "ink" }],
            date: "2027. 03. 20.",
            footer: "",
            tone: "white",
            layout: "fax",
        };
    }

    if (kind === "general_receipt") {
        return {
            version: 1,
            kind,
            orgId,
            title: "收　据",
            titleSub: "영수증",
            no: "",
            pageLabel: "",
            meta: [
                { k: "日期", kSub: "일자", v: "2027. 03. 11." },
                { k: "经手人", kSub: "취급자", v: "（签名）" },
            ],
            blocks: [
                {
                    type: "table",
                    text: "项目|金额\n咖啡（美式）2|○,○○○\n三明治 1|○,○○○",
                },
                { type: "p", text: "合计 ○,○○○ 韩元。" },
                { type: "time", text: "21:47" },
            ],
            extras: [],
            signs: [],
            date: "2027. 03. 11.",
            footer: "",
            tone: "white",
            layout: "note",
        };
    }

    if (kind === "general_sticky") {
        return {
            version: 1,
            kind,
            orgId,
            title: "",
            titleSub: "",
            no: "",
            pageLabel: "",
            meta: [],
            blocks: [
                { type: "p", text: "9 号出口的监控，去问一下大厦管理处。" },
                { type: "p", text: "——别忘了，帧号要拍照。" },
            ],
            extras: [],
            signs: [],
            date: "",
            footer: "",
            tone: "cream",
            layout: "note",
        };
    }

    if (kind === "general_note") {
        return {
            version: 1,
            kind,
            orgId,
            title: "",
            titleSub: "",
            no: "",
            pageLabel: "",
            meta: [{ k: "日期", kSub: "일자", v: "2027. 03. 18." }],
            blocks: [
                { type: "p", text: "你说的那个“听到了”和“知道了”，我会在庭上说清楚。" },
                { type: "p", text: "别怕。" },
            ],
            extras: [],
            signs: [{ k: "写的人", kSub: "작성자", v: "岳霖玉", font: "yerin" }],
            date: "2027. 03. 18.",
            footer: "",
            tone: "cream",
            layout: "note",
        };
    }

    if (kind === "general_clipping") {
        return {
            version: 1,
            kind,
            orgId,
            title: "新闻剪报",
            titleSub: "신문 스크랩",
            no: "",
            pageLabel: "",
            meta: [
                { k: "报纸", kSub: "신문", v: "○○日报" },
                { k: "日期", kSub: "일자", v: "2027. 03. 13." },
                { k: "版面", kSub: "면", v: "社会面 3" },
            ],
            blocks: [
                { type: "hl", text: "鹰岩站口冲突 一人受伤", sub: "" },
                {
                    type: "p",
                    text: "12 日凌晨，首尔西大门区鹰岩站 9 号出口附近发生一起冲突，一名男子左手腕受伤送医。据悉，另一方为现场附近商铺的听障人士。警方表示“正在确认监控”拒绝透露细节。",
                },
                {
                    type: "p",
                    text: "附近居民称，该出口夜间照明不足，此前已多次发生争执。“希望装个灯”，一位住户说。",
                },
                { type: "p", text: "（本报记者 ○○○）" },
            ],
            extras: [],
            signs: [],
            date: "2027. 03. 13.",
            footer: "",
            tone: "white",
            layout: "note",
        };
    }

    if (kind === "general_id") {
        return {
            version: 1,
            kind,
            orgId,
            title: "职员证",
            titleSub: "사원증",
            no: "",
            pageLabel: "",
            meta: [
                { k: "姓名", kSub: "성명", v: "岳霖玉" },
                { k: "所属", kSub: "소속", v: "首尔听障人手语通译中心" },
                { k: "职务", kSub: "직위", v: "手语通译人" },
                { k: "编号", kSub: "번호", v: "SL-2024-117" },
                { k: "有效期", kSub: "유효기간", v: "2027. 12. 31." },
            ],
            blocks: [{ type: "p", text: "本证仅限本人使用。" }],
            extras: [],
            signs: [],
            date: "",
            footer: "",
            tone: "white",
            layout: "note",
        };
    }

    if (kind === "cctv_frame") {
        return {
            version: 1,
            kind,
            orgId,
            // 画面就是纸：机位写在 no 里（烧在左上角），时间码放在 time 块（烧在右下角）
            // 标题（画面字幕）2026-12-26 定：跟模板走「监控截图」，证据板不再自己加标题
            title: "监控截图",
            titleSub: "",
            no: "CAM 07",
            pageLabel: "",
            meta: [],
            blocks: [{ type: "time", text: "23:41:12" }],
            extras: [],
            signs: [],
            date: "",
            footer: "",
            tone: "dark",
            layout: "note",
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
                { k: "就诊日时", kSub: "진료일시", v: "2027. 12. 01. 09:30" },
                { k: "科别", kSub: "진료과", v: "神经外科" },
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
            { k: "拍摄时间", kSub: "촬영시각", v: "2027. 11. 30. 23:41" },
            { k: "拍摄对象", kSub: "대상", v: "被害人倒地位置" },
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
