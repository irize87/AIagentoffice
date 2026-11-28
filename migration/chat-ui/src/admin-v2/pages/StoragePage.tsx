import { useCallback, useEffect, useMemo, useState } from "react";
import {
  fetchStorage,
  formatKst,
  previewStorageCleanup,
  refreshStorage,
  runStorageCleanup,
} from "../adminApi";
import { MetricCard } from "../components/MetricCard";
import { StatusBadge } from "../components/StatusBadge";

type Props = { refreshKey: number };

type CategoryRow = {
  id: string;
  label: string;
  kind: string;
  bytes: number;
  files?: number | null;
  path_hint?: string;
};

type CleanupCategory = { id: string; label: string };

type StorageData = {
  status?: string;
  fetched_at?: string | null;
  stored_at?: string | null;
  message?: string;
  disk?: {
    path?: string;
    total_bytes?: number;
    free_bytes?: number;
    used_bytes?: number;
    free_ratio?: number;
  };
  database?: { total_bytes?: number };
  categories?: CategoryRow[];
  cleanup_categories?: CleanupCategory[];
};

const DEFAULT_CLEANUP = [
  "events",
  "upload_files",
  "orphan_uploads",
  "sessions",
  "log_files",
];

function fmtBytes(n: number | undefined | null): string {
  const v = Number(n ?? 0);
  if (v >= 1024 ** 3) return `${(v / 1024 ** 3).toFixed(2)} GB`;
  if (v >= 1024 ** 2) return `${(v / 1024 ** 2).toFixed(1)} MB`;
  if (v >= 1024) return `${(v / 1024).toFixed(0)} KB`;
  return `${v} B`;
}

function pct(part: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(100, (part / total) * 100);
}

export function StoragePage({ refreshKey }: Props) {
  const [data, setData] = useState<StorageData | null>(null);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [cleanupDays, setCleanupDays] = useState<7 | 30>(30);
  const [selectedCats, setSelectedCats] = useState<string[]>(DEFAULT_CLEANUP);
  const [preview, setPreview] = useState<Record<string, unknown> | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [cleaning, setCleaning] = useState(false);
  const [cleanupResult, setCleanupResult] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const res = (await fetchStorage()) as StorageData;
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
      const res = (await refreshStorage()) as StorageData;
      setData(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "갱신 실패");
    } finally {
      setRefreshing(false);
    }
  };

  const disk = data?.disk ?? {};
  const categories = data?.categories ?? [];
  const cleanupOptions = data?.cleanup_categories ?? [];

  const diskCategories = useMemo(
    () => categories.filter((c) => c.kind === "disk"),
    [categories],
  );
  const dbCategories = useMemo(
    () => categories.filter((c) => c.kind === "database"),
    [categories],
  );

  const toggleCat = (id: string) => {
    setSelectedCats((prev) =>
      prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id],
    );
    setPreview(null);
  };

  const onPreview = async () => {
    if (selectedCats.length === 0) return;
    setPreviewing(true);
    setError("");
    setCleanupResult("");
    try {
      const res = await previewStorageCleanup(cleanupDays, selectedCats);
      setPreview(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "미리보기 실패");
    } finally {
      setPreviewing(false);
    }
  };

  const onCleanup = async () => {
    if (selectedCats.length === 0) return;
    const ok = window.confirm(
      `${cleanupDays}일 이전 자료를 삭제합니다. 복구할 수 없습니다. 계속하시겠습니까?`,
    );
    if (!ok) return;
    setCleaning(true);
    setError("");
    try {
      await runStorageCleanup(cleanupDays, selectedCats);
      setCleanupResult(`${cleanupDays}일 이전 자료 정리가 완료되었습니다.`);
      setPreview(null);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "정리 실패");
    } finally {
      setCleaning(false);
    }
  };

  const freeRatio = Number(disk.free_ratio ?? 1);
  const diskStatus =
    freeRatio < 0.05 ? "critical" : freeRatio < 0.15 ? "warning" : "healthy";

  return (
    <div className="admin-v2-page">
      <div className="admin-v2-page-toolbar">
        <p className="admin-v2-page-desc">
          프로젝트 디스크·DB 저장공간을 30분마다 수집합니다. 분류별 사용량 확인 및
          오래된 자료 정리가 가능합니다.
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
      {cleanupResult && <p className="admin-v2-success-text">{cleanupResult}</p>}

      {data?.message && data.status === "pending" && (
        <p className="admin-v2-muted">{data.message}</p>
      )}

      <div className="admin-v2-kpi-grid">
        <MetricCard
          title="디스크 전체"
          value={fmtBytes(disk.total_bytes)}
          hint={disk.path ? String(disk.path).slice(0, 40) : undefined}
        />
        <MetricCard
          title="남은 공간"
          value={
            <>
              {fmtBytes(disk.free_bytes)}{" "}
              <StatusBadge status={diskStatus} />
            </>
          }
          hint={
            disk.total_bytes
              ? `${((freeRatio || 0) * 100).toFixed(1)}% 여유`
              : undefined
          }
        />
        <MetricCard
          title="디스크 사용"
          value={fmtBytes(disk.used_bytes)}
        />
        <MetricCard
          title="마지막 수집"
          value={
            data?.fetched_at
              ? formatKst(String(data.fetched_at)).split(" ")[1] ?? "-"
              : "-"
          }
          hint={
            data?.stored_at
              ? formatKst(String(data.stored_at))
              : data?.fetched_at
                ? formatKst(String(data.fetched_at))
                : undefined
          }
        />
      </div>

      <section className="admin-v2-section">
        <h4>분류별 사용량</h4>
        <div className="admin-v2-storage-bars">
          {categories.map((cat) => {
            const base =
              cat.kind === "disk"
                ? Number(disk.used_bytes || 1)
                : Number(data?.database?.total_bytes ?? cat.bytes) || cat.bytes || 1;
            const width = pct(cat.bytes, base);
            return (
              <div key={cat.id} className="admin-v2-storage-bar-row">
                <div className="admin-v2-storage-bar-head">
                  <span className="admin-v2-storage-bar-label">
                    {cat.label}
                    {cat.kind === "disk" && cat.files != null && (
                      <span className="admin-v2-muted"> · {cat.files}개 파일</span>
                    )}
                  </span>
                  <span className="admin-v2-storage-bar-value">{fmtBytes(cat.bytes)}</span>
                </div>
                <div className="admin-v2-storage-bar-track">
                  <div
                    className={`admin-v2-storage-bar-fill admin-v2-storage-bar-fill--${cat.kind}`}
                    style={{ width: `${Math.max(width, cat.bytes > 0 ? 2 : 0)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <div className="admin-v2-storage-split">
        <section className="admin-v2-section admin-v2-panel">
          <h4>디스크 상세</h4>
          <div className="admin-v2-table-wrap">
            <table className="admin-table admin-v2-table">
              <thead>
                <tr>
                  <th>분류</th>
                  <th>용량</th>
                  <th>파일</th>
                  <th>경로</th>
                </tr>
              </thead>
              <tbody>
                {diskCategories.map((c) => (
                  <tr key={c.id}>
                    <td>{c.label}</td>
                    <td>{fmtBytes(c.bytes)}</td>
                    <td>{c.files ?? "-"}</td>
                    <td>
                      <code className="admin-v2-code">{c.path_hint ?? "-"}</code>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="admin-v2-section admin-v2-panel">
          <h4>DB 상세</h4>
          <div className="admin-v2-table-wrap">
            <table className="admin-table admin-v2-table">
              <thead>
                <tr>
                  <th>분류</th>
                  <th>용량</th>
                </tr>
              </thead>
              <tbody>
                {dbCategories.map((c) => (
                  <tr key={c.id}>
                    <td>{c.label}</td>
                    <td>{fmtBytes(c.bytes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <section className="admin-v2-section admin-v2-panel admin-v2-storage-cleanup">
        <h4>디스크 정리</h4>
        <p className="admin-v2-settings-desc">
          선택한 분류의 <strong>{cleanupDays}일 이전</strong> 자료를 삭제합니다.
          채팅 메시지·프롬프트를 지우면 해당 이용자의 이전 대화가 사라집니다. 관리자 화면에서는 대화 내용을 볼 수 없습니다.
        </p>

        <div className="admin-v2-storage-cleanup-days">
          <button
            type="button"
            className={`range-btn${cleanupDays === 7 ? " is-active" : ""}`}
            onClick={() => {
              setCleanupDays(7);
              setPreview(null);
            }}
          >
            7일 이전
          </button>
          <button
            type="button"
            className={`range-btn${cleanupDays === 30 ? " is-active" : ""}`}
            onClick={() => {
              setCleanupDays(30);
              setPreview(null);
            }}
          >
            30일 이전
          </button>
        </div>

        <div className="admin-v2-storage-cleanup-cats">
          {cleanupOptions.map((opt) => (
            <label key={opt.id} className="admin-v2-storage-cleanup-cat">
              <input
                type="checkbox"
                checked={selectedCats.includes(opt.id)}
                onChange={() => toggleCat(opt.id)}
              />
              <span>{opt.label}</span>
            </label>
          ))}
        </div>

        <div className="admin-v2-settings-actions">
          <button
            type="button"
            className="btn-secondary"
            disabled={previewing || selectedCats.length === 0}
            onClick={() => void onPreview()}
          >
            {previewing ? "확인 중…" : "삭제 예상 보기"}
          </button>
          <button
            type="button"
            className="btn-primary"
            disabled={cleaning || selectedCats.length === 0}
            onClick={() => void onCleanup()}
          >
            {cleaning ? "정리 중…" : "정리 실행"}
          </button>
        </div>

        {preview && (
          <div className="admin-v2-storage-preview">
            <p className="admin-v2-muted">
              기준: {cleanupDays}일 이전 ({String((preview as { cutoff?: string }).cutoff ?? "")})
            </p>
            <div className="admin-v2-table-wrap">
              <table className="admin-table admin-v2-table">
                <thead>
                  <tr>
                    <th>분류</th>
                    <th>건수</th>
                    <th>용량</th>
                  </tr>
                </thead>
                <tbody>
                  {(
                    (preview as { items?: Array<Record<string, unknown>> }).items ?? []
                  ).map((item) => (
                    <tr key={String(item.category)}>
                      <td>{String(item.label)}</td>
                      <td>{String(item.rows ?? 0)}</td>
                      <td>
                        {item.bytes != null ? fmtBytes(Number(item.bytes)) : "-"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="admin-v2-storage-preview-total">
              합계:{" "}
              {String((preview as { total_rows?: number }).total_rows ?? 0)}건
              {(preview as { total_bytes?: number }).total_bytes
                ? ` · ${fmtBytes(Number((preview as { total_bytes?: number }).total_bytes))}`
                : ""}
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
