import { useCallback, useEffect, useState } from "react";
import { fetchWorkers, probeWorker } from "../adminApi";
import { StatusBadge } from "../components/StatusBadge";
import { MetricCard } from "../components/MetricCard";

type Props = { refreshKey: number };

export function WorkersPage({ refreshKey }: Props) {
  const [workers, setWorkers] = useState<Array<Record<string, unknown>>>([]);
  const [summary, setSummary] = useState<Record<string, number>>({});
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await fetchWorkers();
      setWorkers(res.workers);
      setSummary(res.summary);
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
      <div className="admin-v2-kpi-grid">
        <MetricCard title="등록" value={summary.registered ?? 0} />
        <MetricCard title="연결" value={summary.connected ?? 0} />
        <MetricCard title="활성 작업" value={summary.activeJobs ?? 0} />
        <MetricCard title="대기열" value={summary.queueDepth ?? 0} />
      </div>
      <div className="admin-v2-table-wrap">
        <table className="admin-table admin-v2-table">
        <thead>
          <tr>
            <th>에이전트</th>
            <th>Provider</th>
            <th>연결</th>
            <th>상태</th>
            <th>활성</th>
            <th>큐</th>
            <th>오늘 요청</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {workers.map((w) => (
            <tr key={String(w.workerId)}>
              <td>{String(w.name)}</td>
              <td>{String(w.provider)}</td>
              <td>
                <StatusBadge status={String(w.connectionStatus)} />
              </td>
              <td>
                <StatusBadge status={String(w.status)} />
              </td>
              <td>{Number(w.activeJobs)}</td>
              <td>{Number(w.queueDepth)}</td>
              <td>{Number(w.todayRequests)}</td>
              <td>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => void probeWorker(String(w.workerId))}
                >
                  Ping
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </div>
  );
}
