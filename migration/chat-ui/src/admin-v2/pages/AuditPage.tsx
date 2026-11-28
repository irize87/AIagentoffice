import { useCallback, useEffect, useState } from "react";
import { fetchAuditLogs, formatKst } from "../adminApi";

type Props = { refreshKey: number };

export function AuditPage({ refreshKey }: Props) {
  const [items, setItems] = useState<Array<Record<string, unknown>>>([]);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await fetchAuditLogs();
      setItems(res.items);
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
      <div className="admin-v2-table-wrap">
        <table className="admin-table admin-v2-table">
        <thead>
          <tr>
            <th>시각</th>
            <th>관리자</th>
            <th>행위</th>
            <th>IP</th>
            <th>상세</th>
          </tr>
        </thead>
        <tbody>
          {items.map((row) => (
            <tr key={String(row.id)}>
              <td>{formatKst(String(row.createdAt))}</td>
              <td>{String(row.actorId || "-")}</td>
              <td>{String(row.action)}</td>
              <td>{String(row.ip || "-")}</td>
              <td>
                <code className="admin-v2-code">
                  {JSON.stringify(row.detail || {}).slice(0, 120)}
                </code>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </div>
  );
}
