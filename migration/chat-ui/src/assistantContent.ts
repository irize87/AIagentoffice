import { stripAiofficeMeta } from "./messageDisplay";

export type ParsedAssistantContent = {
  thinking: string;
  answer: string;
};

export type AssistantDisplayOptions = {
  /** 직전 사용자 프롬프트 — opencode 등이 응답 앞에 붙이는 에코 제거용 */
  userPrompt?: string;
};

/**
 * Worker/Gateway는 provider 원문을 그대로 저장·전달한다.
 * 화면에는 추론 블록·HTML 잔여물·프롬프트 에코를 제거한 본문만 표시한다.
 */
export function parseAssistantContent(
  raw: string,
  options?: AssistantDisplayOptions
): ParsedAssistantContent {
  const answer = assistantAnswerForDisplay(raw, options);
  return { thinking: "", answer };
}

/** Telegram HTML → 마크다운/plain (aioffice UI는 plain/markdown 수신) */
export function stripTelegramHtmlArtifacts(text: string): string {
  if (!text.includes("<") && !text.includes("&")) {
    return text;
  }
  let t = text;
  t = t.replace(/<pre>([\s\S]*?)<\/pre>/gi, (_, code: string) => `\n\`\`\`\n${code}\n\`\`\`\n`);
  t = t.replace(/<code>([\s\S]*?)<\/code>/gi, "`$1`");
  t = t.replace(/<b>([\s\S]*?)<\/b>/gi, "**$1**");
  t = t.replace(/<i>([\s\S]*?)<\/i>/gi, "*$1*");
  t = t.replace(/<[^>]+>/g, "");
  t = t.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
  return t;
}

/** opencode/claude 추론 블록 제거 — 사용자에게는 최종 답변만 표시 */
export function stripProviderThinkingBlocks(text: string): string {
  let t = text;
  for (let i = 0; i < 12; i += 1) {
    const before = t;
    t = t.replace(/<think(?:ing)?>[\s\S]*?<\/think(?:ing)?>/gi, "");
    t = t.replace(/<think>[\s\S]*?<\/redacted_thinking>/gi, "");
    t = t.replace(/^[\s\S]*?<\/redacted_thinking>\s*/i, "");
    t = t.replace(/<think>[\s\S]*/gi, "");
    if (t === before) {
      break;
    }
  }
  // opencode: 닫는 태그 없이 영어 추론 후 한글 본문이 이어지는 경우
  const hangulIdx = t.search(
    /[\u1100-\u11FF\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uAC00-\uD7AF]/
  );
  if (hangulIdx > 40) {
    const prefix = t.slice(0, hangulIdx);
    if (/^[\x00-\x7F\s]+$/.test(prefix)) {
      t = t.slice(hangulIdx).trimStart();
    }
  }
  return t.trim();
}

/** 채팅 말풍선에 표시할 어시스턴트 본문 */
export function assistantAnswerForDisplay(
  raw: string,
  options?: AssistantDisplayOptions
): string {
  let text = stripAiofficeMeta(raw);
  text = stripTelegramHtmlArtifacts(text);
  text = stripProviderThinkingBlocks(text);
  if (!text.trim()) {
    return "";
  }
  if (options?.userPrompt?.trim()) {
    text = stripUserPromptEcho(text, options.userPrompt);
  }
  return text.trim();
}

/** @deprecated 추론 구간도 본문으로 표시 — 스피너로 숨기지 않음 */
export function isAssistantAnswerPending(_raw: string): boolean {
  return false;
}

/** opencode 등: 응답 맨 앞에 사용자 문장이 그대로 붙은 에코만 제거 */
export function stripUserPromptEcho(text: string, userPrompt: string): string {
  const prompt = normalizeEchoText(userPrompt);
  if (!prompt) {
    return text;
  }

  const tryStripPrefix = (matchedLen: number): string | null => {
    if (matchedLen <= 0 || matchedLen > text.length) {
      return null;
    }
    const rest = text.slice(matchedLen);
    if (rest.length === 0) {
      return "";
    }
    // 「안녕」→「안녕하세요」처럼 단어가 이어지는 접두 일치는 에코가 아님
    if (!/^[\s\u00a0.,!?;:，。！？\n\r([{'"\-–—…]/u.test(rest)) {
      return null;
    }
    return trimEchoTail(rest);
  };

  if (text.startsWith(prompt)) {
    const stripped = tryStripPrefix(prompt.length);
    if (stripped != null) {
      return stripped;
    }
  }

  const flexible = buildFlexibleEchoPrefixRe(prompt);
  const match = text.match(flexible);
  if (match) {
    const stripped = tryStripPrefix(match[0].length);
    if (stripped != null) {
      return stripped;
    }
  }

  return text;
}

function normalizeEchoText(s: string): string {
  return stripAiofficeMeta(s).replace(/\s+/g, " ").trim();
}

function trimEchoTail(s: string): string {
  return s.replace(/^[\s\u00a0]+/, "");
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** 사용자 프롬프트와 동일 문장(공백만 다를 수 있음)이 응답 맨 앞에 오면 매칭 */
function buildFlexibleEchoPrefixRe(prompt: string): RegExp {
  const parts = prompt.split(/\s+/).filter(Boolean).map(escapeRegExp);
  if (parts.length === 0) {
    return /^$/u;
  }
  return new RegExp(`^${parts.join("\\s+")}`, "u");
}
