import type { OrgId, PaperDoc, PaperKind, PaperLayout } from "./types";

/**
 * 机构（样式 + 抬头 + 文号规则）
 * 视觉基准：站点色卡（定稿 B 版）+ 原型 v5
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

/** 每种纸的默认骨架 */
export function createPaperDoc(kind: PaperKind): PaperDoc {
    const orgId = PAPER_KIND_ORG[kind];
    const org = PAPER_ORGS[orgId];

    if (kind === "court") {
        return {
            version: 1,
            kind,
            orgId,
            title: "判 決 書",
            no: `${org.noPrefix}0147`,
            pageLabel: "p.1",
            meta: [
                { k: "사건번호", v: `${org.noPrefix}0147` },
                { k: "사건명", v: "상해치사" },
                { k: "피고인", v: "김성제" },
                { k: "검사", v: "皮韩宇" },
                { k: "변호인", v: "변호인 없음" },
                { k: "선고일", v: "2027. 11. 30." },
            ],
            blocks: [
                { type: "hl", text: "주 문" },
                { type: "p", text: "피고인을 징역 ○년에 처한다。" },
                { type: "hl", text: "이 유" },
                { type: "hl", text: "1. 범죄사실" },
                {
                    type: "p",
                    text: "피고인은 2027년 11월 30일 23시 41분경 서울 동작구 ○○로 일대에서 피해자와 언쟁을 벌이던 중, 피해자를 밀쳐 넘어뜨려 사망에 이르게 하였다。",
                },
                { type: "hl", text: "2. 증거의 요지" },
                { type: "p", text: "현장 CCTV 영상, 현장 감식 결과, 피고인에 대한 검찰 피의자신문조서 기재가 있다。" },
                { type: "hl", text: "3. 양형의 이유" },
                { type: "p", text: "범행 경위와 결과의 중대성, 피고인의 반성 여부를 종합하여 주문과 같이 판결한다。" },
            ],
            extras: [],
            signs: [{ k: "재판장 판사", v: "○○○" }],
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
            title: "피의자신문조서",
            no: `${org.noPrefix}0147`,
            pageLabel: "p.2 / 5",
            meta: [
                { k: "피의자 성명", v: "김성제" },
                { k: "주민등록번호", v: "□□□□□□-□□□□□□□" },
                { k: "주소", v: "서울 동작구 ○○동" },
                { k: "직업", v: "무직" },
                { k: "신문일시", v: "2027. 11. 30. 23:41 ~ 00:20" },
                { k: "신문장소", v: "동작경찰서 수사과 조사실 3호" },
                { k: "신문자", v: "경사 金成帝" },
                { k: "참여자", v: "통역인 岳霖玉" },
            ],
            blocks: [
                { type: "hl", text: "진술거부권 및 변호인 조력권 고지" },
                { type: "p", text: "위 사항을 고지하였고, 피의자는 이를 이해하였다고 진술함。" },
                { type: "time", text: "23:41:07" },
                { type: "q", text: "문: 현장에 도착했을 때, 상대방이 아직 쓰러져 있었나요。" },
                { type: "p", text: "답: 네. 我倒在地上之后不到一分钟，他就过来了。" },
                { type: "gap", text: "p.3 · p.4 未提供" },
                { type: "p", text: "기록: 嫌疑人点头承认先动手。签名栏：办案警员、被告指印。翻译栏：空。" },
            ],
            extras: [],
            signs: [
                { k: "피의자", v: "（서명 또는 날인）" },
                { k: "신문자", v: "경사 金成帝" },
                { k: "통역인", v: "岳霖玉" },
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
            title: "수사보고서",
            no: `${org.noPrefix}0147-보고01`,
            pageLabel: "内部 · 限阅",
            meta: [
                { k: "사건번호", v: `${org.noPrefix}0147` },
                { k: "수신", v: "검사 皮韩宇" },
                { k: "보고자", v: "수사관 崔永进" },
                { k: "보고일시", v: "2027. 11. 30. 22:58" },
            ],
            blocks: [
                { type: "hl", text: "제목" },
                { type: "p", text: "현장 CCTV 확보 및 1차 확인 결과 보고" },
                { type: "hl", text: "전문" },
                { type: "p", text: "2027. 11. 30. 23:38 신고 접수 후 출동한 동작경찰서 수사과로부터 현장 CCTV 보관 사실을 통보받아 확인한 내용임。" },
                { type: "hl", text: "본문" },
                { type: "p", text: "1. CAM 07 영상 23:41:12 프레임에서 피의자와 피해자가 마주선 장면이 확인됨。" },
                { type: "p", text: "2. 해당 프레임 이후 약 4초간 피해자가 넘어지는 장면이 연속 촬영됨。" },
                { type: "hl", text: "조치 및 결과" },
                { type: "p", text: "영상 원본을 압수 목록에 기재하고 사본을 편철함。" },
                { type: "hl", text: "보고자의견" },
                { type: "p", text: "피해자 진술과 영상의 시간 순서를 대조할 필요가 있음。" },
            ],
            extras: [],
            signs: [{ k: "보고자", v: "수사관 崔永进" }],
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
            title: "診 斷 書",
            no: "2027-1123",
            pageLabel: "",
            meta: [
                { k: "환자 성명", v: "김성제" },
                { k: "생년월일", v: "1994. 03. 12." },
                { k: "성별", v: "남" },
                { k: "병명", v: "두부 좌상 및 뇌진탕 의심" },
                { k: "발병일", v: "2027. 11. 30." },
                { k: "진단일", v: "2027. 12. 01." },
                { k: "용도", v: "수사 참고용" },
            ],
            blocks: [
                { type: "hl", text: "소견" },
                {
                    type: "p",
                    text: "상기 환자는 내원 당시 두부 좌상 및 경도의 뇌진탕 소견을 보였으며, 24시간 관찰이 필요하다고 판단됨。",
                },
            ],
            extras: [],
            signs: [
                { k: "의사 성명", v: "○○○" },
                { k: "면허번호", v: "제 ○○-○○○○○ 호" },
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
        no: "CAM 07",
        pageLabel: "",
        meta: [
            { k: "촬영자", v: "경사 金成帝" },
            { k: "촬영장소", v: "서울 동작구 ○○로 12" },
            { k: "비고", v: "23:41:12 프레임" },
        ],
        blocks: [{ type: "p", text: "피해자가 쓰러진 지점. 골목 입구에서 촬영。" }],
        extras: [],
        signs: [],
        date: "2027. 11. 30.",
        footer: FICTION_NOTE,
        tone: "white",
        layout: "official",
    };
}
