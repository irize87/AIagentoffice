import { useCallback, useEffect, useState } from "react";
import {
  calculateModelPerformance,
  fetchModelPerformance,
  type ModelPerformanceResponse,
  type ModelPerformanceRow,
} from "../adminApi";

type Props = { refreshKey: number };

const ABILITY_COLUMNS: { key: keyof ModelPerformanceRow["scores"]; label: string }[] = [
  { key: "speed", label: "속도" },
  { key: "research", label: "조사" },
  { key: "reasoning", label: "추론" },
  { key: "coding", label: "코딩" },
  { key: "cost", label: "비용" },
  { key: "security", label: "보안" },
];

const PROVIDER_LABEL: Record<string, string> = {
  agy: "Agy",
  codex: "Codex",
  claude: "Claude",
  opencode: "OpenCode",
};

function statusText(data: ModelPerformanceResponse | null): string {
  if (!data) return "";
  if (data.status === "running") {
    return data.judge_detail || "모델 성능 계산 중…";
  }
  if (data.status === "error") {
    return data.error || "모델 성능 계산에 실패했습니다.";
  }
  if (data.status === "done" && data.updated_at) {
    const when = new Date(data.updated_at).toLocaleString("ko-KR", {
      timeZone: "Asia/Seoul",
    });
    const judge = data.judge_detail || data.judge_provider || "";
    return judge ? `${when} · ${judge}` : when;
  }
  return "아직 계산되지 않았습니다. 항목마다 100점이 만점이고, 계산 전에는 0입니다.";
}

export function ModelPerformancePage({ refreshKey }: Props) {
  const [data, setData] = useState<ModelPerformanceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await fetchModelPerformance();
      setData(res);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "모델 성능 조회 실패");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    void load();
  }, [load, refreshKey]);

  const running = data?.status === "running";

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => void load(), 3000);
    return () => window.clearInterval(timer);
  }, [running, load]);

  const handleCalculate = async () => {
    setStarting(true);
    setError("");
    try {
      const res = await calculateModelPerformance();
      setData(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "모델 성능 계산 시작 실패");
    } finally {
      setStarting(false);
    }
  };

  const models = data?.models ?? [];

  return (
    <div className="admin-v2-page">
      {error && <p className="error-text">{error}</p>}

      <div className="admin-v2-panel">
        <div className="model-perf-head">
          <div>
            <h4>모델 능력치</h4>
            <p className="admin-v2-settings-desc">
              <code>/model</code>로 고를 수 있는 모델과 OpenCode Qwen의 능력치와 호버 태그입니다.
              항목마다 100점이 만점입니다. 태그는 점수와 도구 사용 여부로 다시 계산됩니다.
            </p>
          </div>
          <button
            type="button"
            className="btn-primary"
            disabled={loading || starting || running}
            onClick={() => void handleCalculate()}
          >
            {running || starting ? "계산 중…" : "모델 성능 계산"}
          </button>
        </div>
        <p className={`model-perf-status${data?.status === "error" ? " is-error" : ""}`}>
          {loading ? "불러오는 중…" : statusText(data)}
        </p>
        <p className="admin-v2-muted model-perf-order">
          채점 순서: Agy → Codex → Claude → OpenCode (Qwen만). 앞 단계가 실패하면
          다음 모델로 넘깁니다.
        </p>

        {loading ? (
          <p className="admin-v2-muted">불러오는 중…</p>
        ) : (
          <div className="admin-v2-table-wrap">
            <table className="admin-table admin-v2-table model-perf-table">
              <thead>
                <tr>
                  <th>제공자</th>
                  <th>모델</th>
                  {ABILITY_COLUMNS.map((col) => (
                    <th key={col.key} className="model-perf-num">
                      {col.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {models.map((row) => (
                  <tr key={row.id}>
                    <td>{PROVIDER_LABEL[row.provider] ?? row.provider}</td>
                    <td>
                      <strong>{row.label}</strong>
                      <span className="model-perf-id">{row.id}</span>
                      {row.tags && row.tags.length > 0 && (
                        <span className="model-perf-tags">
                          {row.tags.map((tag) => (
                            <span key={tag} className="model-perf-tag">
                              #{tag}
                            </span>
                          ))}
                        </span>
                      )}
                    </td>
                    {ABILITY_COLUMNS.map((col) => (
                      <td key={col.key} className="model-perf-num">
                        {row.scores[col.key] ?? 0}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
