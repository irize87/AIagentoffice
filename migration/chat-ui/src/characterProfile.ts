/** 캐릭터 색상별 정적 메타데이터 (프로필·모델·능력치 정보).
 *
 * 동적 데이터(접속 유저 수, 응답 중 메시지 수, 온라인 여부 등)는 `useCharacterStates`에서
 * 별도로 가져와 합성된다. 본 파일은 변하지 않는 캐릭터 프로필만 정의한다.
 *
 * 캐릭터 스탯창의 표시 방향:
 * - RED / PURPLE → 캐릭터의 오른쪽
 * - BLUE / ORANGE → 캐릭터의 왼쪽
 */

import type { CharacterColor } from "./characterAssets";

/** 스탯창이 캐릭터 기준 어느 방향에 뜰지. */
export type StatCardPlacement = "right" | "left";

/** 능력치. 항목당 0~100, 100이 만점. */
export type CharacterAbilities = {
  speed: number;
  research: number;
  reasoning: number;
  coding: number;
  cost: number;
  security: number;
};

export type CharacterProfile = {
  color: CharacterColor;
  /** UI 표기용 이름 (예: "AI AGENT 세이지"). */
  displayName: string;
  /** 프로필 이미지 경로 (public/ 기준 절대 경로). */
  profileImage: string;
  /** 모델 표기명 (예: "ChatGPT (OpenAI)"). */
  model: string;
  /** 해시태그 (앞의 # 없이 단어만). */
  hashtags: readonly string[];
  /** 능력치 — 레이더 차트로 시각화. */
  abilities: CharacterAbilities;
  /** 캐릭터 메인 컬러 (CSS color literal). */
  accentColor: string;
  /** 마우스 hover 시 스탯창이 뜰 방향. */
  placement: StatCardPlacement;
  /** 스탯창의 추가 세로 오프셋(px). 음수면 위로 이동.
   *  PURPLE/ORANGE는 화면 하단에 가까워 카드가 잘리지 않도록 위로 끌어올린다. */
  verticalOffsetPx: number;
};

const PROFILES: Record<CharacterColor, CharacterProfile> = {
  red: {
    color: "red",
    displayName: "AI AGENT 세이지",
    profileImage: "/profile/red_image.png",
    model: "ChatGPT (OpenAI)",
    hashtags: ["자료조사", "법령", "통계", "한글", "엑셀", "공공데이터"],
    abilities: {
      speed: 80,
      research: 100,
      reasoning: 80,
      coding: 80,
      cost: 60,
      security: 40,
    },
    accentColor: "#ef4444",
    placement: "right",
    verticalOffsetPx: -100,
  },
  blue: {
    color: "blue",
    displayName: "AI AGENT 스파크",
    profileImage: "/profile/blue_image.png",
    model: "Gemini (Google)",
    hashtags: ["자료조사", "법령", "통계", "한글", "엑셀", "공공데이터"],
    abilities: {
      speed: 80,
      research: 80,
      reasoning: 80,
      coding: 60,
      cost: 60,
      security: 60,
    },
    accentColor: "#3b82f6",
    placement: "left",
    verticalOffsetPx: -80,
  },
  purple: {
    color: "purple",
    displayName: "AI AGENT 프리즘",
    profileImage: "/profile/purple_image.png",
    model: "OpenCode (Qwen)",
    hashtags: [
      "법령",
      "통계",
      "한글",
      "엑셀",
      "공공데이터",
      "행정망보안",
      "비밀취급인가",
      "무제한사용",
    ],
    abilities: {
      speed: 80,
      research: 80,
      reasoning: 80,
      coding: 80,
      cost: 100,
      security: 100,
    },
    accentColor: "#a855f7",
    placement: "right",
    verticalOffsetPx: -160,
  },
  orange: {
    color: "orange",
    displayName: "AI AGENT 루나",
    profileImage: "/profile/orange_image.png",
    model: "Claude Code (Anthropic)",
    hashtags: ["자료조사", "법령", "통계", "한글", "엑셀", "공공데이터"],
    abilities: {
      speed: 80,
      research: 100,
      reasoning: 100,
      coding: 100,
      cost: 40,
      security: 60,
    },
    accentColor: "#f97316",
    placement: "left",
    verticalOffsetPx: -170,
  },
};

export function characterProfile(color: CharacterColor): CharacterProfile {
  return PROFILES[color];
}

export function isLeftPlacement(color: CharacterColor): boolean {
  return PROFILES[color].placement === "left";
}
