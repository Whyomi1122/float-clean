/**
 * 制版台 · 写死格式的自动对齐
 *
 * 口径（2026-12-02 用户定）：写死的部分不靠手打空格——
 * 不管是我手敲、还是 AI 吐出来的，渲染时都自动长成同一副样子。
 *
 * 原则：
 *  - 只归一「格式」，不改「内容」（不替你改字、不补词）。
 *  - 拿不准就原样返回，绝不乱改。
 *  - 存进去的值保持原样，只在渲染/失焦时对齐——光标不跳。
 */

/** 抬头大标题：2~6 个纯汉字 → 字间全角空格（判决书 → 判　决　书）；其余原样 */
export function formatTitle(text: string): string {
    const raw = text.trim();
    const bare = raw.replace(/\s+/g, "");
    if (!bare) return "";
    if (/^[\u4e00-\u9fa5]{2,6}$/.test(bare)) return bare.split("").join("\u3000");
    return raw;
}

/**
 * 日期：2027.4.2 / 2027-04-02 / 2027年4月2日 / 2027. 04. 02. → 统一 2027. 04. 02.
 * 认不出来就原样返回（比如只有年月的、或「内部·限阅」这种本来就不是日期的）。
 */
export function formatDate(text: string): string {
    const t = text.trim();
    if (!t) return "";
    const m = t.match(/^(\d{4})\s*[.\-/년年]\s*(\d{1,2})\s*[.\-/월月]\s*(\d{1,2})\s*[.일日]?\.?$/);
    if (!m) return t;
    const [, year, month, day] = m;
    return `${year}. ${month.padStart(2, "0")}. ${day.padStart(2, "0")}.`;
}

/** 页次：1 / p1 / p.2/5 / 2 of 5 → p.1、p.2 / 5；其余（内部·限阅这种）原样 */
export function formatPage(text: string): string {
    const t = text.trim();
    if (!t) return "";
    const pair = t.match(/^p?\.?\s*(\d+)\s*(?:\/|of)\s*(\d+)$/i);
    if (pair) return `p.${pair[1]} / ${pair[2]}`;
    const single = t.match(/^p?\.?\s*(\d+)$/i);
    if (single) return `p.${single[1]}`;
    return t;
}

/** 文号：全角数字字母转半角、多余空格压成一个（2027고합0147 这种原样不动） */
export function formatCaseNo(text: string): string {
    return text
        .replace(/[\uff10-\uff19]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
        .replace(/[\uff21-\uff3a\uff41-\uff5a]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
        .replace(/\s+/g, " ")
        .trim();
}

/**
 * 栏名：首尾去空白，中间连续空格压成一个。
 * 故意不删单个空格——「审判长 法官」那个空格是有意义的。
 */
export function formatLabel(text: string): string {
    return text.replace(/\s+/g, " ").trim();
}

/** 署名：同上，另去首尾空白。 */
export function formatSign(text: string): string {
    return text.replace(/\s+/g, " ").trim();
}
