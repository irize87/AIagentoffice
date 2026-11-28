/** 캐릭터 상태 폴링 훅 — `/api/status/summary`를 5초 주기로 호출.
 *
 * - 로그인된 어떤 사용자든 호출 가능(API 자체가 `get_current_user`).
 * - `localWorkingAgentIds`에 들어있는 agent는 서버 상태와 무관하게 `working`으로 override.
 *   (전송 직후~최종 완료 grace까지 캐릭터 working 유지. 오탐 idle 방지)
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  CharacterState,
  normalizeCharacterState,
} from "./characterAssets";
import type { CharacterAbilities } from "./characterProfile";
import type { ModelScoreMap } from "./providerProfile";

const POLL_INTERVAL_MS = 5000;

type SummaryAgent = {
  agent_id: string;
  name: string;
  provider: string;
  character_state: string;
  ws_connected: boolean;
  queue_depth: number;
  active_streams: number;
  /** 현재 채팅창을 열어둔 distinct 유저 수 (탭 여러 개는 1로 집계). */
  active_users?: number;
  /** 현재 연결된 채팅 WebSocket 총 개수 (탭 단위). */
  active_user_ws?: number;
  /** 오늘 누적 프롬프트 수 (date_trunc('day', now()) 이후). */
  today_prompts?: number;
};

type SummaryResponse = {
  agents: SummaryAgent[];
  model_scores?: ModelScoreMap;
};

function normalizeModelScores(raw: ModelScoreMap | undefined): ModelScoreMap {
  if (!raw || typeof raw !== "object") return {};
  const out: Record<string, Partial<CharacterAbilities>> = {};
  for (const [modelId, row] of Object.entries(raw)) {
    if (!row || typeof row !== "object") continue;
    out[modelId.trim().toLowerCase()] = row;
  }
  return out;
}

export type AgentStateMeta = {
  agentId: string;
  name: string;
  state: CharacterState;
  /** 서버 원본 상태(로컬 override 적용 전). */
  serverState: CharacterState;
  wsConnected: boolean;
  /** 현재 대화중인 distinct 사용자 수. */
  activeUsers: number;
  /** 현재 연결된 채팅 WS 개수(탭 합산). */
  activeUserWs: number;
  /** 응답 생성 중 메시지 수. */
  activeStreams: number;
  /** 워커 큐 대기 수. */
  queueDepth: number;
  /** 오늘 누적 프롬프트 수. */
  todayPrompts: number;
};

/** API 응답 character_state → 정규화 (알 수 없는 값·구 stalled는 매핑). */
function normalizeState(raw: string): CharacterState {
  return normalizeCharacterState(raw);
}

type UseCharacterStatesArgs = {
  /** 로그인 사용자만 폴링이 의미 있음. 비활성 시 false. */
  enabled: boolean;
  /** 서버 상태와 무관하게 working으로 강제 표시할 agent_id 집합. */
  localWorkingAgentIds?: ReadonlySet<string>;
};

export function useCharacterStates({
  enabled,
  localWorkingAgentIds,
}: UseCharacterStatesArgs) {
  const [agents, setAgents] = useState<SummaryAgent[]>([]);
  const [modelScores, setModelScores] = useState<ModelScoreMap>({});
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      const token = localStorage.getItem("token");
      const headers: HeadersInit = token
        ? { Authorization: `Bearer ${token}` }
        : {};
      const res = await fetch("/api/status/summary", {
        headers,
        signal: ctrl.signal,
      });
      if (!res.ok) {
        // 401: 토큰 만료 등 — 외부에서 처리되도록 조용히 무시
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as SummaryResponse;
      setAgents(Array.isArray(data.agents) ? data.agents : []);
      setModelScores(normalizeModelScores(data.model_scores));
      setError(null);
    } catch (e) {
      if ((e as { name?: string })?.name === "AbortError") return;
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    void refresh();
    const t = setInterval(() => void refresh(), POLL_INTERVAL_MS);
    return () => {
      clearInterval(t);
      abortRef.current?.abort();
    };
  }, [enabled, refresh]);

  const stateByAgent = useMemo(() => {
    const out = new Map<string, AgentStateMeta>();
    for (const a of agents) {
      const serverState = normalizeState(a.character_state);
      const isLocalWorking =
        localWorkingAgentIds?.has(a.agent_id) ?? false;
      // 로컬 working override는 서버가 unavailable이 아닐 때만 적용
      // (워커가 꺼져있으면 working 애니메이션이 어색)
      const effective: CharacterState =
        isLocalWorking && serverState !== "unavailable"
          ? "working"
          : serverState;
      out.set(a.agent_id, {
        agentId: a.agent_id,
        name: a.name,
        state: effective,
        serverState,
        wsConnected: a.ws_connected,
        activeUsers: a.active_users ?? 0,
        activeUserWs: a.active_user_ws ?? 0,
        activeStreams: a.active_streams ?? 0,
        queueDepth: a.queue_depth ?? 0,
        todayPrompts: a.today_prompts ?? 0,
      });
    }
    // 서버 폴링 응답이 아직 없어도 사용자 입력 즉시 working으로 보여야 하므로,
    // localWorkingAgentIds에 있고 stateByAgent에 누락된 항목을 보강.
    if (localWorkingAgentIds && localWorkingAgentIds.size > 0) {
      for (const aid of localWorkingAgentIds) {
        if (out.has(aid)) continue;
        out.set(aid, {
          agentId: aid,
          name: aid,
          state: "working",
          serverState: "idle",
          wsConnected: false,
          activeUsers: 0,
          activeUserWs: 0,
          activeStreams: 0,
          queueDepth: 0,
          todayPrompts: 0,
        });
      }
    }
    return out;
  }, [agents, localWorkingAgentIds]);

  return { agents, stateByAgent, modelScores, error, refresh };
}
