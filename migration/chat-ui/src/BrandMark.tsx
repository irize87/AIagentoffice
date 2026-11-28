import { useBranding } from "./branding";
import { publicAssetUrl } from "./publicAssetUrl";

type BrandMarkProps = {
  className?: string;
};

/** 로그인·동의·가입 화면 상단 로고 + 서비스명 + 기관명 */
export function BrandMark({ className = "" }: BrandMarkProps) {
  const { org_name } = useBranding();
  return (
    <div className={`login-brand ${className}`.trim()}>
      <img src={publicAssetUrl("/logo.svg")} alt="" aria-hidden className="login-brand-logo brand-mark-logo" />
      <div className="login-brand-text">
        <span className="login-brand-agent">AI AGENT</span>
        <span className="login-brand-office">OFFICE</span>
      </div>
      {org_name && <p className="login-brand-org">{org_name}</p>}
    </div>
  );
}
