/** 시스템 상태 점등 바 — 대시보드 하단에 가로 1줄 pill 형태로 표시.
 *
 * 항목: AI AGENT OFFICE / 게이트웨이 / 데이터베이스 / AGENT / MCP
 * - AI AGENT OFFICE: 프론트엔드가 렌더된 시점에 항상 초록 (정의상 fixed).
 * - 게이트웨이: `/api/status/summary` 응답 도달 가능 여부.
 * - 데이터베이스: summary.db.postgres.status.
 * - AGENT: summary.agents_status.
 * - MCP: summary.mcps_status.
 */

import { ComponentStatus, useSystemStatus } from "./useSystemStatus";

type SystemStatusBarProps = {
  /** 로그인 후 home/대시보드 표시 중일 때만 true. */
  enabled: boolean;
};

type PillTone = "up" | "degraded" | "down" | "unknown";

type PillSpec = {
  label: string;
  tone: PillTone;
  title: string;
};

function toneOf(status: ComponentStatus): PillTone {
  return status;
}

function toneLabel(tone: PillTone): string {
  switch (tone) {
    case "up":
      return "정상";
    case "degraded":
      return "지연";
    case "down":
      return "장애";
    default:
      return "확인 중";
  }
}

export function SystemStatusBar({ enabled }: SystemStatusBarProps) {
  const { status } = useSystemStatus({ enabled });

  if (!enabled) return null;

  const gatewayTone: PillTone = status.gatewayReachable ? "up" : "down";

  const pills: PillSpec[] = [
    {
      label: "AI AGENT OFFICE",
      tone: "up",
      title: "프론트엔드 정상",
    },
    {
      label: "게이트웨이",
      tone: gatewayTone,
      title: status.gatewayReachable
        ? "게이트웨이 정상"
        : "게이트웨이 응답 없음 — 서비스 중단 가능성",
    },
    {
      label: "데이터베이스",
      tone: toneOf(status.postgres),
      title: `Postgres ${toneLabel(toneOf(status.postgres))}`,
    },
    {
      label: "AGENT",
      tone: toneOf(status.agents),
      title: `워커 ${toneLabel(toneOf(status.agents))}`,
    },
    {
      label: "MCP",
      tone: toneOf(status.mcps),
      title: `MCP ${toneLabel(toneOf(status.mcps))}`,
    },
  ];

  return (
    <div className="system-status-bar" role="status" aria-label="시스템 상태">
      {pills.map((p) => (
        <span
          key={p.label}
          className={`system-status-pill system-status-pill--${p.tone}`}
          title={p.title}
        >
          <span
            className={`system-status-dot system-status-dot--${p.tone}`}
            aria-hidden
          />
          <span className="system-status-label">{p.label}</span>
        </span>
      ))}
    </div>
  );
}
