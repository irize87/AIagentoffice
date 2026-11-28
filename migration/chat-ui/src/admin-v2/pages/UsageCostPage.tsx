import { useCallback, useEffect, useMemo, useState } from "react";
import {
  fetchUsageCost,
  formatKst,
  refreshUsageCost,
} from "../adminApi";
import { MetricCard } from "../components/MetricCard";
import { StatusBadge } from "../components/StatusBadge";

type Props = { refreshKey: number };

type ProviderRow = {
  id: string;
  label: string;
  character_name: string;
  month_usd: number;
  prev_month_usd: number;
  month_tokens: number;
  top_models: string[];
};

type DailyRow = {
  date: string;
  total_usd: number;
  total_tokens: number;
  agents: string[];
};

type UsageCostData = {
  status?: string;
  fetched_at?: string | null;
  stored_at?: string | null;
  message?: string;
  errors?: string[];
  usd_krw_rate?: number;
  summary?: {
    today_usd?: number;
    month_usd?: number;
    prev_month_usd?: number;
  };
  providers?: ProviderRow[];
  daily?: DailyRow[];
  monthly_trend?: Array<{ month: string; total_usd: number }>;
  current_month?: string;
};

const PROVIDER_CLASS: Record<string, string> = {
  codex: "admin-v2-cost--codex",
  agy: "admin-v2-cost--agy",
  opencode: "admin-v2-cost--opencode",
  claude: "admin-v2-cost--claude",
};

function fmtUsd(v: number | undefined): string {
  const n = Number(v ?? 0);
  return `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function fmtKrw(usd: number | undefined, rate: number): string {
  const n = Math.round(Number(usd ?? 0) * rate);
  return `₩${n.toLocaleString("ko-KR")}`;
}

function pctChange(cur: number, prev: number): string | null {
  if (prev <= 0) return null;
  const p = ((cur - prev) / prev) * 100;
  const sign = p >= 0 ? "+" : "";
  return `${sign}${p.toFixed(1)}%`;
}

export function UsageCostPage({ refreshKey }: Props) {
  const [data, setData] = useState<UsageCostData | null>(null);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [expandedDaily, setExpandedDaily] = useState(false);

  const load = useCallback(async () => {
    setError("");
    try {
      const res = (await fetchUsageCost()) as UsageCostData;
      setData(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "로드 실패");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  const onRefreshNow = async () => {
    setRefreshing(true);
    setError("");
    try {
      const res = (await refreshUsageCost()) as UsageCostData;
      setData(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "갱신 실패");
    } finally {
      setRefreshing(false);
    }
  };

  const rate = data?.usd_krw_rate ?? 1380;
  const summary = data?.summary ?? {};
  const providers = data?.providers ?? [];
  const daily = data?.daily ?? [];
  const dailyVisible = useMemo(
    () => (expandedDaily ? daily : daily.slice(0, 7)),
    [daily, expandedDaily],
  );
  const chartDaily = useMemo(
    () => [...dailyVisible].reverse(),
    [dailyVisible],
  );
  const maxDaily = useMemo(
    () => Math.max(...dailyVisible.map((d) => d.total_usd), 0.01),
    [dailyVisible],
  );

  const monthChange = pctChange(
    Number(summary.month_usd ?? 0),
    Number(summary.prev_month_usd ?? 0),
  );

  return (
    <div className="admin-v2-page">
      <div className="admin-v2-page-toolbar">
        <p className="admin-v2-page-desc">
          로컬 Agent CLI(ccusage) 기준 추정 이용금액입니다. Gateway가{" "}
          <strong>매일 00:10</strong> 미수집 일자(오늘 포함)를 자동 갱신합니다.
        </p>
        <button
          type="button"
          className="btn-secondary admin-v2-btn-sm"
          disabled={refreshing}
          onClick={() => void onRefreshNow()}
        >
          {refreshing ? "수집 중…" : "지금 수집"}
        </button>
      </div>

      {error && <p className="error-text">{error}</p>}

      {data && (
        <>
          <div className="admin-v2-cost-meta">
            <StatusBadge
              status={
                data.status === "ok"
                  ? "healthy"
                  : data.status === "degraded"
                    ? "warning"
                    : data.status === "pending"
                      ? "unknown"
                      : "critical"
              }
            />
            <span className="admin-v2-muted">
              마지막 갱신: {formatKst(data.fetched_at || data.stored_at)}
            </span>
            {data.errors && data.errors.length > 0 && (
              <span className="admin-v2-cost-warn">
                일부 수집 실패 ({data.errors.length}건)
              </span>
            )}
          </div>

          {data.message && data.status === "pending" && (
            <p className="admin-v2-muted">{data.message}</p>
          )}

          <div className="admin-v2-kpi-grid">
            <MetricCard
              title="오늘"
              value={fmtUsd(summary.today_usd)}
              hint={fmtKrw(summary.today_usd, rate)}
            />
            <MetricCard
              title={`이번 달 (${data.current_month ?? ""})`}
              value={fmtUsd(summary.month_usd)}
              hint={
                monthChange
                  ? `${fmtKrw(summary.month_usd, rate)} · 전월 대비 ${monthChange}`
                  : fmtKrw(summary.month_usd, rate)
              }
            />
            <MetricCard
              title="전월"
              value={fmtUsd(summary.prev_month_usd)}
              hint={fmtKrw(summary.prev_month_usd, rate)}
            />
            <MetricCard
              title="환율 (참고)"
              value={`₩${rate.toLocaleString()}`}
              hint="USD 1달러 기준"
            />
          </div>

          <section className="admin-v2-section">
            <h4>Provider · 캐릭터별 (이번 달)</h4>
            <div className="admin-v2-cost-provider-grid">
              {providers.map((p) => (
                <div
                  key={p.id}
                  className={`admin-v2-cost-provider-card ${PROVIDER_CLASS[p.id] ?? ""}`}
                >
                  <div className="admin-v2-cost-provider-head">
                    <strong>{p.character_name}</strong>
                    <span>{p.label}</span>
                  </div>
                  <div className="admin-v2-cost-provider-amount">
                    {fmtUsd(p.month_usd)}
                  </div>
                  <div className="admin-v2-cost-provider-sub">
                    {fmtKrw(p.month_usd, rate)} · 전월 {fmtUsd(p.prev_month_usd)}
                  </div>
                  {p.top_models.length > 0 && (
                    <div className="admin-v2-cost-provider-models">
                      {p.top_models.join(", ")}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          {daily.length > 0 && (
            <section className="admin-v2-section">
              <div className="admin-v2-section-head">
                <h4>
                  일별 추이 (
                  {expandedDaily
                    ? `전체 ${daily.length}일`
                    : `최근 ${Math.min(7, daily.length)}일`}
                  )
                </h4>
                {daily.length > 7 && (
                  <button
                    type="button"
                    className="btn-secondary admin-v2-btn-sm"
                    onClick={() => setExpandedDaily((v) => !v)}
                  >
                    {expandedDaily ? "접기" : "전체 펼치기"}
                  </button>
                )}
              </div>
              <div className="admin-v2-cost-daily-chart">
                {chartDaily.map((d) => (
                  <div key={d.date} className="admin-v2-cost-daily-bar-wrap">
                    <div
                      className="admin-v2-cost-daily-bar"
                      style={{
                        height: `${Math.max(4, (d.total_usd / maxDaily) * 100)}%`,
                      }}
                      title={`${d.date}: ${fmtUsd(d.total_usd)}`}
                    />
                    <span className="admin-v2-cost-daily-label">
                      {d.date.slice(8)}
                    </span>
                  </div>
                ))}
              </div>
              <div className="admin-v2-table-wrap">
                <table className="admin-table admin-v2-table">
                  <thead>
                    <tr>
                      <th>날짜</th>
                      <th>금액 (USD)</th>
                      <th>원화 (참고)</th>
                      <th>토큰</th>
                      <th>Agent CLI</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dailyVisible.map((d) => (
                      <tr key={d.date}>
                        <td>{d.date}</td>
                        <td>{fmtUsd(d.total_usd)}</td>
                        <td>{fmtKrw(d.total_usd, rate)}</td>
                        <td>{d.total_tokens.toLocaleString()}</td>
                        <td>{d.agents?.join(", ") || "-"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
