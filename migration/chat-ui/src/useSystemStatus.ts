/** 시스템 상태 폴링 훅 — `/api/status/summary` 를 5초 주기로 호출.
 *
 * - 로그인된 사용자 누구나 호출 가능 (백엔드가 `get_current_user` 만 요구).
 * - 게이트웨이가 꺼져 있으면 응답 자체가 없으므로,
 *   fetch 실패(네트워크 에러/타임아웃) + 연속 실패 횟수 → `gatewayReachable=false` 로 추론.
 * - SystemStatusBar 에서 5개 핵심 컴포넌트 점등에 사용.
 */

import { useCallback, useEffect, useRef, useState } from "react";

const POLL_INTERVAL_MS = 5000;
/** 폴링 주기보다 짧아야 다음 호출과 충돌하지 않음. */
const FETCH_TIMEOUT_MS = 3500;
/** 연속 실패가 이 횟수 이상이면 "게이트웨이 down" 으로 간주 — 일시적 패킷 손실 방지. */
const GATEWAY_DOWN_THRESHOLD = 2;

/** 백엔드 status.py 의 4단계 값. */
export type ComponentStatus = "up" | "degraded" | "down" | "unknown";

type StatusSummaryPayload = {
  status?: string;
  system?: string;
  db?: {
    postgres?: { status?: string };
  };
  agents_status?: string;
  mcps_status?: string;
};

export type SystemStatus = {
  /** 게이트웨이 도달 가능 여부 — fetch 자체가 실패하면 false. */
  gatewayReachable: boolean;
  /** Postgres 상태 (도달 불가 시 unknown). */
  postgres: ComponentStatus;
  /** 워커(에이전트) 종합 상태. */
  agents: ComponentStatus;
  /** MCP 종합 상태. */
  mcps: ComponentStatus;
  /** 마지막 성공 응답 시각 (ms epoch). */
  lastUpdatedAt: number | null;
  /** 마지막 fetch 시도가 실패했는지. */
  hasError: boolean;
};

function normalize(raw: string | undefined): ComponentStatus {
  if (raw === "up" || raw === "degraded" || raw === "down") return raw;
  return "unknown";
}

const INITIAL_STATUS: SystemStatus = {
  gatewayReachable: true,
  postgres: "unknown",
  agents: "unknown",
  mcps: "unknown",
  lastUpdatedAt: null,
  hasError: false,
};

type UseSystemStatusArgs = {
  /** false 면 폴링하지 않음 (로그인 전 등). */
  enabled: boolean;
};

export function useSystemStatus({ enabled }: UseSystemStatusArgs): {
  status: SystemStatus;
  refresh: () => void;
} {
  const [status, setStatus] = useState<SystemStatus>(INITIAL_STATUS);
  const failCountRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    // 이전 인플라이트 요청은 cancel 하되, 그 cancel 은 "실패" 로 잡지 않는다.
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    // 타임아웃은 우리 의도이므로 별도 플래그로 식별 (외부 abort 와 구분).
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      ctrl.abort();
    }, FETCH_TIMEOUT_MS);

    try {
      const token = localStorage.getItem("token");
      const headers: HeadersInit = token
        ? { Authorization: `Bearer ${token}` }
        : {};
      const res = await fetch("/api/status/summary", {
        headers,
        signal: ctrl.signal,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as StatusSummaryPayload;
      failCountRef.current = 0;
      setStatus({
        gatewayReachable: true,
        postgres: normalize(data.db?.postgres?.status),
        agents: normalize(data.agents_status),
        mcps: normalize(data.mcps_status),
        lastUpdatedAt: Date.now(),
        hasError: false,
      });
    } catch (e) {
      const isAbort = (e as { name?: string })?.name === "AbortError";
      // 외부 cancel(다음 폴링 시작 / cleanup) 은 실패가 아니므로 상태 갱신 없이 종료.
      if (isAbort && !timedOut) return;
      failCountRef.current += 1;
      const reachable = failCountRef.current < GATEWAY_DOWN_THRESHOLD;
      setStatus((prev) => ({
        ...prev,
        gatewayReachable: reachable,
        // 게이트웨이 down 으로 판정되면 하위 컴포넌트도 알 수 없음 처리.
        postgres: reachable ? prev.postgres : "unknown",
        agents: reachable ? prev.agents : "unknown",
        mcps: reachable ? prev.mcps : "unknown",
        hasError: true,
      }));
    } finally {
      clearTimeout(timer);
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) {
      setStatus(INITIAL_STATUS);
      failCountRef.current = 0;
      return;
    }
    void refresh();
    const t = setInterval(() => void refresh(), POLL_INTERVAL_MS);
    return () => {
      clearInterval(t);
      abortRef.current?.abort();
    };
  }, [enabled, refresh]);

  return { status, refresh };
}
