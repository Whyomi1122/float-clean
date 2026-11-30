import type { OrgId, PaperDoc, PaperKind, PaperLayout } from "./types";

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
    /** 印章文字 */
    seal: string;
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
        seal: "法院印",
        noPrefix: "2027고합",
        layout: "official",
    },
    prosecution: {
        id: "prosecution",
        name: "首尔中央地方检察厅",
        ko: "서울중앙지방검찰청",
        seal: "检察印",
        noPrefix: "2027형제",
        layout: "table",
    },
    police: {
        id: "police",
        name: "首尔铜雀警察署",
        ko: "서울동작경찰서",
        seal: "警署印",
        noPrefix: "2027-형제-",
        layout: "typewriter",
    },
    hospital: {
        id: "hospital",
        name: "首尔圣母医院",
        ko: "서울성모병원",
        seal: "医院印",
        noPrefix: "2027-",
        layout: "official",
    },
};

export const PAPER_KIND_ORG: Record<PaperKind, OrgId> = {
    court: "court",
    police: "police",
    prosec: "prosecution",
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

const ORG_SEAL_SHAPE: Record<OrgId, "round" | "oval"> = {
    court: "round",
    prosecution: "round",
    police: "oval",
    hospital: "oval",
};

/** 对外出口：补上机构默认印章、签名默认手写体 */
export function createPaperDoc(kind: PaperKind): PaperDoc {
    const doc = buildPaperDoc(kind);
    const org = PAPER_ORGS[doc.orgId];
    return {
        ...doc,
        signs: doc.signs.map((sign) => ({ ...sign, style: sign.style ?? "hand" })),
        seal: doc.seal ?? { text: org.seal, shape: ORG_SEAL_SHAPE[doc.orgId], color: "#a6403a" },
    };
}
