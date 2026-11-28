import type { ChatMessage } from "./api";

function timeKey(m: ChatMessage): number {
  const t = new Date(m.created_at).getTime();
  return Number.isNaN(t) ? 0 : t;
}

/** role 우선순위: 동일 시각이면 사용자 말풍선이 먼저 */
function roleRank(m: ChatMessage): number {
  return m.role === "user" ? 0 : 1;
}

function userTimeIndex(messages: ChatMessage[]): Map<number, number> {
  const map = new Map<number, number>();
  for (const m of messages) {
    if (m.role === "user") {
      map.set(m.id, timeKey(m));
    }
  }
  return map;
}

/** reply_to_prompt_id가 있으면 해당 사용자 말풍선 이후로 정렬 */
function sortTimeKey(m: ChatMessage, userTimes: Map<number, number>): number {
  let t = timeKey(m);
  if (m.role === "assistant" && m.reply_to_prompt_id != null) {
    const ut = userTimes.get(m.reply_to_prompt_id);
    if (ut != null && ut > t) {
      t = ut + 1;
    }
  }
  return t;
}

function cmpMessage(
  a: ChatMessage,
  b: ChatMessage,
  userTimes: Map<number, number>
): number {
  const dt = sortTimeKey(a, userTimes) - sortTimeKey(b, userTimes);
  if (dt !== 0) return dt;
  const dr = roleRank(a) - roleRank(b);
  if (dr !== 0) return dr;
  const aMid = a.cokacdir_message_id ?? a.id;
  const bMid = b.cokacdir_message_id ?? b.id;
  return aMid - bMid;
}

function mergeChatMessage(existing: ChatMessage, incoming: ChatMessage): ChatMessage {
  const merged = { ...existing, ...incoming };
  if (existing.created_at && incoming.created_at) {
    merged.created_at =
      timeKey(existing) <= timeKey(incoming)
        ? existing.created_at
        : incoming.created_at;
  }
  return merged;
}

/** 전송 시각(created_at) 기준 오름차순 — 스레드 묶음 없이 시간순 */
export function sortChatMessages(messages: ChatMessage[]): ChatMessage[] {
  const userTimes = userTimeIndex(messages);
  return [...messages].sort((a, b) => cmpMessage(a, b, userTimes));
}

export function upsertUserMessage(
  prev: ChatMessage[],
  msg: ChatMessage
): ChatMessage[] {
  const idx = prev.findIndex((m) => m.role === "user" && m.id === msg.id);
  const next =
    idx >= 0
      ? prev.map((m, i) => (i === idx ? mergeChatMessage(m, msg) : m))
      : [...prev, msg];
  return sortChatMessages(next);
}

/** 어시스턴트 응답에 붙은 사용자 프롬프트 에코 제거용 — 직전 user 말풍선 본문 */
export function resolveUserPromptForAssistant(
  messages: ChatMessage[],
  assistant: ChatMessage
): string | undefined {
  if (assistant.role !== "assistant") {
    return undefined;
  }

  const promptId = assistant.reply_to_prompt_id;
  if (promptId != null) {
    const linked = messages.find(
      (m) => m.role === "user" && m.id === promptId && m.content.trim()
    );
    if (linked) {
      return linked.content;
    }
  }

  const idx = messages.findIndex(
    (m) =>
      m.role === "assistant" &&
      m.id === assistant.id &&
      (m.cokacdir_message_id ?? 0) === (assistant.cokacdir_message_id ?? 0)
  );
  if (idx < 0) {
    return undefined;
  }

  for (let i = idx - 1; i >= 0; i -= 1) {
    const m = messages[i];
    if (m.role === "user" && m.content.trim() && m.kind !== "file") {
      return m.content;
    }
  }

  return undefined;
}

export function upsertAssistantMessage(
  prev: ChatMessage[],
  msg: ChatMessage
): ChatMessage[] {
  const mid = msg.cokacdir_message_id;
  const idx =
    mid != null
      ? prev.findIndex(
          (m) => m.role === "assistant" && m.cokacdir_message_id === mid
        )
      : -1;
  const next =
    idx >= 0
      ? prev.map((m, i) => (i === idx ? mergeChatMessage(m, msg) : m))
      : [...prev, msg];
  return sortChatMessages(next);
}
