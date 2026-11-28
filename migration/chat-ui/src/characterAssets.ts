/** AI Office 캐릭터 WebM 자산 카탈로그.
 *
 * - 4명의 캐릭터(red/blue/purple/orange)가 AI AGENT 1~4에 1:1 대응.
 * - 상태축은 4종(`idle`/`working`/`busy_queue`/`unavailable`)이며,
 *   `busy_queue`는 별도 애셋이 없어 `working`과 동일한 애셋 풀을 공유한다.
 * - `waiting`(구 stopped)은 idle 풀에 포함되어 유휴 시 랜덤 재생된다.
 * - `sleep`은 비활성 — unavailable은 charging/repair만 사용.
 */

import type { Agent } from "./api";

export type CharacterColor = "red" | "blue" | "purple" | "orange";

/** 게이트웨이가 산출하는 캐릭터 상태. */
export type CharacterState =
  | "idle"
  | "working"
  | "busy_queue"
  | "unavailable";

/** state → 사용할 변형(파일) 목록. busy_queue는 working과 동일 풀 사용. */
const STATE_VARIANTS: Record<CharacterState, readonly string[]> = {
  idle: ["stand", "coffee", "eat", "phone", "waiting"],
  working: ["type", "write", "news", "report"],
  busy_queue: ["type", "write", "news", "report"],
  unavailable: ["charging", "repair"],
} as const;

/** 관리자 테스트 드롭다운에 노출할 상태 — busy_queue 는 working 과 동일 파일 풀이라 제외. */
const TEST_STATES: readonly CharacterState[] = [
  "idle",
  "working",
  "unavailable",
];

/** (state, variant) 페어 — 관리자 테스트 드롭다운 옵션 표현. */
export type CharacterAnimKey = {
  state: CharacterState;
  variant: string;
};

/** 모든 (state, variant) 페어 평탄 배열 — 관리자 테스트 드롭다운용. */
export const ALL_TEST_ANIMS: ReadonlyArray<CharacterAnimKey> = TEST_STATES.flatMap(
  (st) => STATE_VARIANTS[st].map((v) => ({ state: st, variant: v })),
);

/** 슬롯 인덱스(0..3) → 색상. dashboardFixedLayout.ts의 배치 순서와 동일. */
export const SLOT_COLORS: readonly CharacterColor[] = [
  "red",
  "blue",
  "purple",
  "orange",
];

/** WebM URL 생성 — `/webm/{color}/{state}_{variant}.webm`. */
export function characterAssetUrl(
  color: CharacterColor,
  state: CharacterState,
  variant: string,
): string {
  // busy_queue도 파일은 working_*.webm을 가리키도록 변환
  const fileState = state === "busy_queue" ? "working" : state;
  return `/webm/${color}/${fileState}_${variant}.webm`;
}

/** 특정 상태에서 사용 가능한 모든 webm URL을 반환. */
export function variantsForState(
  color: CharacterColor,
  state: CharacterState,
): string[] {
  return STATE_VARIANTS[state].map((v) => characterAssetUrl(color, state, v));
}

/** src 문자열에서 색상 추출. `/webm/blue/idle_stand.webm` → 'blue'. */
export function parseColorFromSrc(src: string): CharacterColor | null {
  const m = /\/webm\/(red|blue|purple|orange)\//i.exec(src);
  return (m?.[1]?.toLowerCase() as CharacterColor) || null;
}

/** Agent 이름에서 순번(1..4)을 추출. */
export function agentOrdinalFromName(name: string): number | null {
  const m = /AI\s*AGENT\s*(\d+)/i.exec(name);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) && n >= 1 && n <= SLOT_COLORS.length ? n : null;
}

/** Agent → 색상 매핑. 이름 매칭 실패 시 정렬 인덱스 fallback. */
export function colorForAgent(
  agent: Pick<Agent, "id" | "name">,
  fallbackIndex: number,
): CharacterColor {
  const ord = agentOrdinalFromName(agent.name);
  const idx = ord !== null ? ord - 1 : fallbackIndex;
  return SLOT_COLORS[idx] ?? SLOT_COLORS[0];
}

/** 정렬된 Agent 배열에서 슬롯 → agent_id 매핑. */
export function buildSlotAgentMap(
  agents: readonly Pick<Agent, "id" | "name">[],
): (string | null)[] {
  const map: (string | null)[] = [null, null, null, null];
  agents.forEach((a, idx) => {
    const color = colorForAgent(a, idx);
    const slotIdx = SLOT_COLORS.indexOf(color);
    if (slotIdx >= 0 && map[slotIdx] === null) {
      map[slotIdx] = a.id;
    }
  });
  return map;
}

/** state가 유효한지 검사. 구 `stalled`는 working으로 취급. */
export function isValidCharacterState(s: string): s is CharacterState {
  return (
    s === "idle" ||
    s === "working" ||
    s === "busy_queue" ||
    s === "unavailable"
  );
}

/** API/레거시 값을 현재 CharacterState로 정규화. */
export function normalizeCharacterState(raw: string): CharacterState {
  if (raw === "stalled") return "working";
  return isValidCharacterState(raw) ? raw : "idle";
}

/** 같은 상태 풀에서 현재 변형을 제외한 무작위 다음 변형 URL 반환.
 *
 * - 풀에 1개뿐이면 같은 URL을 그대로 반환(전환 안 함).
 */
export function pickNextVariant(
  color: CharacterColor,
  state: CharacterState,
  currentUrl: string | null,
): string {
  const pool = variantsForState(color, state);
  if (pool.length === 0) return "";
  if (pool.length === 1) return pool[0];
  if (!currentUrl) {
    return pool[Math.floor(Math.random() * pool.length)];
  }
  const others = pool.filter((u) => u !== currentUrl);
  if (others.length === 0) return pool[0];
  return others[Math.floor(Math.random() * others.length)];
}

/** URL에서 variant 키 추출. 예: `/webm/red/idle_stand.webm` → 'stand'. */
export function variantKeyFromUrl(url: string): string {
  const m = /\/[^/]+_([^/]+?)\.webm$/i.exec(url);
  return m?.[1] ?? "";
}

/** state별 variant 사용량 카운터 — 모듈 전역, 4개 슬롯 사이에서만 공유. */
const inUse: Map<CharacterState, Map<string, number>> = new Map();

function bucket(state: CharacterState): Map<string, number> {
  let b = inUse.get(state);
  if (!b) {
    b = new Map<string, number>();
    inUse.set(state, b);
  }
  return b;
}

/** 한 캐릭터가 (state, variant)를 점유했음을 등록. */
export function registerVariant(state: CharacterState, variantKey: string): void {
  if (!variantKey) return;
  const b = bucket(state);
  b.set(variantKey, (b.get(variantKey) ?? 0) + 1);
}

/** 점유 해제. */
export function unregisterVariant(
  state: CharacterState,
  variantKey: string,
): void {
  if (!variantKey) return;
  const b = bucket(state);
  const c = (b.get(variantKey) ?? 0) - 1;
  if (c <= 0) b.delete(variantKey);
  else b.set(variantKey, c);
}

/** 사용량이 가장 적은 variant URL을 우선 선택해 동시 중복을 회피.
 *
 * - `currentUrl`은 가능하면 제외(같은 캐릭터가 같은 클립을 연속 재생하지 않도록).
 * - 동률은 무작위 선택.
 */
export function pickLeastUsedVariant(
  color: CharacterColor,
  state: CharacterState,
  currentUrl: string | null,
): string {
  const pool = variantsForState(color, state);
  if (pool.length === 0) return "";
  if (pool.length === 1) return pool[0];
  const others = currentUrl ? pool.filter((u) => u !== currentUrl) : pool;
  const target = others.length > 0 ? others : pool;
  const b = bucket(state);
  const ranked = target.map((u) => ({
    url: u,
    count: b.get(variantKeyFromUrl(u)) ?? 0,
  }));
  const minCount = Math.min(...ranked.map((r) => r.count));
  const candidates = ranked.filter((r) => r.count === minCount);
  return candidates[Math.floor(Math.random() * candidates.length)].url;
}
