import type { ChatMessage } from "./api";

/** HTML 태그 제거 후 패턴 매칭용 */
function stripHtml(text: string): string {
  return text.replace(/<[^>]+>/g, "").trim();
}

const AIOFFICE_META_RE = /\s*<!--\s*aioffice-meta:.*?-->\s*/gis;

/** 이미지 생성 등 내부 메타 주석 — 말풍선에 표시하지 않음 */
export function stripAiofficeMeta(content: string): string {
  if (!content || !content.includes("aioffice-meta")) {
    return content;
  }
  return content.replace(AIOFFICE_META_RE, "").trim();
}

/** Worker/텔레그램 시스템 메시지를 웹 UI용 문구로 변환 */
export function formatMessageForDisplay(content: string): string {
  const plain = stripHtml(stripAiofficeMeta(content));

  if (/^Dequeued\s*\(/i.test(plain)) {
    return "";
  }

  if (
    /^Queued\s*\(/i.test(plain) ||
    (plain.includes("Queued (") && plain.includes("/stopall to cancel"))
  ) {
    return "현재 에이전트가 이전 요청을 처리중입니다.";
  }

  if (isNoActiveRequestMessage(plain)) {
    return "현재 동작중인 작업이 없습니다.";
  }

  if (/exit code:\s*\d+/i.test(plain) && /\[stderr\]/i.test(plain)) {
    return "에이전트 실행 중 오류가 발생했습니다. 관리자에게 문의하세요.";
  }

  return content;
}

/**
 * Worker(cokacdir)가 응답 대기 중 placeholder 로 보내는 메시지 판별.
 * 별 스피너 말풍선으로 대체해 렌더링한다.
 *
 * 대상 패턴(완료 후 본문이 채워지면 모두 매칭에서 제외):
 *  1) LLM 응답 초기 placeholder — "..."
 *  2) LLM 응답 스피너 프레임 — "🕐 P", "🕑 Pr", ..., "🕛 Processing.."
 *  3) 셸 명령 placeholder — "Processing <code>{cmd}</code>"
 *  4) 셸 명령 placeholder + 스피너 — "Processing <code>{cmd}</code>\n\n🕕 Proces"
 */
const CLOCK_EMOJI_RE = /[\u{1F550}-\u{1F567}]/u;
const SHELL_PROCESSING_RE =
  /^Processing\s+<code>[\s\S]*?<\/code>(?:\s*[\r\n]+\s*[\u{1F550}-\u{1F567}][^\n]*)?\s*$/u;
const LLM_SPINNER_FRAME_RE = /^[\u{1F550}-\u{1F567}]\s*P[a-zA-Z.]*\s*$/u;

export function isAgentProcessingMessage(content: string): boolean {
  if (!content) return false;
  const trimmed = content.trim();
  if (!trimmed) return false;
  /* "..." 단독 — LLM placeholder 초기 프레임 */
  if (trimmed === "...") return true;
  /* "🕓 Proc" 류 단독 스피너 프레임 */
  if (LLM_SPINNER_FRAME_RE.test(trimmed)) return true;
  /* "Processing <code>...</code>" 류 셸 명령 placeholder */
  if (SHELL_PROCESSING_RE.test(trimmed)) return true;
  /* 시계 이모지로 시작하고 본문이 거의 없는 경우 — 보수적으로 placeholder 처리 */
  if (CLOCK_EMOJI_RE.test(trimmed) && trimmed.length <= 16 && !trimmed.includes("\n")) {
    return true;
  }
  return false;
}

/** /stop·/stopall 시 활성 작업 없음 안내 */
export function isNoActiveRequestMessage(content: string): boolean {
  const plain = stripHtml(content);
  return (
    /no active request to stop/i.test(plain) ||
    /^no active request\./i.test(plain)
  );
}

export function shouldClearAiBusyState(content: string): boolean {
  const plain = stripHtml(content);
  return (
    isNoActiveRequestMessage(plain) ||
    (/exit code:\s*\d+/i.test(plain) && /\[stderr\]/i.test(plain))
  );
}

/** Workspace 세션 시작 안내 — 채팅 목록에 표시하지 않음 */
export function isWorkspaceEntryMessage(content: string): boolean {
  return /Workspace auto-started at/i.test(stripHtml(content));
}

/** UI에서 숨길 메시지 */
export function shouldHideMessage(content: string): boolean {
  const plain = stripHtml(content);
  if (/^Dequeued\s*\(/i.test(plain)) {
    return true;
  }
  if (isWorkspaceEntryMessage(content)) {
    return true;
  }
  if (/^model set to\b/i.test(plain)) {
    return true;
  }
  return false;
}

function normalizeCompareText(content: string): string {
  return stripHtml(content).replace(/\s+/g, " ").trim();
}

/** 동일 턴 중간 스트림 말풍선이 최종 본문의 prefix이면 숨김 */
function isSupersededAssistantMessage(
  messages: ChatMessage[],
  index: number
): boolean {
  const m = messages[index];
  if (m.role !== "assistant" || isAgentProcessingMessage(m.content)) {
    return false;
  }
  const plain = normalizeCompareText(m.content);
  if (plain.length < 24) {
    return false;
  }
  for (let j = index + 1; j < messages.length; j += 1) {
    const later = messages[j];
    if (later.role !== "assistant" || isAgentProcessingMessage(later.content)) {
      continue;
    }
    const laterPlain = normalizeCompareText(later.content);
    if (laterPlain.length <= plain.length) {
      continue;
    }
    const sameTurn =
      m.reply_to_prompt_id != null &&
      m.reply_to_prompt_id === later.reply_to_prompt_id;
    if (laterPlain.startsWith(plain) && (sameTurn || plain.length > 40)) {
      return true;
    }
    break;
  }
  return false;
}

/** 동일 턴·동일 본문 assistant 중복 행 제거 (opencode finalize 이후 late edit 등) */
function dedupeIdenticalAssistantMessages(messages: ChatMessage[]): ChatMessage[] {
  const keyToIndex = new Map<string, number>();
  const out: ChatMessage[] = [];

  for (const m of messages) {
    if (m.role !== "assistant" || isAgentProcessingMessage(m.content)) {
      out.push(m);
      continue;
    }
    const plain = normalizeCompareText(m.content);
    if (plain.length < 16) {
      out.push(m);
      continue;
    }
    const key = `${m.reply_to_prompt_id ?? "none"}::${plain}`;
    const prevIdx = keyToIndex.get(key);
    if (prevIdx !== undefined) {
      const prev = out[prevIdx];
      const prevMid = prev.cokacdir_message_id ?? prev.id;
      const mid = m.cokacdir_message_id ?? m.id;
      if (mid >= prevMid) {
        out[prevIdx] = m;
      }
      continue;
    }
    keyToIndex.set(key, out.length);
    out.push(m);
  }
  return out;
}

/** 동일 file_id / 동일 턴·파일명 중복 말풍선 제거 (--sendfile + auto-deliver 등) */
function dedupeIdenticalFileMessages(messages: ChatMessage[]): ChatMessage[] {
  const seenFileIds = new Set<string>();
  const seenNamePrompt = new Set<string>();
  const out: ChatMessage[] = [];
  for (const m of messages) {
    if (m.kind !== "file" || !m.filename) {
      out.push(m);
      continue;
    }
    if (m.file_id) {
      if (seenFileIds.has(m.file_id)) {
        continue;
      }
      seenFileIds.add(m.file_id);
      out.push(m);
      continue;
    }
    const key = `${m.reply_to_prompt_id ?? "none"}::${m.filename.toLowerCase()}`;
    if (seenNamePrompt.has(key)) {
      continue;
    }
    seenNamePrompt.add(key);
    out.push(m);
  }
  return out;
}

/**
 * placeholder/스피너 말풍선 정리.
 * - 뒤에 실제 assistant 답변이 있으면 이전 스피너는 모두 숨김
 * - 아직 응답 중이면 마지막 스피너 하나만 표시
 * - 중간 스트림 말풍선이 최종 본문의 prefix이면 숨김
 */
export function filterMessagesForDisplay(messages: ChatMessage[]): ChatMessage[] {
  const base = messages.filter((m) => !shouldHideMessage(m.content));
  const withoutSpinners = base.filter((m, i) => {
    if (m.role !== "assistant" || !isAgentProcessingMessage(m.content)) {
      return true;
    }
    const hasLaterAssistant = base
      .slice(i + 1)
      .some((x) => x.role === "assistant");
    return !hasLaterAssistant;
  });
  return dedupeIdenticalAssistantMessages(
    dedupeIdenticalFileMessages(
      withoutSpinners.filter(
        (m, i) => !isSupersededAssistantMessage(withoutSpinners, i)
      )
    )
  );
}

/** 시스템 안내 메시지(변환 대상) 여부 */
export function isSystemNoticeMessage(content: string): boolean {
  const plain = stripHtml(content);
  return (
    /^Dequeued\s*\(/i.test(plain) ||
    /^Queued\s*\(/i.test(plain) ||
    (plain.includes("Queued (") && plain.includes("/stopall to cancel")) ||
    isNoActiveRequestMessage(plain) ||
    (/exit code:\s*\d+/i.test(plain) && /\[stderr\]/i.test(plain))
  );
}
