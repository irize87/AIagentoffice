import { useCallback, useEffect, useState } from "react";
import {
  fetchOverviewRealtime,
  fetchOverviewTrends,
  fetchServiceMap,
  formatKst,
} from "../adminApi";
import { MetricCard } from "../components/MetricCard";
import { StatusBadge } from "../components/StatusBadge";

type Props = { refreshKey: number };

export function OverviewPage({ refreshKey }: Props) {
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [nodes, setNodes] = useState<Array<{ id: string; label: string; status: string }>>(
    []
  );
  const [trends, setTrends] = useState<Array<Record<string, unknown>>>([]);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const [rt, sm, tr] = await Promise.all([
        fetchOverviewRealtime(),
        fetchServiceMap(),
        fetchOverviewTrends(7),
      ]);
      setData(rt);
      setNodes(sm.nodes || []);
      setTrends(tr.points || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "로드 실패");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  return (
    <div className="admin-v2-page">
      {error && <p className="error-text">{error}</p>}
      {data && (
        <>
          <div className="admin-v2-kpi-grid">
            <MetricCard
              title="시스템 상태"
              value={
                <StatusBadge status={String(data.overallStatus || "unmonitored")} />
              }
            />
            <MetricCard title="활성 장애" value={Number(data.activeIncidents || 0)} />
            <MetricCard title="5분 성공률" value={`${data.successRate5m ?? 0}%`} />
            <MetricCard title="대기열" value={Number(data.queueDepth || 0)} />
            <MetricCard title="p95 완료" value={`${data.p95TotalLatencyMs ?? 0}ms`} />
            <MetricCard
              title="마지막 갱신"
              value={formatKst(String(data.updatedAt || ""))}
            />
          </div>
          <section className="admin-v2-section">
            <h4>서비스 흐름</h4>
            <div className="admin-v2-service-map">
              {nodes.map((n) => (
                <div key={n.id} className="admin-v2-service-node">
                  <StatusBadge status={n.status} />
                  <span>{n.label}</span>
                </div>
              ))}
            </div>
          </section>
          <section className="admin-v2-section">
            <h4>요청 추이 (7일)</h4>
            <div className="admin-v2-table-wrap">
            <table className="admin-table admin-v2-table">
              <thead>
                <tr>
                  <th>시각</th>
                  <th>전체</th>
                  <th>성공</th>
                  <th>실패</th>
                  <th>p95(ms)</th>
                </tr>
              </thead>
              <tbody>
                {trends.slice(-12).map((p) => (
                  <tr key={String(p.time)}>
                    <td>{formatKst(String(p.time))}</td>
                    <td>{Number(p.total)}</td>
                    <td>{Number(p.success)}</td>
                    <td>{Number(p.failed)}</td>
                    <td>{Number(p.p95Ms)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
