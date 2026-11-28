import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  createAdminDepartment,
  deleteAdminDepartment,
  fetchAdminDepartments,
  importAdminDepartments,
  updateAdminDepartment,
  type AdminDepartment,
  type DeptImportResult,
} from "../adminApi";
import { AdminModal } from "../components/AdminModal";
import { CsvImportModal, ImportIssueList } from "../components/CsvImportModal";
import { StatusBadge } from "../components/StatusBadge";

type Props = { refreshKey: number };

/** dept_id 의 하위 부서 (상위 부서 선택지에서 제외) */
function descendantIds(items: AdminDepartment[], deptId: string): Set<string> {
  const children = new Map<string, string[]>();
  for (const d of items) {
    if (!d.parent_id) continue;
    children.set(d.parent_id, [...(children.get(d.parent_id) ?? []), d.dept_id]);
  }
  const out = new Set<string>();
  const stack = [...(children.get(deptId) ?? [])];
  while (stack.length > 0) {
    const cur = stack.pop() as string;
    if (out.has(cur)) continue;
    out.add(cur);
    stack.push(...(children.get(cur) ?? []));
  }
  return out;
}

export function DepartmentsPage({ refreshKey }: Props) {
  const [items, setItems] = useState<AdminDepartment[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editing, setEditing] = useState<AdminDepartment | "new" | null>(null);
  const [deleting, setDeleting] = useState<AdminDepartment | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setError("");
      setItems(await fetchAdminDepartments(true));
    } catch (e) {
      setError(e instanceof Error ? e.message : "부서 목록 조회 실패");
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  const toggleActive = async (d: AdminDepartment) => {
    setBusy(true);
    setError("");
    try {
      await updateAdminDepartment(d.dept_id, { is_active: !d.is_active });
      setNotice(`${d.dept_name} — ${d.is_active ? "사용 중지" : "다시 사용"}로 바꿨습니다.`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "변경 실패");
    } finally {
      setBusy(false);
    }
  };

  const runDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    setError("");
    try {
      await deleteAdminDepartment(deleting.dept_id);
      setNotice(`${deleting.dept_name} 부서를 삭제했습니다.`);
      setDeleting(null);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "삭제 실패");
      setDeleting(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="admin-v2-page">
      <div className="admin-v2-page-toolbar">
        <p className="admin-v2-page-desc">
          조직도를 상위 부서 → 부서 순서로 등록합니다. 회원가입 화면의 부서 목록과 이용성과의
          부서별 집계(직속 상위 부서 기준)에 쓰입니다. 구성원이 있는 부서는 삭제 대신 사용 중지로
          바꾸세요.
        </p>
        <div className="admin-v2-actions">
          <button
            type="button"
            className="btn-primary admin-v2-btn-sm"
            onClick={() => setEditing("new")}
          >
            부서 추가
          </button>
          <button
            type="button"
            className="btn-secondary admin-v2-btn-sm"
            onClick={() => setImportOpen(true)}
          >
            CSV 일괄 등록
          </button>
        </div>
      </div>

      {notice && <p className="admin-v2-success-text">{notice}</p>}
      {error && <p className="error-text">{error}</p>}

      <div className="admin-v2-table-wrap">
        <table className="admin-table admin-v2-table">
          <thead>
            <tr>
              <th>부서명</th>
              <th>부서코드</th>
              <th>상위 부서</th>
              <th>정렬</th>
              <th>구성원</th>
              <th>상태</th>
              <th>관리</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr>
                <td colSpan={7} className="admin-v2-empty">
                  {loaded
                    ? "등록된 부서가 없습니다. 부서를 추가하거나 CSV로 일괄 등록하세요."
                    : "불러오는 중…"}
                </td>
              </tr>
            ) : (
              items.map((d) => (
                <tr key={d.dept_id} className={d.is_active ? "" : "admin-v2-row-muted"}>
                  <td>
                    <span
                      className="admin-v2-tree-label"
                      style={{ paddingLeft: `${d.depth * 18}px` }}
                    >
                      {d.depth > 0 ? "└ " : ""}
                      {d.dept_name}
                    </span>
                  </td>
                  <td>
                    <code className="admin-v2-code">{d.dept_id}</code>
                  </td>
                  <td>{d.parent_name || "-"}</td>
                  <td>{d.sort_order}</td>
                  <td>{d.member_count}</td>
                  <td>
                    {d.is_active ? (
                      <StatusBadge status="healthy" label="사용" />
                    ) : (
                      <StatusBadge status="cancelled" label="사용 중지" />
                    )}
                  </td>
                  <td>
                    <div className="admin-v2-actions">
                      <button
                        type="button"
                        className="btn-secondary admin-v2-btn-sm"
                        disabled={busy}
                        onClick={() => setEditing(d)}
                      >
                        수정
                      </button>
                      <button
                        type="button"
                        className="btn-secondary admin-v2-btn-sm"
                        disabled={busy}
                        onClick={() => void toggleActive(d)}
                      >
                        {d.is_active ? "사용 중지" : "다시 사용"}
                      </button>
                      <button
                        type="button"
                        className="btn-danger admin-v2-btn-sm"
                        disabled={busy}
                        onClick={() => setDeleting(d)}
                      >
                        삭제
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {editing && (
        <DeptFormModal
          dept={editing === "new" ? null : editing}
          items={items}
          onClose={() => setEditing(null)}
          onSaved={(message) => {
            setEditing(null);
            setNotice(message);
            void load();
          }}
        />
      )}

      {deleting && (
        <AdminModal title="부서 삭제" onClose={() => setDeleting(null)}>
          <p className="modal-message">
            {deleting.dept_name} ({deleting.dept_id}) 부서를 삭제합니다. 하위 부서나 소속 회원이
            있으면 삭제되지 않습니다.
          </p>
          <div className="modal-actions">
            <button type="button" className="btn-secondary" onClick={() => setDeleting(null)}>
              취소
            </button>
            <button
              type="button"
              className="btn-danger-solid"
              disabled={busy}
              onClick={() => void runDelete()}
            >
              {busy ? "삭제 중…" : "삭제"}
            </button>
          </div>
        </AdminModal>
      )}

      {importOpen && (
        <CsvImportModal<DeptImportResult>
          title="부서 CSV 일괄 등록"
          description={
            <>
              머리글: <code>dept_id, dept_name, parent_id, sort_order</code>. 같은 부서코드는
              갱신하고 새 코드는 추가합니다. CSV에 없는 기존 부서는 그대로 둡니다. 오류가 있으면
              전체를 취소합니다.
            </>
          }
          templatePath="/api/admin/departments/import-template"
          templateFilename="departments_template.csv"
          onUpload={(file, dryRun) => importAdminDepartments(file, dryRun)}
          canApply={(r) => r.errors.length === 0 && r.to_create + r.to_update > 0}
          renderResult={(r) => (
            <div className="admin-v2-import-result">
              <p>
                전체 {r.total_rows}행 · 추가 {r.dry_run ? r.to_create : r.created}개 · 갱신{" "}
                {r.dry_run ? r.to_update : r.updated}개
              </p>
              <ImportIssueList title="오류" issues={r.errors} tone="error" />
            </div>
          )}
          onApplied={() => void load()}
          onClose={() => setImportOpen(false)}
        />
      )}
    </div>
  );
}

type DeptFormProps = {
  dept: AdminDepartment | null;
  items: AdminDepartment[];
  onClose: () => void;
  onSaved: (message: string) => void;
};

function DeptFormModal({ dept, items, onClose, onSaved }: DeptFormProps) {
  const [deptId, setDeptId] = useState(dept?.dept_id ?? "");
  const [deptName, setDeptName] = useState(dept?.dept_name ?? "");
  const [parentId, setParentId] = useState(dept?.parent_id ?? "");
  const [sortOrder, setSortOrder] = useState(String(dept?.sort_order ?? 0));
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const parentOptions = useMemo(() => {
    if (!dept) return items;
    const blocked = descendantIds(items, dept.dept_id);
    blocked.add(dept.dept_id);
    return items.filter((d) => !blocked.has(d.dept_id));
  }, [dept, items]);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    const order = Number.parseInt(sortOrder || "0", 10);
    if (!deptName.trim()) {
      setError("부서명을 입력하세요.");
      return;
    }
    if (Number.isNaN(order)) {
      setError("정렬순서는 숫자로 입력하세요.");
      return;
    }
    setSaving(true);
    try {
      if (dept === null) {
        const created = await createAdminDepartment({
          dept_id: deptId.trim() || undefined,
          dept_name: deptName.trim(),
          parent_id: parentId || undefined,
          sort_order: order,
        });
        onSaved(`${created.dept_name} 부서를 추가했습니다.`);
      } else {
        await updateAdminDepartment(dept.dept_id, {
          dept_name: deptName.trim(),
          parent_id: parentId || null,
          sort_order: order,
        });
        onSaved(`${deptName.trim()} 부서를 저장했습니다.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "저장 실패");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminModal title={dept ? "부서 수정" : "부서 추가"} onClose={onClose}>
      <form onSubmit={(e) => void onSubmit(e)}>
        <label className="admin-v2-stepup-field">
          <span>부서코드 {dept ? "" : "(비우면 자동 생성)"}</span>
          <input
            value={deptId}
            onChange={(e) => setDeptId(e.target.value)}
            disabled={dept !== null || saving}
            maxLength={64}
          />
        </label>
        <label className="admin-v2-stepup-field">
          <span>부서명</span>
          <input
            value={deptName}
            onChange={(e) => setDeptName(e.target.value)}
            disabled={saving}
            maxLength={100}
            autoFocus
          />
        </label>
        <label className="admin-v2-stepup-field">
          <span>상위 부서</span>
          <select
            className="admin-v2-select"
            value={parentId}
            onChange={(e) => setParentId(e.target.value)}
            disabled={saving}
          >
            <option value="">(최상위)</option>
            {parentOptions.map((d) => (
              <option key={d.dept_id} value={d.dept_id}>
                {d.path}
              </option>
            ))}
          </select>
        </label>
        <label className="admin-v2-stepup-field">
          <span>정렬순서 (작을수록 위)</span>
          <input
            type="number"
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value)}
            disabled={saving}
          />
        </label>
        {error && <p className="error-text">{error}</p>}
        <div className="modal-actions">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>
            취소
          </button>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? "저장 중…" : "저장"}
          </button>
        </div>
      </form>
    </AdminModal>
  );
}
