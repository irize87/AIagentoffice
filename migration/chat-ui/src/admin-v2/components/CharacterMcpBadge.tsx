import type { ReactNode } from "react";
import { Shield } from "lucide-react";
import { agentOrdinalFromName } from "../../characterAssets";

export type AgentCoverageLike = {
  agent_id: string;
  name: string;
  provider: string;
  sort_order?: number;
  ws_connected: boolean;
  configured: boolean;
  cli_ok?: boolean;
};

export type McpBadgeState = "active" | "warn" | "off";

export type CharacterSlot = 1 | 2 | 3 | 4;

export type SlotIconKind = "codex" | "opencode" | "gemini" | "shield" | "claude";

const SLOT_LABEL: Record<CharacterSlot, string> = {
  1: "세이지",
  2: "스파크",
  3: "프리즘",
  4: "루나",
};

/** 캐릭터 슬롯별 컨셉 색 (활성). */
export const SLOT_THEME: Record<
  CharacterSlot,
  { accent: string; bg: string; border: string }
> = {
  1: { accent: "#dc2626", bg: "#fef2f2", border: "#fecaca" },
  2: { accent: "#2563eb", bg: "#eff6ff", border: "#bfdbfe" },
  3: { accent: "#7c3aed", bg: "#f5f3ff", border: "#ddd6fe" },
  4: { accent: "#ea580c", bg: "#fff7ed", border: "#fed7aa" },
};

export function resolveCharacterSlot(c: AgentCoverageLike): CharacterSlot | null {
  const fromOrder = Number(c.sort_order || 0);
  if (fromOrder >= 1 && fromOrder <= 4) return fromOrder as CharacterSlot;
  const ord = agentOrdinalFromName(c.name || "");
  if (ord != null && ord >= 1 && ord <= 4) return ord as CharacterSlot;
  const p = String(c.provider || "").toLowerCase();
  const byProvider: Record<string, CharacterSlot> = {
    codex: 1,
    agy: 2,
    gemini: 2,
    opencode: 3,
    claude: 4,
  };
  return byProvider[p] ?? null;
}

export function iconKindForSlot(
  slot: CharacterSlot,
  provider: string,
): SlotIconKind {
  if (slot === 1) {
    return String(provider || "").toLowerCase() === "opencode" ? "opencode" : "codex";
  }
  if (slot === 2) return "gemini";
  if (slot === 3) return "shield";
  return "claude";
}

export function mcpBadgeState(c: AgentCoverageLike): McpBadgeState {
  if (!c.ws_connected) return "off";
  if (c.configured) return "active";
  return "warn";
}

function IconCodex() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="admin-v2-mcp-icon-svg">
      <path
        fill="currentColor"
        d="M12 2.5c-2.4 0-4.6 1-6.2 2.6L8.8 8c1-.9 2.3-1.5 3.7-1.5 1.8 0 3.4.8 4.5 2.1l2.9-2.4C18.1 4.2 15.2 2.5 12 2.5zm-6.2 4.1C4.2 8.7 3 10.3 3 12s1.2 3.3 2.8 4.4l2.9-2.4c-.7-.9-1.1-2-1.1-3.2 0-1.2.4-2.3 1.1-3.2L5.8 6.6zM12 21.5c2.4 0 4.6-1 6.2-2.6l-3-2.5c-1 .9-2.3 1.5-3.7 1.5-1.8 0-3.4-.8-4.5-2.1l-2.9 2.4c1.6 1.9 4.5 3.3 7.9 3.3zm6.2-4.1c1.6-1.1 2.8-2.7 2.8-4.4s-1.2-3.3-2.8-4.4l-2.9 2.4c.7.9 1.1 2 1.1 3.2 0 1.2-.4 2.3-1.1 3.2l2.9 2.4zM12 10.5c-.8 0-1.5.7-1.5 1.5s.7 1.5 1.5 1.5 1.5-.7 1.5-1.5-.7-1.5-1.5-1.5z"
      />
    </svg>
  );
}

function IconOpenCode() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="admin-v2-mcp-icon-svg">
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M8 7l-4 5 4 5M16 7l4 5-4 5M13.5 6l-3 12"
      />
    </svg>
  );
}

function IconGemini() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="admin-v2-mcp-icon-svg">
      <path
        fill="currentColor"
        d="M12 2l1.8 6.2L20 10l-6.2 1.8L12 18l-1.8-6.2L4 10l6.2-1.8L12 2zm0 13.5l.9 3.1 3.1.9-3.1.9-.9 3.1-.9-3.1-3.1-.9 3.1-.9.9-3.1z"
      />
    </svg>
  );
}

function IconClaude() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="admin-v2-mcp-icon-svg">
      <path
        fill="currentColor"
        d="M12 3c-1.2 0-2.3.4-3.2 1.1-.5-.1-1-.2-1.5-.1-2.2.3-3.8 2.2-3.8 4.4 0 .8.2 1.6.6 2.3-1.1 1.5-1 3.6.2 5.1-.3.6-.4 1.3-.4 2 0 2.2 1.6 4.1 3.8 4.4.5.1 1-.1 1.5-.2.9.7 2 1.1 3.2 1.1s2.3-.4 3.2-1.1c.5.1 1 .2 1.5.1 2.2-.3 3.8-2.2 3.8-4.4 0-.7-.1-1.4-.4-2 1.2-1.5 1.3-3.6.2-5.1.4-.7.6-1.5.6-2.3 0-2.2-1.6-4.1-3.8-4.4-.5-.1-1 .1-1.5.1C14.3 3.4 13.2 3 12 3zm0 3.2c2.5 0 4.5 2 4.5 4.5S14.5 15.2 12 15.2 7.5 13.2 7.5 10.7 9.5 6.2 12 6.2z"
      />
    </svg>
  );
}

function SlotIcon({ kind }: { kind: SlotIconKind }) {
  switch (kind) {
    case "codex":
      return <IconCodex />;
    case "opencode":
      return <IconOpenCode />;
    case "gemini":
      return <IconGemini />;
    case "shield":
      return <Shield size={14} strokeWidth={2.2} aria-hidden />;
    case "claude":
      return <IconClaude />;
    default:
      return null;
  }
}

function badgeTitle(c: AgentCoverageLike, slot: CharacterSlot, state: McpBadgeState): string {
  const label = SLOT_LABEL[slot];
  if (state === "off") return `${label}: WS 끊김`;
  if (state === "warn") return `${label}: MCP 미설정`;
  return `${label}: MCP 설정됨`;
}

type BadgeProps = {
  coverage: AgentCoverageLike;
};

export function CharacterMcpBadge({ coverage }: BadgeProps) {
  const slot = resolveCharacterSlot(coverage);
  if (slot == null) return null;

  const state = mcpBadgeState(coverage);
  const kind = iconKindForSlot(slot, coverage.provider);
  const theme = SLOT_THEME[slot];
  const title = badgeTitle(coverage, slot, state);

  let style: React.CSSProperties | undefined;
  let className = "admin-v2-mcp-badge";

  if (state === "off") {
    className += " admin-v2-mcp-badge--off";
  } else if (state === "active") {
    className += " admin-v2-mcp-badge--active";
    style = {
      background: theme.accent,
      borderColor: theme.accent,
      color: "#fff",
    };
  } else {
    className += " admin-v2-mcp-badge--warn";
    style = {
      background: theme.bg,
      borderColor: theme.border,
      color: theme.accent,
    };
  }

  return (
    <span className={className} style={style} title={title}>
      <SlotIcon kind={kind} />
    </span>
  );
}

export function CharacterMcpBadges({
  coverage,
}: {
  coverage: AgentCoverageLike[];
}): ReactNode {
  const sorted = [...coverage]
    .map((c) => ({ c, slot: resolveCharacterSlot(c) }))
    .filter((x): x is { c: AgentCoverageLike; slot: CharacterSlot } => x.slot != null)
    .sort((a, b) => a.slot - b.slot);

  return (
    <div className="admin-v2-mcp-badges" title="세이지·스파크·프리즘·루나">
      {sorted.map(({ c }) => (
        <CharacterMcpBadge key={c.agent_id} coverage={c} />
      ))}
    </div>
  );
}
