import { useCallback, useEffect, useState } from "react";
import { fetchFeedbackList, fetchFeedbackSummary, formatKst } from "../adminApi";
import { MetricCard } from "../components/MetricCard";
import { StatusBadge } from "../components/StatusBadge";

type Props = { refreshKey: number };

export function FeedbackPage({ refreshKey }: Props) {
  const [summary, setSummary] = useState<Record<string, unknown> | null>(null);
  const [items, setItems] = useState<Array<Record<string, unknown>>>([]);
  const [filter, setFilter] = useState<"" | "like" | "dislike">("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const [sum, list] = await Promise.all([
        fetchFeedbackSummary(30),
        fetchFeedbackList({
          days: 30,
          feedback: filter || undefined,
        }),
      ]);
      setSummary(sum);
      setItems(list.items);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "로드 실패");
    }
  }, [filter]);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  const daily = (summary?.daily as Array<Record<string, unknown>>) || [];
  const byAgent = (summary?.byAgent as Array<Record<string, unknown>>) || [];

  return (
    <div className="admin-v2-page">
      {error && <p className="error-text">{error}</p>}
      {summary && (
        <div className="admin-v2-kpi-grid">
          <MetricCard title="총 평가" value={Number(summary.total || 0)} />
          <MetricCard
            title="긍정률"
            value={`${summary.positiveRate ?? 0}%`}
            hint={`👍 ${summary.likes} / 👎 ${summary.dislikes}`}
          />
          <MetricCard title="의견 포함" value={Number(summary.withComment || 0)} />
        </div>
      )}
      <div className="admin-v2-toolbar">
        <button
          type="button"
          className={`range-btn${filter === "" ? " is-active" : ""}`}
          onClick={() => setFilter("")}
        >
          전체
        </button>
        <button
          type="button"
          className={`range-btn${filter === "like" ? " is-active" : ""}`}
          onClick={() => setFilter("like")}
        >
          긍정
        </button>
        <button
          type="button"
          className={`range-btn${filter === "dislike" ? " is-active" : ""}`}
          onClick={() => setFilter("dislike")}
        >
          부정
        </button>
      </div>
      {byAgent.length > 0 && (
        <section className="admin-v2-section">
          <h4>에이전트별</h4>
          <div className="admin-v2-table-wrap">
            <table className="admin-table admin-v2-table">
              <thead>
                <tr>
                  <th>에이전트</th>
                  <th>긍정</th>
                  <th>부정</th>
                </tr>
              </thead>
              <tbody>
                {byAgent.map((r) => (
                  <tr key={String(r.agentName)}>
                    <td>{String(r.agentName)}</td>
                    <td>{Number(r.likes)}</td>
                    <td>{Number(r.dislikes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <section className="admin-v2-section">
        <h4>평가 목록 (최근 30일)</h4>
        <div className="admin-v2-table-wrap">
          <table className="admin-table admin-v2-table">
            <thead>
              <tr>
                <th>시각</th>
                <th>평가</th>
                <th>사용자</th>
                <th>에이전트</th>
                <th>의견</th>
              </tr>
            </thead>
            <tbody>
              {items.map((row) => (
                <tr key={String(row.id)}>
                  <td>{formatKst(String(row.createdAt))}</td>
                  <td>
                    <StatusBadge
                      status={row.feedback === "like" ? "success" : "failed"}
                      label={row.feedback === "like" ? "긍정" : "부정"}
                    />
                  </td>
                  <td>
                    {String(row.userName || row.userId)}
                    {row.deptName ? (
                      <div className="admin-v2-cell-sub">{String(row.deptName)}</div>
                    ) : null}
                  </td>
                  <td>{String(row.agentName || "-")}</td>
                  <td>{String(row.comment || "-")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {items.length === 0 && (
          <p className="admin-v2-empty">평가 데이터가 없습니다.</p>
        )}
      </section>
      {daily.length > 0 && (
        <section className="admin-v2-section">
          <h4>일별 추이</h4>
          <div className="admin-v2-table-wrap">
            <table className="admin-table admin-v2-table">
              <thead>
                <tr>
                  <th>날짜</th>
                  <th>긍정</th>
                  <th>부정</th>
                </tr>
              </thead>
              <tbody>
                {daily.slice(-14).map((d) => (
                  <tr key={String(d.date)}>
                    <td>{String(d.date)}</td>
                    <td>{Number(d.likes)}</td>
                    <td>{Number(d.dislikes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
