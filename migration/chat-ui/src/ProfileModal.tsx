import { useEffect, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import {
  fetchDepartmentOptions,
  updateMyProfile,
  type MeResponse,
  type SignupDepartment,
} from "./api";
import { IconClose } from "./ChatIcons";
import { PasswordChangeForm } from "./PasswordChangeForm";
import { EMAIL_PATTERN } from "./passwordPolicy";

type Props = {
  open: boolean;
  me: MeResponse | null;
  onClose: () => void;
  /** 저장 후 헤더 표시 갱신 */
  onSaved: () => void;
  onToast: (message: string) => void;
};

/** 내 정보(이름·이메일·부서) 수정 + 비밀번호 변경 */
export function ProfileModal({ open, me, onClose, onSaved, onToast }: Props) {
  const [userName, setUserName] = useState("");
  const [email, setEmail] = useState("");
  const [deptId, setDeptId] = useState("");
  const [departments, setDepartments] = useState<SignupDepartment[]>([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !me) return;
    setUserName(me.user_name);
    setEmail(me.email);
    setDeptId(me.dept_id);
    setError("");
    fetchDepartmentOptions()
      .then(setDepartments)
      .catch(() => setDepartments([]));
  }, [open, me]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open || !me) return null;

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (!userName.trim()) {
      setError("이름을 입력하세요.");
      return;
    }
    if (email.trim() && !EMAIL_PATTERN.test(email.trim())) {
      setError("이메일 형식이 올바르지 않습니다.");
      return;
    }
    setSaving(true);
    try {
      await updateMyProfile({
        user_name: userName.trim(),
        email: email.trim(),
        ...(departments.length > 0 ? { dept_id: deptId } : {}),
      });
      onToast("내 정보를 저장했습니다.");
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "저장 실패");
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div className="modal-overlay" role="presentation" onClick={onClose}>
      <div
        className="modal-card profile-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-title"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="profile-modal-head">
          <h2 id="profile-title" className="modal-title">
            내 정보
          </h2>
          <button
            type="button"
            className="changelog-modal-close"
            onClick={onClose}
            aria-label="닫기"
            title="닫기"
          >
            <IconClose size={18} />
          </button>
        </header>

        <section className="profile-section">
          <h3 className="profile-section-title">기본 정보</h3>
          <form className="account-form" onSubmit={(e) => void onSubmit(e)}>
            <div className="field">
              <label htmlFor="pf-id">아이디</label>
              <input id="pf-id" value={me.user_id} readOnly disabled />
            </div>
            <div className="field">
              <label htmlFor="pf-name">이름</label>
              <input
                id="pf-name"
                value={userName}
                onChange={(e) => setUserName(e.target.value)}
                maxLength={50}
                disabled={saving}
              />
            </div>
            {departments.length > 0 && (
              <div className="field">
                <label htmlFor="pf-dept">소속 부서</label>
                <select
                  id="pf-dept"
                  className="account-select"
                  value={deptId}
                  onChange={(e) => setDeptId(e.target.value)}
                  disabled={saving}
                >
                  <option value="">부서를 선택하세요</option>
                  {departments.map((d) => (
                    <option key={d.dept_id} value={d.dept_id}>
                      {d.path}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="field">
              <label htmlFor="pf-email">이메일</label>
              <input
                id="pf-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                maxLength={254}
                disabled={saving}
              />
            </div>
            {error && <p className="error-text">{error}</p>}
            <button type="submit" className="btn-primary account-submit" disabled={saving}>
              {saving ? "저장 중…" : "저장"}
            </button>
          </form>
        </section>

        <section className="profile-section">
          <h3 className="profile-section-title">비밀번호 변경</h3>
          <PasswordChangeForm
            userId={me.user_id}
            policy={me.password_policy}
            onChanged={() => onToast("비밀번호를 변경했습니다. 다른 기기의 로그인은 종료됩니다.")}
          />
        </section>
      </div>
    </div>,
    document.body
  );
}
