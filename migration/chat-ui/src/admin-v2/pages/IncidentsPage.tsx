import { useCallback, useEffect, useState } from "react";
import {
  acknowledgeIncident,
  dismissIncident,
  fetchIncidents,
  formatKst,
  resolveIncident,
} from "../adminApi";
import { StatusBadge } from "../components/StatusBadge";

type Props = { refreshKey: number };

export function IncidentsPage({ refreshKey }: Props) {
  const [items, setItems] = useState<Array<Record<string, unknown>>>([]);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await fetchIncidents();
      setItems(res.items);
    } catch (e) {
      setError(e instanceof Error ? e.message : "로드 실패");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  const onAck = async (id: string) => {
    await acknowledgeIncident(id);
    await load();
  };

  const onResolve = async (id: string) => {
    const note = window.prompt("해결 사유를 입력하세요");
    if (!note) return;
    await resolveIncident(id, note);
    await load();
  };

  const onDismiss = async (id: string) => {
    if (
      !window.confirm(
        "이 항목을 목록에서 제거할까요?\n(DB에는 보관되며, 동일 알림이 다시 발생하면 새로 표시됩니다.)"
      )
    ) {
      return;
    }
    await dismissIncident(id);
    await load();
  };

  return (
    <div className="admin-v2-page">
      {error && <p className="error-text">{error}</p>}
      <div className="admin-v2-table-wrap">
        <table className="admin-table admin-v2-table">
        <thead>
          <tr>
            <th>심각도</th>
            <th>상태</th>
            <th>제목</th>
            <th>대상</th>
            <th>최근 발생</th>
            <th>조치</th>
          </tr>
        </thead>
        <tbody>
          {items.map((row) => (
            <tr key={String(row.incidentId)}>
              <td>
                <StatusBadge status={String(row.severity)} />
              </td>
              <td>
                <StatusBadge status={String(row.status)} />
              </td>
              <td>{String(row.title)}</td>
              <td>
                {String(row.targetType)}
                {row.targetId ? ` / ${String(row.targetId)}` : ""}
              </td>
              <td>{formatKst(String(row.lastOccurredAt))}</td>
              <td className="admin-v2-actions">
                {row.status !== "resolved" && (
                  <>
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => void onAck(String(row.incidentId))}
                    >
                      확인
                    </button>
                    <button
                      type="button"
                      onClick={() => void onResolve(String(row.incidentId))}
                    >
                      해결
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className="btn-danger"
                  onClick={() => void onDismiss(String(row.incidentId))}
                >
                  삭제
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
      {items.length === 0 && <p className="admin-v2-empty">등록된 장애가 없습니다.</p>}
    </div>
  );
}
