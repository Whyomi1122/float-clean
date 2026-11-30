/**
 * 制版台 · 韩文补译
 *
 * 两级：
 *  1) 本地词典（korean-glossary.ts）——免费、离线、结果稳定，永远优先
 *  2) 「思维链翻译 API」（绑定页 AUXILIARY，未设置时回退全局默认）——只补词典里没有的词
 *
 * 约束：
 * - 只给纸张显示用，不进剧情、不进提示词、不当事实。
 * - 任何失败都静默返回已有结果，不打断制版。
 * - 同一批词做内存缓存，改文案才重新问。
 */
import { simpleLLMCall } from "@/lib/api-helpers";
import { resolveAuxiliaryApiConfig } from "@/lib/settings-storage";

import { guessKorean } from "./korean-glossary";

const TIMEOUT_MS = 30_000;
const cache = new Map<string, string>();

export function hasAuxApi(): boolean {
    return Boolean(resolveAuxiliaryApiConfig("reasoningTranslateApiConfigId"));
}

/** 先查词典，返回命中的部分与被剩下的词 */
export function splitByGlossary(terms: string[]): { hits: Record<string, string>; misses: string[] } {
    const hits: Record<string, string> = {};
    const misses: string[] = [];
    for (const raw of terms) {
        const term = raw.trim();
        if (!term) continue;
        const ko = guessKorean(term) ?? cache.get(term);
        if (ko) hits[term] = ko;
        else if (!misses.includes(term)) misses.push(term);
    }
    return { hits, misses };
}

function parseJsonObject(text: string): Record<string, string> {
    const cleaned = text
        .replace(/^```(?:json)?/i, "")
        .replace(/```$/, "")
        .trim();
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start < 0 || end <= start) return {};
    try {
        const parsed = JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
        const out: Record<string, string> = {};
        for (const [key, value] of Object.entries(parsed)) {
            if (typeof value === "string" && value.trim()) out[key.trim()] = value.trim();
        }
        return out;
    } catch {
        return {};
    }
}

/** 用思维链翻译 API 补剩下的词；失败返回 {} */
export async function translateWithAi(terms: string[]): Promise<Record<string, string>> {
    const misses = terms.map((t) => t.trim()).filter(Boolean);
    if (!misses.length) return {};
    const config = resolveAuxiliaryApiConfig("reasoningTranslateApiConfigId");
    if (!config) return {};

    const prompt = [
        "把下面这些中文文书用语翻成韩文。用的是韩国法院 / 检察 / 警察 / 医院公文里的常见写法。",
        "只翻清单里的这些词，一个不多一个不少；正文句子不在这里，也不要自己补。",
        "只输出一个 JSON 对象：键是原样的中文，值是韩文。不要解释，不要加引号外的任何文字。",
        "",
        ...misses.map((term) => `- ${term}`),
    ].join("\n");

    const result = await Promise.race([
        simpleLLMCall(
            config,
            [
                { role: "system", content: "你只输出 JSON，不加解释。" },
                { role: "user", content: prompt },
            ],
            { max_tokens: 900, temperature: 0.2 },
        ),
        new Promise<{ content: null }>((resolve) => setTimeout(() => resolve({ content: null }), TIMEOUT_MS)),
    ]);

    const content = "content" in result ? result.content : null;
    if (!content) return {};
    const parsed = parseJsonObject(content);
    // AI 有时会把「理　由」原样带全角空格、有时写成「理由」，两边都认
    const loose = new Map<string, string>();
    for (const [key, value] of Object.entries(parsed)) loose.set(key.replace(/\s+/g, ""), value);
    const out: Record<string, string> = {};
    for (const term of misses) {
        const hit = parsed[term] ?? loose.get(term.replace(/\s+/g, ""));
        if (hit && /[가-힣]/.test(hit)) {
            out[term] = hit;
            cache.set(term, hit);
        }
    }
    return out;
}
