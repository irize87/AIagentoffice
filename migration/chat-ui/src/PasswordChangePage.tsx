import type { PasswordPolicy } from "./api";
import { BrandMark } from "./BrandMark";
import { PasswordChangeForm } from "./PasswordChangeForm";

type Props = {
  userId: string;
  userName: string;
  policy: PasswordPolicy | null;
  onChanged: () => void;
  onLogout: () => void;
};

/** 임시 비밀번호·사용 기간이 지난 비밀번호로 로그인했을 때 강제 변경 화면 */
export function PasswordChangePage({ userId, userName, policy, onChanged, onLogout }: Props) {
  return (
    <div className="login-page">
      <div className="login-card account-card">
        <BrandMark />
        <h1 className="account-title">비밀번호 변경</h1>
        <p className="account-desc">
          {userName ? `${userName}님, ` : ""}
          임시 비밀번호이거나 사용 기간이 지난 비밀번호입니다. 새 비밀번호를 설정해야 서비스를
          이용할 수 있습니다.
        </p>
        <PasswordChangeForm
          userId={userId}
          policy={policy}
          submitLabel="변경하고 계속"
          onChanged={onChanged}
        />
        <button type="button" className="btn-secondary account-secondary" onClick={onLogout}>
          로그아웃
        </button>
      </div>
    </div>
  );
}
