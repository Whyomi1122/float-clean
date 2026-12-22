/**
 * 板面 · AI 补一句注释
 *
 * 手动触发：只有点了「AI 补一句」才发请求，补出来的字只填进注释输入框，
 * 用户点「存下」才算落库；不自动写、不批量补。
 *
 * 只发三样：纸抬头 + 划中的那句 + 它所在的那一整段（不带全篇，省 token）。
 * 走「思维链翻译 API」（绑定页 AUXILIARY，未设置时回退全局默认）。
 * 任何失败静默返回 null，不打断划选。
 */
import { simpleLLMCall } from "@/lib/api-helpers";
import { resolveAuxiliaryApiConfig } from "@/lib/settings-storage";

const TIMEOUT_MS = 25_000;

export interface NoteAiInput {
    /** 纸的抬头/大标题 */
    title: string;
    /** 划中的那句 */
    quote: string;
    /** 那句话所在的整段 */
    paragraph: string;
}

/** 有没有配辅助 API：没配就把「AI 补一句」按钮置灰，别点了没反应 */
export function hasNoteAi(): boolean {
    return Boolean(resolveAuxiliaryApiConfig("reasoningTranslateApiConfigId"));
}

/** 只取第一行、去掉引号/序号/前后缀 */
export function cleanNoteReply(raw: string): string | null {
    const first = raw
        .replace(/^```[a-z]*\s*/i, "")
        .split(/\r?\n/)
        .map((line) => line.trim())
        .find((line) => line.length > 0);
    if (!first) return null;
    let line = first
        .replace(/^["“「『']+/, "")
        .replace(/["”」』']+$/, "")
        .replace(/^(?:\d+[.、)]|批注[:：]|注[:：]|注释[:：])\s*/, "")
        .trim();
    if (!line) return null;
    // 输入框上限 100 字，超了就在这里截断
    line = line.slice(0, 100);
    return line;
}

/** 就划中的那句补一条批注；没配 API 或调用失败返回 null */
export async function draftNoteWithAi(input: NoteAiInput): Promise<string | null> {
    const quote = input.quote.trim();
    const paragraph = input.paragraph.trim();
    if (!quote || !paragraph) return null;
    const config = resolveAuxiliaryApiConfig("reasoningTranslateApiConfigId");
    if (!config) return null;

    const prompt = [
        `纸：${input.title.trim() || "案卷原件"}`,
        "",
        "原文那一段：",
        paragraph,
        "",
        `划中的那句：${quote}`,
        "",
        "就划中的这句写一条批注，像办案人在卷宗边上随手写的一句：指出可疑处、前后矛盾、或该追问的点。",
        "30~40 字，一句话；不编造原文里没有的事实；不加引号、不写「批注：」开头、不解释。",
    ].join("\n");

    const result = await Promise.race([
        simpleLLMCall(
            config,
            [
                { role: "system", content: "你给案卷原文写短批注。只输出批注本身，一句话。" },
                { role: "user", content: prompt },
            ],
            { max_tokens: 160, temperature: 0.4, label: "板面AI补注" },
        ),
        new Promise<{ content: null }>((resolve) => setTimeout(() => resolve({ content: null }), TIMEOUT_MS)),
    ]);

    const content = "content" in result ? result.content : null;
    if (!content) return null;
    return cleanNoteReply(content);
}
