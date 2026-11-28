import type { Agent } from "./api";
import { agentColorKey } from "./agentDisplay";

/** 캐릭터 색상 → cokacdir `/model` 인자 */
const MODEL_BY_COLOR: Record<string, string> = {
  red: "codex",
  blue: "agy",
  purple: "opencode",
  orange: "claude",
};

/** Agent DB default_model 우선, 없으면 캐릭터 매핑 */
export function defaultModelForAgent(agent: Agent | null | undefined): string {
  if (!agent) return "agy";
  const fromDb = (agent.default_model || "").trim();
  if (fromDb) return fromDb;
  const key = agentColorKey(agent.name);
  if (key && MODEL_BY_COLOR[key]) return MODEL_BY_COLOR[key];
  const p = (agent.provider || "").trim().toLowerCase();
  if (p) return p;
  return "agy";
}
