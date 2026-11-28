import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  changeAdminUserStatus,
  createAdminUser,
  deleteAdminUser,
  fetchAdminDepartments,
  fetchAdminUsers,
  formatKst,
  importAdminUsers,
  resetAdminUserPassword,
  unlockAdminUser,
  updateAdminUser,
  type AdminDepartment,
  type AdminUser,
  type AdminUserList,
  type TempCredential,
  type UserImportResult,
  type UserRole,
  type UserStatus,
} from "../adminApi";
import { AdminModal } from "../components/AdminModal";
import { CsvImportModal, ImportIssueList } from "../components/CsvImportModal";
import { StatusBadge } from "../components/StatusBadge";
import { TempPasswordPanel } from "../components/TempPasswordPanel";

type Props = { refreshKey: number };

const PAGE_SIZE = 50;

const STATUS_TABS: { id: UserStatus | ""; label: string }[] = [
  { id: "", label: "전체" },
  { id: "pending", label: "승인 대기" },
  { id: "active", label: "활성" },
  { id: "suspended", label: "정지" },
  { id: "rejected", label: "반려" },
];

/** 사용자 상태 → 배지 스타일·문구 (색상 + 글자 병기) */
const STATUS_BADGE: Record<UserStatus, { tone: string; label: string }> = {
  pending: { tone: "warning", label: "승인 대기" },
  active: { tone: "healthy", label: "활성" },
  suspended: { tone: "critical", label: "정지" },
  rejected: { tone: "cancelled", label: "반려" },
};

type StatusAction = "approve" | "reject" | "suspend" | "activate";

type PendingConfirm =
  | { kind: "status"; user: AdminUser; action: StatusAction }
  | { kind: "reset"; user: AdminUser }
  | { kind: "unlock"; user: AdminUser }
  | { kind: "delete"; user: AdminUser };

const ACTION_LABELS: Record<StatusAction, string> = {
  approve: "승인",
  reject: "반려",
  suspend: "정지",
  activate: "재활성",
};

export function UsersPage({ refreshKey }: Props) {
  const [data, setData] = useState<AdminUserList | null>(null);
  const [departments, setDepartments] = useState<AdminDepartment[]>([]);
  const [status, setStatus] = useState<UserStatus | "">("");
  const [role, setRole] = useState<UserRole | "">("");
  const [deptId, setDeptId] = useState("");
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [formUser, setFormUser] = useState<AdminUser | "new" | null>(null);
  const [confirm, setConfirm] = useState<PendingConfirm | null>(null);
  const [reason, setReason] = useState("");
  const [credentials, setCredentials] = useState<TempCredential[]>([]);
  const [importOpen, setImportOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      setError("");
      const res = await fetchAdminUsers({ status, role, dept_id: deptId, q: search, page });
      setData(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "회원 목록 조회 실패");
    }
  }, [status, role, deptId, search, page]);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  useEffect(() => {
    fetchAdminDepartments(true)
      .then(setDepartments)
      .catch(() => setDepartments([]));
  }, [refreshKey]);

  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE_SIZE));

  const runConfirm = async () => {
    if (!confirm) return;
    setBusy(true);
    setError("");
    setNotice("");
    const { user } = confirm;
    try {
      if (confirm.kind === "status") {
        await changeAdminUserStatus(user.user_id, confirm.action, reason.trim() || undefined);
        setNotice(`${user.user_id} — ${ACTION_LABELS[confirm.action]} 처리했습니다.`);
      } else if (confirm.kind === "reset") {
        const res = await resetAdminUserPassword(user.user_id);
        setCredentials([{ ...res, user_name: user.user_name }]);
        setNotice(`${user.user_id} — 임시 비밀번호를 발급했습니다.`);
      } else if (confirm.kind === "unlock") {
        await unlockAdminUser(user.user_id);
        setNotice(`${user.user_id} — 로그인 잠금을 해제했습니다.`);
      } else {
        await deleteAdminUser(user.user_id);
        setNotice(`${user.user_id} — 계정을 삭제했습니다.`);
      }
      setConfirm(null);
      setReason("");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "처리 실패");
      setConfirm(null);
    } finally {
      setBusy(false);
    }
  };

  const confirmText = (c: PendingConfirm): { title: string; message: string; danger: boolean } => {
    const who = `${c.user.user_name || c.user.user_id} (${c.user.user_id})`;
    switch (c.kind) {
      case "status":
        return {
          title: `회원 ${ACTION_LABELS[c.action]}`,
          message:
            c.action === "suspend"
              ? `${who} 계정을 정지합니다. 로그인 중인 세션도 즉시 종료됩니다.`
              : c.action === "reject"
                ? `${who} 가입 신청을 반려합니다.`
                : `${who} 계정을 ${ACTION_LABELS[c.action]}합니다.`,
          danger: c.action === "suspend" || c.action === "reject",
        };
      case "reset":
        return {
          title: "비밀번호 초기화",
          message: `${who}에게 임시 비밀번호를 발급합니다. 기존 로그인은 종료되고 첫 로그인 때 비밀번호를 바꿔야 합니다.`,
          danger: false,
        };
      case "unlock":
        return {
          title: "잠금 해제",
          message: `${who}의 로그인 잠금을 해제합니다.`,
          danger: false,
        };
      default:
        return {
          title: "계정 삭제",
          message: `${who} 계정을 삭제합니다. 로그인 이력이 없는 승인 대기·반려 계정만 삭제됩니다.`,
          danger: true,
        };
    }
  };

  const rowActions = (u: AdminUser) => {
    const buttons: { label: string; onClick: () => void; danger?: boolean }[] = [];
    if (u.status === "pending") {
      buttons.push({
        label: "승인",
        onClick: () => setConfirm({ kind: "status", user: u, action: "approve" }),
      });
      buttons.push({
        label: "반려",
        danger: true,
        onClick: () => setConfirm({ kind: "status", user: u, action: "reject" }),
      });
    }
    if (u.status === "active") {
      buttons.push({
        label: "정지",
        danger: true,
        onClick: () => setConfirm({ kind: "status", user: u, action: "suspend" }),
      });
      buttons.push({
        label: "비밀번호 초기화",
        onClick: () => setConfirm({ kind: "reset", user: u }),
      });
    }
    if (u.status === "suspended" || u.status === "rejected") {
      buttons.push({
        label: "재활성",
        onClick: () => setConfirm({ kind: "status", user: u, action: "activate" }),
      });
    }
    if (u.locked) {
      buttons.push({ label: "잠금 해제", onClick: () => setConfirm({ kind: "unlock", user: u }) });
    }
    buttons.push({ label: "수정", onClick: () => setFormUser(u) });
    if ((u.status === "pending" || u.status === "rejected") && !u.last_login_at) {
      buttons.push({
        label: "삭제",
        danger: true,
        onClick: () => setConfirm({ kind: "delete", user: u }),
      });
    }
    return buttons;
  };

  const counts = data?.status_counts;

  return (
    <div className="admin-v2-page">
      <div className="admin-v2-page-toolbar">
        <p className="admin-v2-page-desc">
          회원가입 신청 승인, 계정 정지·재활성, 비밀번호 초기화, 관리자 지정을 합니다. 모든 조치는
          감사 로그에 남습니다. (현행 동의서 버전: {data?.consent_required_version || "-"})
        </p>
        <div className="admin-v2-actions">
          <button type="button" className="btn-primary admin-v2-btn-sm" onClick={() => setFormUser("new")}>
            회원 등록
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

      <div className="admin-v2-toolbar" role="tablist" aria-label="회원 상태">
        {STATUS_TABS.map((tab) => {
          const count = tab.id ? counts?.[tab.id] : undefined;
          return (
            <button
              key={tab.id || "all"}
              type="button"
              role="tab"
              aria-selected={status === tab.id}
              className={`range-btn admin-v2-btn-sm${status === tab.id ? " is-active" : ""}`}
              onClick={() => {
                setStatus(tab.id);
                setPage(1);
              }}
            >
              {tab.label}
              {count !== undefined ? ` (${count})` : ""}
            </button>
          );
        })}
      </div>

      <form
        className="admin-v2-toolbar"
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          setSearch(q.trim());
        }}
      >
        <input
          className="admin-v2-input"
          placeholder="아이디·이름·이메일 검색"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <select
          className="admin-v2-select"
          value={deptId}
          aria-label="부서 필터"
          onChange={(e) => {
            setDeptId(e.target.value);
            setPage(1);
          }}
        >
          <option value="">전체 부서</option>
          {departments.map((d) => (
            <option key={d.dept_id} value={d.dept_id}>
              {"　".repeat(d.depth)}
              {d.dept_name}
            </option>
          ))}
        </select>
        <select
          className="admin-v2-select"
          value={role}
          aria-label="역할 필터"
          onChange={(e) => {
            setRole(e.target.value as UserRole | "");
            setPage(1);
          }}
        >
          <option value="">전체 역할</option>
          <option value="user">일반</option>
          <option value="admin">관리자</option>
        </select>
        <button type="submit" className="btn-secondary admin-v2-btn-sm">
          검색
        </button>
      </form>

      {notice && <p className="admin-v2-success-text">{notice}</p>}
      {error && <p className="error-text">{error}</p>}

      {credentials.length > 0 && (
        <div className="admin-v2-panel">
          <h4>발급한 임시 비밀번호</h4>
          <TempPasswordPanel credentials={credentials} />
          <button
            type="button"
            className="btn-secondary admin-v2-btn-sm"
            onClick={() => setCredentials([])}
          >
            확인했습니다 (숨기기)
          </button>
        </div>
      )}

      <div className="admin-v2-table-wrap">
        <table className="admin-table admin-v2-table">
          <thead>
            <tr>
              <th>아이디</th>
              <th>이름</th>
              <th>부서</th>
              <th>이메일</th>
              <th>역할</th>
              <th>상태</th>
              <th>최근 로그인</th>
              <th>가입일</th>
              <th>관리</th>
            </tr>
          </thead>
          <tbody>
            {!data || data.items.length === 0 ? (
              <tr>
                <td colSpan={9} className="admin-v2-empty">
                  {data ? "조건에 맞는 회원이 없습니다." : "불러오는 중…"}
                </td>
              </tr>
            ) : (
              data.items.map((u) => (
                <tr key={u.user_id}>
                  <td>{u.user_id}</td>
                  <td>{u.user_name || "-"}</td>
                  <td>
                    {u.dept_name || "-"}
                    {u.parent_dept_name && (
                      <div className="admin-v2-cell-sub">{u.parent_dept_name}</div>
                    )}
                  </td>
                  <td>{u.email || "-"}</td>
                  <td>
                    {u.role === "admin" ? (
                      <StatusBadge status="running" label="관리자" />
                    ) : (
                      "일반"
                    )}
                  </td>
                  <td>
                    <div className="admin-v2-badges">
                      <StatusBadge
                        status={STATUS_BADGE[u.status]?.tone ?? "unknown"}
                        label={STATUS_BADGE[u.status]?.label ?? u.status}
                      />
                      {u.locked && <StatusBadge status="failed" label="🔒 잠김" />}
                      {u.must_change_password && u.status === "active" && (
                        <StatusBadge status="queued" label="비밀번호 변경 필요" />
                      )}
                    </div>
                    {u.status_reason && (
                      <div className="admin-v2-cell-sub" title={u.status_reason}>
                        사유: {u.status_reason}
                      </div>
                    )}
                  </td>
                  <td>{u.last_login_at ? formatKst(u.last_login_at) : "-"}</td>
                  <td>{u.created_at ? formatKst(u.created_at) : "-"}</td>
                  <td>
                    <div className="admin-v2-actions">
                      {rowActions(u).map((b) => (
                        <button
                          key={b.label}
                          type="button"
                          className={`${b.danger ? "btn-danger" : "btn-secondary"} admin-v2-btn-sm`}
                          disabled={busy}
                          onClick={b.onClick}
                        >
                          {b.label}
                        </button>
                      ))}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="admin-v2-toolbar" style={{ marginTop: 12 }}>
          <button
            type="button"
            className="btn-secondary admin-v2-btn-sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
          >
            이전
          </button>
          <span className="admin-v2-page-desc">
            {page} / {totalPages} (총 {data?.total ?? 0}명)
          </span>
          <button
            type="button"
            className="btn-secondary admin-v2-btn-sm"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            다음
          </button>
        </div>
      )}

      {confirm && (
        <AdminModal title={confirmText(confirm).title} onClose={() => setConfirm(null)}>
          <p className="modal-message">{confirmText(confirm).message}</p>
          {confirm.kind === "status" &&
            (confirm.action === "reject" || confirm.action === "suspend") && (
              <label className="admin-v2-stepup-field">
                <span>사유 (선택, 회원 목록에 표시)</span>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </label>
            )}
          <div className="modal-actions">
            <button type="button" className="btn-secondary" onClick={() => setConfirm(null)}>
              취소
            </button>
            <button
              type="button"
              className={confirmText(confirm).danger ? "btn-danger-solid" : "btn-primary"}
              disabled={busy}
              onClick={() => void runConfirm()}
            >
              {busy ? "처리 중…" : "확인"}
            </button>
          </div>
        </AdminModal>
      )}

      {formUser && (
        <UserFormModal
          user={formUser === "new" ? null : formUser}
          departments={departments}
          onClose={() => setFormUser(null)}
          onSaved={(message, created) => {
            setFormUser(null);
            setNotice(message);
            if (created) setCredentials([created]);
            void load();
          }}
        />
      )}

      {importOpen && (
        <CsvImportModal<UserImportResult>
          title="회원 CSV 일괄 등록"
          description={
            <>
              머리글: <code>user_id, user_name, dept_id(또는 dept_name), email, role</code>. 새
              계정은 활성 상태로 만들어지고 임시 비밀번호가 발급됩니다. 이미 있는 아이디는
              건너뜁니다. 오류가 한 건이라도 있으면 아무것도 등록하지 않습니다.
            </>
          }
          templatePath="/api/admin/users/import-template"
          templateFilename="users_template.csv"
          onUpload={(file, dryRun) => importAdminUsers(file, dryRun)}
          canApply={(r) => r.errors.length === 0 && r.valid > 0}
          renderResult={(r) => (
            <div className="admin-v2-import-result">
              <p>
                전체 {r.total_rows}행 · 등록 대상 {r.valid}명
                {r.dry_run ? "" : ` · 등록 완료 ${r.created}명`}
              </p>
              <ImportIssueList title="오류" issues={r.errors} tone="error" />
              <ImportIssueList title="건너뜀" issues={r.skipped} tone="info" />
              {!r.dry_run && (
                <TempPasswordPanel credentials={r.credentials} filename="imported_users.csv" />
              )}
            </div>
          )}
          onApplied={() => void load()}
          onClose={() => setImportOpen(false)}
        />
      )}
    </div>
  );
}

type UserFormProps = {
  user: AdminUser | null;
  departments: AdminDepartment[];
  onClose: () => void;
  onSaved: (message: string, created?: TempCredential) => void;
};

function UserFormModal({ user, departments, onClose, onSaved }: UserFormProps) {
  const isNew = user === null;
  const [userId, setUserId] = useState(user?.user_id ?? "");
  const [userName, setUserName] = useState(user?.user_name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [deptId, setDeptId] = useState(user?.dept_id ?? "");
  const [role, setRole] = useState<UserRole>(user?.role ?? "user");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (!userName.trim() || (isNew && !userId.trim())) {
      setError("아이디와 이름을 입력하세요.");
      return;
    }
    setSaving(true);
    try {
      if (user === null) {
        const res = await createAdminUser({
          user_id: userId.trim().toLowerCase(),
          user_name: userName.trim(),
          email: email.trim() || undefined,
          dept_id: deptId || undefined,
          role,
        });
        onSaved(`${res.user.user_id} 계정을 만들었습니다.`, {
          user_id: res.user.user_id,
          user_name: res.user.user_name,
          temp_password: res.temp_password,
        });
      } else {
        await updateAdminUser(user.user_id, {
          user_name: userName.trim(),
          email: email.trim(),
          dept_id: deptId,
          role,
        });
        onSaved(`${user.user_id} 정보를 저장했습니다.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "저장 실패");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminModal title={isNew ? "회원 등록" : "회원 정보 수정"} onClose={onClose}>
      <form onSubmit={(e) => void onSubmit(e)}>
        <label className="admin-v2-stepup-field">
          <span>아이디</span>
          <input
            value={userId}
            onChange={(e) => setUserId(e.target.value)}
            disabled={!isNew || saving}
            maxLength={32}
            autoFocus={isNew}
          />
        </label>
        <label className="admin-v2-stepup-field">
          <span>이름</span>
          <input
            value={userName}
            onChange={(e) => setUserName(e.target.value)}
            disabled={saving}
            maxLength={50}
          />
        </label>
        <label className="admin-v2-stepup-field">
          <span>부서</span>
          <select
            className="admin-v2-select"
            value={deptId}
            onChange={(e) => setDeptId(e.target.value)}
            disabled={saving}
          >
            <option value="">(미지정)</option>
            {departments.map((d) => (
              <option key={d.dept_id} value={d.dept_id}>
                {d.path}
                {d.is_active ? "" : " (사용 중지)"}
              </option>
            ))}
          </select>
        </label>
        <label className="admin-v2-stepup-field">
          <span>이메일</span>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={saving}
            maxLength={254}
          />
        </label>
        <label className="admin-v2-stepup-field">
          <span>역할</span>
          <select
            className="admin-v2-select"
            value={role}
            onChange={(e) => setRole(e.target.value as UserRole)}
            disabled={saving}
          >
            <option value="user">일반</option>
            <option value="admin">관리자 (운영센터 전체 권한)</option>
          </select>
        </label>
        {isNew && (
          <p className="admin-v2-page-desc">
            저장하면 임시 비밀번호가 한 번 표시됩니다. 회원은 첫 로그인 때 비밀번호를 바꿉니다.
          </p>
        )}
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
