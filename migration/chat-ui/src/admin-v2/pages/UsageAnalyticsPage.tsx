import { useCallback, useEffect, useState } from "react";
import {
  fetchAnalyticsAdoption,
  fetchAnalyticsDepartments,
  fetchAnalyticsHeatmap,
  fetchAnalyticsQuality,
  fetchAnalyticsSummary,
  fetchAnalyticsVolume,
  recomputeAnalytics,
} from "../adminApi";
import { MetricCard } from "../components/MetricCard";

type Props = { refreshKey: number };

const DOW_LABELS = ["일", "월", "화", "수", "목", "금", "토"];

export function UsageAnalyticsPage({ refreshKey }: Props) {
  const [days, setDays] = useState(30);
  const [summary, setSummary] = useState<Record<string, unknown> | null>(null);
  const [adoption, setAdoption] = useState<Array<Record<string, unknown>>>([]);
  const [volume, setVolume] = useState<Array<Record<string, unknown>>>([]);
  const [quality, setQuality] = useState<Array<Record<string, unknown>>>([]);
  const [departments, setDepartments] = useState<Array<Record<string, unknown>>>([]);
  const [heatmap, setHeatmap] = useState<{
    cells: Array<{ dow: number; hour: number; prompts: number }>;
    maxPrompts: number;
  } | null>(null);
  const [error, setError] = useState("");
  const [recomputing, setRecomputing] = useState(false);

  const load = useCallback(async () => {
    setError("");
    try {
      const [sm, ad, vol, ql, dept, hm] = await Promise.all([
        fetchAnalyticsSummary(days),
        fetchAnalyticsAdoption(days),
        fetchAnalyticsVolume(days),
        fetchAnalyticsQuality(days),
        fetchAnalyticsDepartments(days),
        fetchAnalyticsHeatmap(),
      ]);
      setSummary(sm);
      setAdoption((ad.points as Array<Record<string, unknown>>) || []);
      setVolume((vol.points as Array<Record<string, unknown>>) || []);
      setQuality((ql.points as Array<Record<string, unknown>>) || []);
      setDepartments((dept.items as Array<Record<string, unknown>>) || []);
      setHeatmap(hm);
    } catch (e) {
      setError(e instanceof Error ? e.message : "로드 실패");
    }
  }, [days]);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  const onRecompute = async () => {
    setRecomputing(true);
    setError("");
    try {
      await recomputeAnalytics(days);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "재집계 실패");
    } finally {
      setRecomputing(false);
    }
  };

  const heatmapCell = (dow: number, hour: number) => {
    const cell = heatmap?.cells.find((c) => c.dow === dow && c.hour === hour);
    const val = cell?.prompts ?? 0;
    const max = heatmap?.maxPrompts || 1;
    const intensity = Math.min(1, val / max);
    return (
      <td
        key={`${dow}-${hour}`}
        className="admin-v2-heatmap-cell"
        style={{
          background: `rgba(37, 99, 235, ${0.08 + intensity * 0.72})`,
        }}
        title={`${DOW_LABELS[dow]} ${hour}시: ${val}건`}
      >
        {val > 0 ? val : ""}
      </td>
    );
  };

  return (
    <div className="admin-v2-page">
      <div className="admin-v2-toolbar">
        <label>
          기간
          <select value={days} onChange={(e) => setDays(Number(e.target.value))}>
            <option value={7}>7일</option>
            <option value={30}>30일</option>
            <option value={90}>90일</option>
          </select>
        </label>
        <button
          type="button"
          className="btn-secondary"
          disabled={recomputing}
          onClick={() => void onRecompute()}
        >
          {recomputing ? "재집계 중…" : "집계 재계산"}
        </button>
      </div>
      {error && <p className="error-text">{error}</p>}
      {summary && (
        <div className="admin-v2-kpi-grid">
          <MetricCard title="DAU" value={Number(summary.dau || 0)} />
          <MetricCard
            title="침투율"
            value={`${summary.penetrationPct ?? 0}%`}
            hint={`분모 ${summary.eligibleUsers ?? 0}명`}
          />
          <MetricCard title="WAU(7d)" value={Number(summary.wau7d || 0)} />
          <MetricCard title="MAU(30d)" value={Number(summary.mau30d || 0)} />
          <MetricCard title="프롬프트" value={Number(summary.promptsTotal || 0)} />
          <MetricCard title="성공률" value={`${summary.successRatePct ?? 0}%`} />
          <MetricCard
            title="긍정 피드백"
            value={`${summary.positiveFeedbackPct ?? 0}%`}
          />
          <MetricCard
            title="전기 대비"
            value={
              summary.promptDeltaPct != null
                ? `${Number(summary.promptDeltaPct) > 0 ? "+" : ""}${summary.promptDeltaPct}%`
                : "-"
            }
          />
        </div>
      )}

      <section className="admin-v2-section">
        <h4>상위 부서별 이용 (parent_dept_id 기준)</h4>
        <div className="admin-v2-table-wrap">
          <table className="admin-table admin-v2-table">
            <thead>
              <tr>
                <th>상위 부서</th>
                <th>활성 사용자</th>
                <th>프롬프트</th>
                <th>세션</th>
                <th>긍정률</th>
              </tr>
            </thead>
            <tbody>
              {departments.length === 0 && (
                <tr>
                  <td colSpan={5}>집계 데이터 없음 — 「집계 재계산」 실행</td>
                </tr>
              )}
              {departments.map((d) => (
                <tr key={String(d.parentDeptId)}>
                  <td>{String(d.parentDeptName || d.parentDeptId)}</td>
                  <td>{Number(d.activeUsers || 0)}</td>
                  <td>{Number(d.prompts || 0)}</td>
                  <td>{Number(d.sessions || 0)}</td>
                  <td>{String(d.positiveRatePct ?? 0)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="admin-v2-section">
        <h4>도입·활성 추이</h4>
        <div className="admin-v2-table-wrap">
          <table className="admin-table admin-v2-table">
            <thead>
              <tr>
                <th>일자</th>
                <th>DAU</th>
                <th>침투율</th>
                <th>로그인</th>
                <th>방 생성</th>
              </tr>
            </thead>
            <tbody>
              {adoption.slice(-14).map((p) => (
                <tr key={String(p.date)}>
                  <td>{String(p.date)}</td>
                  <td>{Number(p.dau || 0)}</td>
                  <td>{String(p.penetrationPct ?? 0)}%</td>
                  <td>{Number(p.logins || 0)}</td>
                  <td>{Number(p.roomsCreated || 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="admin-v2-section">
        <h4>이용량·품질 추이 (최근 14일)</h4>
        <div className="admin-v2-table-wrap">
          <table className="admin-table admin-v2-table">
            <thead>
              <tr>
                <th>일자</th>
                <th>프롬프트</th>
                <th>성공률</th>
                <th>긍정 피드백</th>
                <th>p95 지연</th>
              </tr>
            </thead>
            <tbody>
              {volume.slice(-14).map((v, i) => {
                const q = quality[i + Math.max(0, quality.length - 14)] || {};
                return (
                  <tr key={String(v.date)}>
                    <td>{String(v.date)}</td>
                    <td>{Number(v.prompts || 0)}</td>
                    <td>{String(v.successRatePct ?? 0)}%</td>
                    <td>{String(q.positiveRatePct ?? 0)}%</td>
                    <td>{Number(q.p95LatencyMs || 0)}ms</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="admin-v2-section">
        <h4>요일·시간대 히트맵 (KST, 최근 30일)</h4>
        <div className="admin-v2-table-wrap admin-v2-heatmap-wrap">
          <table className="admin-table admin-v2-table admin-v2-heatmap-table">
            <thead>
              <tr>
                <th>요일＼시</th>
                {Array.from({ length: 24 }, (_, h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {DOW_LABELS.map((label, dow) => (
                <tr key={label}>
                  <th>{label}</th>
                  {Array.from({ length: 24 }, (_, hour) => heatmapCell(dow, hour))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
