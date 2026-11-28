import { Fragment, createElement, type ReactNode } from "react";
import type { Agent } from "./api";

/** AI AGENT 1~4 → 컨셉 색상 키. */
export type AgentColorKey = "red" | "blue" | "purple" | "orange";

const COLOR_BY_ORDINAL: Record<number, AgentColorKey> = {
  1: "red",
  2: "blue",
  3: "purple",
  4: "orange",
};

/** 색상 키별 한글 표시명 (괄호 안은 색상 한글명). */
const KOREAN_NAME_BY_COLOR: Record<AgentColorKey, string> = {
  red: "세이지",
  blue: "스파크",
  purple: "프리즘",
  orange: "루나",
};

/** 한글 표시명 → 색상 키 역매핑 (characterProfile.displayName 같은 사전 가공된 이름 인식용). */
const COLOR_BY_KOREAN_KEYWORD: Array<{ keyword: string; color: AgentColorKey }> = [
  { keyword: "세이지", color: "red" },
  { keyword: "스파크", color: "blue" },
  { keyword: "프리즘", color: "purple" },
  { keyword: "루나", color: "orange" },
];

/** DB 이름에서 1~4 순번을 추출 → 컨셉 색상 키. 매칭 실패 시 null. */
export function agentColorKey(name: string): AgentColorKey | null {
  const m =
    name.match(/(?:모델|agent)\s*(\d+)/i) ?? name.match(/(\d+)\s*$/);
  const n = m ? Number(m[1]) : NaN;
  if (Number.isFinite(n)) {
    const fromOrdinal = COLOR_BY_ORDINAL[n];
    if (fromOrdinal) return fromOrdinal;
  }
  for (const { keyword, color } of COLOR_BY_KOREAN_KEYWORD) {
    if (name.includes(keyword)) return color;
  }
  return null;
}

/** DB 에이전트명 → UI 표시명. 1~4는 세이지/스파크/프리즘/루나로 치환. */
export function displayAgentName(name: string): string {
  const key = agentColorKey(name);
  if (key) return `AI AGENT ${KOREAN_NAME_BY_COLOR[key]}`;
  return name;
}

/** 색상이 적용된 React 노드 표시명.
 *
 * 결과 DOM 예: `<span class="agent-name">AI AGENT <span class="agent-name-color agent-name-color-red">세이지</span></span>`
 * 색상 키가 없으면 원본 문자열을 그대로 반환.
 */
export function displayAgentNameNode(name: string): ReactNode {
  const key = agentColorKey(name);
  if (!key) return name;
  return createElement(
    "span",
    { className: "agent-name" },
    "AI AGENT ",
    createElement(
      "span",
      { className: `agent-name-color agent-name-color-${key}` },
      KOREAN_NAME_BY_COLOR[key],
    ),
  );
}

/** JSX <Fragment> 형태가 필요한 경우에 사용. */
export function AgentNameNode({ name }: { name: string }): ReactNode {
  return createElement(Fragment, null, displayAgentNameNode(name));
}

export function agentSortKey(name: string): number {
  const m = name.match(/(\d+)/);
  return m ? Number(m[1]) : 999;
}

export function sortAgents(list: Agent[]): Agent[] {
  return [...list].sort((a, b) => {
    const d = agentSortKey(a.name) - agentSortKey(b.name);
    if (d !== 0) return d;
    return a.name.localeCompare(b.name);
  });
}

export function pickFirstAgent(list: Agent[]): Agent | null {
  const sorted = sortAgents(list);
  return sorted.find((a) => a.status === "online") ?? sorted[0] ?? null;
}
