import { useState, type FormEvent } from "react";
import { changePassword, type PasswordPolicy } from "./api";
import { checkPassword } from "./passwordPolicy";

type Props = {
  userId: string;
  policy: PasswordPolicy | null;
  submitLabel?: string;
  onChanged: () => void;
};

/** 현재 비밀번호 확인 후 새 비밀번호로 변경하는 폼 (강제 변경·내 정보 공용) */
export function PasswordChangeForm({
  userId,
  policy,
  submitLabel = "비밀번호 변경",
  onChanged,
}: Props) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const hints = next ? checkPassword(next, policy, userId) : [];

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (!current || !next) {
      setError("현재 비밀번호와 새 비밀번호를 입력하세요.");
      return;
    }
    if (next !== confirm) {
      setError("새 비밀번호 확인이 일치하지 않습니다.");
      return;
    }
    const problems = checkPassword(next, policy, userId);
    if (problems.length > 0) {
      setError(problems[0]);
      return;
    }
    setSubmitting(true);
    try {
      await changePassword(current, next);
      setCurrent("");
      setNext("");
      setConfirm("");
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "비밀번호 변경 실패");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className="account-form" onSubmit={(e) => void onSubmit(e)}>
      <div className="field">
        <label htmlFor="pw-current">현재 비밀번호</label>
        <input
          id="pw-current"
          type="password"
          autoComplete="current-password"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
          disabled={submitting}
        />
      </div>
      <div className="field">
        <label htmlFor="pw-new">새 비밀번호</label>
        <input
          id="pw-new"
          type="password"
          autoComplete="new-password"
          value={next}
          onChange={(e) => setNext(e.target.value)}
          disabled={submitting}
          aria-describedby="pw-rules"
        />
      </div>
      <div className="field">
        <label htmlFor="pw-confirm">새 비밀번호 확인</label>
        <input
          id="pw-confirm"
          type="password"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          disabled={submitting}
        />
      </div>
      {policy && (
        <ul id="pw-rules" className="account-rules">
          {policy.rules.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
      )}
      {hints.length > 0 && !error && <p className="account-hint">⚠ {hints[0]}</p>}
      {error && <p className="error-text">{error}</p>}
      <button type="submit" className="btn-login account-submit" disabled={submitting}>
        {submitting ? "변경 중…" : submitLabel}
      </button>
    </form>
  );
}
