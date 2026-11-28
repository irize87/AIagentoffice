import { useEffect, useState, type FormEvent } from "react";
import { fetchSignupOptions, signup, type SignupOptions } from "./api";
import { BrandMark } from "./BrandMark";
import { checkPassword, EMAIL_PATTERN, USER_ID_PATTERN } from "./passwordPolicy";

type Props = {
  /** 가입 완료·취소 후 로그인 화면으로 (안내 문구 전달) */
  onDone: (notice?: string) => void;
};

export function SignupPage({ onDone }: Props) {
  const [options, setOptions] = useState<SignupOptions | null>(null);
  const [loadError, setLoadError] = useState("");
  const [userId, setUserId] = useState("");
  const [userName, setUserName] = useState("");
  const [email, setEmail] = useState("");
  const [deptId, setDeptId] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetchSignupOptions()
      .then(setOptions)
      .catch((e) => setLoadError(e instanceof Error ? e.message : "가입 설정 조회 실패"));
  }, []);

  const normalizedId = userId.trim().toLowerCase();
  const policy = options?.password_policy ?? null;
  const passwordHints = password ? checkPassword(password, policy, normalizedId) : [];
  const hasDepartments = (options?.departments.length ?? 0) > 0;

  const validate = (): string | null => {
    if (!USER_ID_PATTERN.test(normalizedId)) {
      return `아이디 형식: ${options?.user_id_rule ?? "영문 소문자·숫자 3~32자"}`;
    }
    if (!userName.trim()) return "이름을 입력하세요.";
    if (hasDepartments && !deptId) return "소속 부서를 선택하세요.";
    const mail = email.trim();
    if (options?.email_required && !mail) return "이메일을 입력하세요.";
    if (mail && !EMAIL_PATTERN.test(mail)) return "이메일 형식이 올바르지 않습니다.";
    const problems = checkPassword(password, policy, normalizedId);
    if (problems.length > 0) return problems[0];
    if (password !== confirm) return "비밀번호 확인이 일치하지 않습니다.";
    return null;
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }
    setSubmitting(true);
    try {
      const res = await signup({
        user_id: normalizedId,
        password,
        user_name: userName.trim(),
        email: email.trim() || undefined,
        dept_id: deptId || undefined,
      });
      onDone(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "회원가입 실패");
    } finally {
      setSubmitting(false);
    }
  };

  const disabled = options?.signup_mode === "disabled";

  return (
    <div className="login-page">
      <div className="login-card account-card account-card--wide">
        <BrandMark />
        <h1 className="account-title">회원가입</h1>
        {loadError && <p className="error-text">{loadError}</p>}
        {disabled ? (
          <p className="account-desc">
            이 기관은 회원가입을 받지 않습니다. 관리자에게 계정 발급을 요청하세요.
          </p>
        ) : (
          options && (
            <>
              <p className="account-desc">
                {options.signup_mode === "approval"
                  ? "가입 신청 후 관리자가 승인하면 로그인할 수 있습니다."
                  : "가입 후 바로 로그인할 수 있습니다."}
              </p>
              <form className="account-form" onSubmit={(e) => void onSubmit(e)}>
                <div className="field">
                  <label htmlFor="su-id">아이디</label>
                  <input
                    id="su-id"
                    value={userId}
                    onChange={(e) => setUserId(e.target.value)}
                    autoComplete="username"
                    maxLength={32}
                    disabled={submitting}
                    aria-describedby="su-id-rule"
                  />
                  <p id="su-id-rule" className="account-field-hint">
                    {options.user_id_rule} · 대문자는 소문자로 저장됩니다
                  </p>
                </div>
                <div className="field">
                  <label htmlFor="su-name">이름</label>
                  <input
                    id="su-name"
                    value={userName}
                    onChange={(e) => setUserName(e.target.value)}
                    autoComplete="name"
                    maxLength={50}
                    disabled={submitting}
                  />
                </div>
                {hasDepartments && (
                  <div className="field">
                    <label htmlFor="su-dept">소속 부서</label>
                    <select
                      id="su-dept"
                      className="account-select"
                      value={deptId}
                      onChange={(e) => setDeptId(e.target.value)}
                      disabled={submitting}
                    >
                      <option value="">부서를 선택하세요</option>
                      {options.departments.map((d) => (
                        <option key={d.dept_id} value={d.dept_id}>
                          {d.path}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="field">
                  <label htmlFor="su-email">
                    이메일{options.email_required ? "" : " (선택)"}
                  </label>
                  <input
                    id="su-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email"
                    maxLength={254}
                    disabled={submitting}
                  />
                </div>
                <div className="field">
                  <label htmlFor="su-pw">비밀번호</label>
                  <input
                    id="su-pw"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="new-password"
                    disabled={submitting}
                    aria-describedby="su-pw-rules"
                  />
                </div>
                <div className="field">
                  <label htmlFor="su-pw2">비밀번호 확인</label>
                  <input
                    id="su-pw2"
                    type="password"
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    autoComplete="new-password"
                    disabled={submitting}
                  />
                </div>
                <ul id="su-pw-rules" className="account-rules">
                  {options.password_policy.rules.map((rule) => (
                    <li key={rule}>{rule}</li>
                  ))}
                </ul>
                {passwordHints.length > 0 && !error && (
                  <p className="account-hint">⚠ {passwordHints[0]}</p>
                )}
                {error && <p className="error-text">{error}</p>}
                <button type="submit" className="btn-login account-submit" disabled={submitting}>
                  {submitting ? "처리 중…" : "가입 신청"}
                </button>
              </form>
            </>
          )
        )}
        <button
          type="button"
          className="btn-secondary account-secondary"
          onClick={() => onDone()}
          disabled={submitting}
        >
          로그인 화면으로
        </button>
      </div>
    </div>
  );
}
