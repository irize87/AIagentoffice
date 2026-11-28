import { useCallback, useEffect, useState } from "react";
import {
  fetchUsageQuota,
  saveUsageQuota,
  type ModelPrice,
  type UsageQuota,
} from "../adminApi";

type Props = { refreshKey: number };

const PERIODS: Array<{ value: UsageQuota["period"]; label: string }> = [
  { value: "day", label: "매일 (00:00 KST)" },
  { value: "week", label: "매주 월요일 00:00 KST" },
  { value: "month", label: "매월 1일 00:00 KST" },
  { value: "year", label: "매년 1월 1일 00:00 KST" },
];

export function UsageQuotaPage({ refreshKey }: Props) {
  const [quota, setQuota] = useState<UsageQuota | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setQuota(await fetchUsageQuota());
    } catch (e) {
      setError(e instanceof Error ? e.message : "한도 로드 실패");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  const setNumber = (key: keyof UsageQuota, value: string) => {
    const parsed = Number.parseInt(value, 10);
    setQuota((prev) =>
      prev ? { ...prev, [key]: Number.isFinite(parsed) && parsed > 0 ? parsed : 0 } : prev
    );
  };

  const setPrice = (modelId: string, field: keyof ModelPrice, value: string) => {
    const parsed = Number.parseFloat(value);
    const next = Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    setQuota((prev) => {
      if (!prev) return prev;
      const row = prev.prices[modelId] ?? {
        input: 0,
        output: 0,
        cache_write: 0,
        cache_read: 0,
      };
      return {
        ...prev,
        prices: { ...prev.prices, [modelId]: { ...row, [field]: next } },
      };
    });
  };

  const handleSave = async () => {
    if (!quota) return;
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      setQuota(await saveUsageQuota(quota));
      setSuccess("사용량 한도를 저장했습니다. 이미 한도를 넘긴 사용자는 다음 전송부터 막힙니다.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "저장 실패");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="admin-v2-page">
      <div className="admin-v2-panel admin-v2-settings-panel">
        <h4>사용자별 사용량 한도</h4>
        <p className="admin-v2-settings-desc">
          모든 사용자에게 같은 한도가 적용됩니다. 0은 제한 없음입니다.
          세션을 삭제해도 이번 주기의 사용량은 줄지 않습니다. 진행 중인 응답은 끝까지 실행되고,
          그 다음 메시지부터 막힙니다.
        </p>
        {error && <p className="error-text">{error}</p>}
        {success && <p className="admin-v2-success-text">{success}</p>}
        {loading || !quota ? (
          <p className="admin-v2-muted">불러오는 중…</p>
        ) : (
          <>
            <div className="admin-v2-settings-grid">
              <label className="admin-v2-settings-row">
                <span>집계 주기</span>
                <select
                  className="admin-v2-settings-select"
                  value={quota.period}
                  disabled={saving}
                  onChange={(e) => setQuota({ ...quota, period: e.target.value })}
                >
                  {PERIODS.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="admin-v2-settings-row">
                <span>전체 토큰</span>
                <input
                  className="admin-v2-settings-select"
                  type="number"
                  min={0}
                  value={quota.token_limit_total}
                  disabled={saving}
                  onChange={(e) => setNumber("token_limit_total", e.target.value)}
                />
              </label>
              <label className="admin-v2-settings-row">
                <span>Claude 토큰</span>
                <input
                  className="admin-v2-settings-select"
                  type="number"
                  min={0}
                  value={quota.token_limit_claude}
                  disabled={saving}
                  onChange={(e) => setNumber("token_limit_claude", e.target.value)}
                />
              </label>
              <label className="admin-v2-settings-row">
                <span>Codex 토큰</span>
                <input
                  className="admin-v2-settings-select"
                  type="number"
                  min={0}
                  value={quota.token_limit_codex}
                  disabled={saving}
                  onChange={(e) => setNumber("token_limit_codex", e.target.value)}
                />
              </label>
              <label className="admin-v2-settings-row">
                <span>Agy 토큰</span>
                <input
                  className="admin-v2-settings-select"
                  type="number"
                  min={0}
                  value={quota.token_limit_agy}
                  disabled={saving}
                  onChange={(e) => setNumber("token_limit_agy", e.target.value)}
                />
              </label>
              <label className="admin-v2-settings-row">
                <span>금액 한도 (원)</span>
                <input
                  className="admin-v2-settings-select"
                  type="number"
                  min={0}
                  value={quota.cost_limit_krw}
                  disabled={saving}
                  onChange={(e) => setNumber("cost_limit_krw", e.target.value)}
                />
              </label>
            </div>
            <p className="admin-v2-settings-desc">
              단가는 100만 토큰당 미국 달러입니다. 입력·출력·캐시 작성과 읽기를 따로 둡니다.
              금액 한도가 켜져 있는데 단가가 없으면 그 모델로는 보낼 수 없습니다.
            </p>
            <div className="admin-v2-quota-table">
              {Object.keys(quota.prices)
                .sort()
                .map((modelId) => {
                  const row = quota.prices[modelId];
                  return (
                    <div key={modelId} className="admin-v2-quota-row">
                      <strong>{modelId}</strong>
                      {(["input", "output", "cache_write", "cache_read"] as const).map((field) => (
                        <label key={field}>
                          <span>{field}</span>
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={row[field]}
                            disabled={saving}
                            onChange={(e) => setPrice(modelId, field, e.target.value)}
                          />
                        </label>
                      ))}
                    </div>
                  );
                })}
            </div>
            <div className="admin-v2-settings-actions">
              <button
                type="button"
                className="btn-primary"
                disabled={saving}
                onClick={() => void handleSave()}
              >
                {saving ? "저장 중…" : "한도 저장"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
