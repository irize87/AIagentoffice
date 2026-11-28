/** Provider(codex/claude/opencode/agy)별 스탯창 표시 메타 — admin default_model에 따라 동적 반영. */

import type { CharacterColor } from "./characterAssets";
import type { CharacterAbilities, CharacterProfile } from "./characterProfile";
import { characterProfile } from "./characterProfile";

export type RuntimeProvider = "codex" | "claude" | "opencode" | "agy";

const PROVIDER_BY_COLOR: Record<CharacterColor, RuntimeProvider> = {
  red: "codex",
  blue: "agy",
  purple: "opencode",
  orange: "claude",
};

type ProviderSheet = {
  model: string;
  hashtags: readonly string[];
  abilities: CharacterAbilities;
};

const OPENCODE_ONLY_TAGS = new Set(["행정망보안", "비밀취급인가", "무제한사용"]);

/** 점수 JSON에 태그가 아직 없을 때의 도구 태그. 능력 태그는 모델 성능 규칙이 채운다. */
const FALLBACK_HASHTAGS: Record<RuntimeProvider, readonly string[]> = {
  codex: ["자료조사", "법령", "통계", "한글", "엑셀", "공공데이터"],
  agy: ["자료조사", "법령", "통계", "한글", "엑셀", "공공데이터"],
  claude: ["자료조사", "법령", "통계", "한글", "엑셀", "공공데이터"],
  opencode: [
    "법령",
    "통계",
    "한글",
    "엑셀",
    "공공데이터",
    "행정망보안",
    "비밀취급인가",
    "무제한사용",
  ],
};

const SHEET_BY_PROVIDER: Record<RuntimeProvider, ProviderSheet> = {
  codex: {
    model: "ChatGPT Codex (OpenAI)",
    hashtags: FALLBACK_HASHTAGS.codex,
    abilities: {
      speed: 80,
      research: 100,
      reasoning: 80,
      coding: 80,
      cost: 60,
      security: 40,
    },
  },
  agy: {
    model: "Gemini (Google)",
    hashtags: FALLBACK_HASHTAGS.agy,
    abilities: {
      speed: 80,
      research: 80,
      reasoning: 80,
      coding: 60,
      cost: 60,
      security: 60,
    },
  },
  opencode: {
    model: "OpenCode (Qwen)",
    hashtags: FALLBACK_HASHTAGS.opencode,
    abilities: {
      speed: 80,
      research: 80,
      reasoning: 80,
      coding: 80,
      cost: 100,
      security: 100,
    },
  },
  claude: {
    model: "Claude Code (Anthropic)",
    hashtags: FALLBACK_HASHTAGS.claude,
    abilities: {
      speed: 80,
      research: 100,
      reasoning: 100,
      coding: 100,
      cost: 40,
      security: 60,
    },
  },
};

/** DB/API 문자열 → runtime provider. */
export function normalizeRuntimeProvider(raw: string | null | undefined): RuntimeProvider | null {
  const v = String(raw || "").trim().toLowerCase();
  if (v === "gemini") return "agy";
  if (v in SHEET_BY_PROVIDER) return v as RuntimeProvider;
  if (v.startsWith("agy:")) return "agy";
  return null;
}

const ZERO_ABILITIES: CharacterAbilities = {
  speed: 0,
  research: 0,
  reasoning: 0,
  coding: 0,
  cost: 0,
  security: 0,
};

export type ModelScoreRow = Partial<CharacterAbilities> & {
  tags?: readonly string[];
};

export type ModelScoreMap = Readonly<
  Record<string, ModelScoreRow | null | undefined>
>;

function clampAbility(value: unknown): number {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.max(0, Math.min(100, Math.round(number)));
}

/** 캐릭터 default_model → 모델 성능 JSON 키. OpenCode는 Qwen 행 하나. */
export function modelScoreKey(
  defaultModel: string | null | undefined,
  color: CharacterColor,
): string {
  const raw = String(defaultModel || "").trim().toLowerCase();
  if (!raw) return PROVIDER_BY_COLOR[color];
  if (raw === "gemini") return "agy";
  if (raw.startsWith("gemini:")) return `agy:${raw.slice("gemini:".length)}`;
  if (raw === "opencode" || raw.startsWith("opencode:")) return "opencode";
  return raw;
}

/** 관리자 모델 성능 점수. 없거나 비어 있으면 0. */
export function abilitiesForModel(
  modelKey: string,
  modelScores?: ModelScoreMap | null,
): CharacterAbilities {
  const row = modelScores?.[modelKey];
  if (!row) return { ...ZERO_ABILITIES };
  return {
    speed: clampAbility(row.speed),
    research: clampAbility(row.research),
    reasoning: clampAbility(row.reasoning),
    coding: clampAbility(row.coding),
    cost: clampAbility(row.cost),
    security: clampAbility(row.security),
  };
}

function hashtagsForModel(
  modelKey: string,
  modelScores: ModelScoreMap | null | undefined,
  fallback: readonly string[],
): readonly string[] {
  const tags = modelScores?.[modelKey]?.tags;
  const source = Array.isArray(tags)
    ? tags.filter((tag): tag is string => typeof tag === "string" && tag.trim() !== "")
    : fallback;
  if (modelKey === "opencode" || modelKey.startsWith("opencode:")) return source;
  return source.filter((tag) => !OPENCODE_ONLY_TAGS.has(tag));
}

/** 캐릭터 슬롯 + admin default_model → 스탯창 프로필. 능력치와 태그는 모델 성능 JSON. */
export function profileForCharacterSlot(
  color: CharacterColor,
  defaultModel?: string | null,
  modelScores?: ModelScoreMap | null,
): CharacterProfile {
  const base = characterProfile(color);
  const provider =
    normalizeRuntimeProvider(defaultModel) ?? PROVIDER_BY_COLOR[color];
  const sheet = SHEET_BY_PROVIDER[provider];
  const modelKey = modelScoreKey(defaultModel, color);
  return {
    ...base,
    model: sheet.model,
    hashtags: hashtagsForModel(modelKey, modelScores, sheet.hashtags),
    abilities: abilitiesForModel(modelKey, modelScores),
  };
}

export function providerLabel(provider: RuntimeProvider): string {
  const labels: Record<RuntimeProvider, string> = {
    codex: "Codex",
    agy: "Agy (Gemini)",
    opencode: "OpenCode",
    claude: "Claude",
  };
  return labels[provider];
}
