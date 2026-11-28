import { Fragment, useCallback, useEffect, useState } from "react";
import {
  fetchMcps,
  formatKst,
  probeAllMcps,
  probeMcp,
} from "../adminApi";
import { MetricCard } from "../components/MetricCard";
import { StatusBadge } from "../components/StatusBadge";
import { CharacterMcpBadges } from "../components/CharacterMcpBadge";

type Props = { refreshKey: number };

type AgentCoverage = {
  agent_id: string;
  name: string;
  provider: string;
  sort_order?: number;
  ws_connected: boolean;
  configured: boolean;
  cli_ok?: boolean;
};

type McpRow = {
  name: string;
  display_name?: string;
  description?: string;
  scope?: string;
  enabled?: boolean;
  status?: string;
  calls_30m?: number;
  success_rate_30m?: number | null;
  avg_latency_ms?: number;
  last_call_at?: string;
  agent_coverage?: AgentCoverage[];
  agents_configured?: number;
  agents_connected?: number;
};

type ProbeResult = {
  status: string;
  mcp?: string;
  agents_ok?: Array<Record<string, unknown>>;
  agents_fail?: Array<Record<string, unknown>>;
  agents_total?: number;
};

function mapMcpStatus(status: string): string {
  if (status === "up") return "healthy";
  if (status === "degraded") return "warning";
  if (status === "down") return "critical";
  if (status === "unknown") return "unknown";
  return "unmonitored";
}

function ProbePanel({ result }: { result: ProbeResult }) {
  const ok = result.agents_ok || [];
  const fail = result.agents_fail || [];
  if (!ok.length && !fail.length) return null;
  return (
    <div className="admin-v2-mcp-probe">
      <StatusBadge status={mapMcpStatus(result.status)} />
      <ul className="admin-v2-mcp-probe-list">
        {ok.map((a) => (
          <li key={String(a.agent_id)} className="admin-v2-mcp-probe-ok">
            {String(a.agent_name)} ({String(a.provider)}) — OK{" "}
            {a.rtt_ms != null ? `${a.rtt_ms}ms` : ""}
          </li>
        ))}
        {fail.map((a) => (
          <li key={String(a.agent_id)} className="admin-v2-mcp-probe-fail">
            {String(a.agent_name)} ({String(a.provider)}) —{" "}
            {String(a.reason || "fail")}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function McpPage({ refreshKey }: Props) {
  const [items, setItems] = useState<McpRow[]>([]);
  const [summary, setSummary] = useState({
    active_count: 0,
    connected_agents: 0,
    total_agents: 4,
  });
  const [overall, setOverall] = useState("healthy");
  const [error, setError] = useState("");
  const [probing, setProbing] = useState<string | null>(null);
  const [probeAllBusy, setProbeAllBusy] = useState(false);
  const [probeResults, setProbeResults] = useState<Record<string, ProbeResult>>(
    {}
  );

  const load = useCallback(async () => {
    try {
      const res = await fetchMcps();
      setItems((res.mcps || []) as McpRow[]);
      setSummary({
        active_count: res.summary?.active_count ?? res.mcps?.length ?? 0,
        connected_agents: res.summary?.connected_agents ?? 0,
        total_agents: res.summary?.total_agents ?? 4,
      });
      setOverall(mapMcpStatus(String(res.status || "unknown")));
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "로드 실패");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  const onProbe = async (name: string) => {
    setProbing(name);
    setError("");
    try {
      const res = (await probeMcp(name)) as ProbeResult;
      setProbeResults((prev) => ({ ...prev, [name]: res }));
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Probe 실패");
    } finally {
      setProbing(null);
    }
  };

  const onProbeAll = async () => {
    setProbeAllBusy(true);
    setError("");
    try {
      const res = await probeAllMcps();
      const next: Record<string, ProbeResult> = {};
      for (const r of res.results || []) {
        const name = String(r.mcp || "");
        if (name) next[name] = r as ProbeResult;
      }
      setProbeResults(next);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "전체 Probe 실패");
    } finally {
      setProbeAllBusy(false);
    }
  };

  const totalCalls = items.reduce((s, m) => s + Number(m.calls_30m || 0), 0);

  return (
    <div className="admin-v2-page">
      <div className="admin-v2-page-toolbar">
        <p className="admin-v2-page-desc">
          4 Agent(세이지·스파크·프리즘·루나) 공통 MCP. 아이콘은 캐릭터별 Provider
          (Codex·Gemini·보안·Claude)이며, 색이 채워지면 MCP가 설정된 상태입니다.
        </p>
        <button
          type="button"
          className="btn-secondary admin-v2-btn-sm"
          disabled={probeAllBusy || probing !== null}
          onClick={() => void onProbeAll()}
        >
          {probeAllBusy ? "Probe 중…" : "전체 Probe"}
        </button>
      </div>

      {error && <p className="error-text">{error}</p>}

      <div className="admin-v2-kpi-grid">
        <MetricCard title="MCP 종합" value={<StatusBadge status={overall} />} />
        <MetricCard
          title="활성 MCP"
          value={`${summary.active_count}종`}
        />
        <MetricCard
          title="Worker 연결"
          value={`${summary.connected_agents}/${summary.total_agents}`}
        />
        <MetricCard title="30분 호출" value={totalCalls} />
      </div>

      <div className="admin-v2-table-wrap">
        <table className="admin-table admin-v2-table">
          <thead>
            <tr>
              <th>MCP</th>
              <th>상태</th>
              <th>Agent</th>
              <th>30분 호출</th>
              <th>성공률</th>
              <th>평균 지연</th>
              <th>마지막 호출</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {items.map((m) => {
              const coverage = (m.agent_coverage || []) as AgentCoverage[];
              const probe = probeResults[m.name];
              return (
                <Fragment key={m.name}>
                  <tr>
                    <td>
                      <strong>{String(m.display_name || m.name)}</strong>
                      <div className="admin-v2-cell-sub">{m.name}</div>
                      {m.description && (
                        <div className="admin-v2-cell-sub">{m.description}</div>
                      )}
                    </td>
                    <td>
                      <StatusBadge status={mapMcpStatus(String(m.status))} />
                    </td>
                    <td>
                      <CharacterMcpBadges coverage={coverage} />
                      <div className="admin-v2-cell-sub">
                        {m.agents_configured ?? 0}/{m.agents_connected ?? 0} 설정
                      </div>
                    </td>
                    <td>{Number(m.calls_30m || 0)}</td>
                    <td>
                      {m.success_rate_30m != null
                        ? `${m.success_rate_30m}%`
                        : "-"}
                    </td>
                    <td>{Number(m.avg_latency_ms || 0)}ms</td>
                    <td>{formatKst(m.last_call_at)}</td>
                    <td>
                      <button
                        type="button"
                        className="btn-secondary admin-v2-btn-sm"
                        disabled={probing === m.name || probeAllBusy}
                        onClick={() => void onProbe(m.name)}
                      >
                        {probing === m.name ? "…" : "Probe"}
                      </button>
                    </td>
                  </tr>
                  {probe && (
                    <tr className="admin-v2-mcp-probe-row">
                      <td colSpan={8}>
                        <ProbePanel result={probe} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      {items.length === 0 && (
        <p className="admin-v2-empty">
          활성 MCP가 없습니다.{" "}
          <code>scripts/mcp/setup_all_mcp.ps1</code> 실행 후 Worker를
          재시작하세요.
        </p>
      )}
    </div>
  );
}
