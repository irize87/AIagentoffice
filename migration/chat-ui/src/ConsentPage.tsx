import { useState } from "react";
import { BrandMark } from "./BrandMark";
import { useBranding } from "./branding";

type Props = {
  userName?: string;
  serverError?: string;
  onBack: () => void;
  onAgree: () => Promise<void>;
};

const DOC_TITLE =
  "AI 에이전트 오피스 업무지원 플랫폼 이용 동의서 및 윤리 가이드라인";

export function ConsentPage({ userName, serverError, onBack, onAgree }: Props) {
  const { support_contact: supportContact } = useBranding();
  const [checked, setChecked] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleAgree = async () => {
    if (!checked || submitting) return;
    setError("");
    setSubmitting(true);
    try {
      await onAgree();
    } catch (e) {
      setError(e instanceof Error ? e.message : "동의 처리 실패");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="login-page consent-overlay" role="presentation">
      <div
        className="consent-modal login-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="consent-doc-title"
      >
        <header className="consent-modal-header">
          <BrandMark className="consent-modal-brand" />
          <h1 id="consent-doc-title" className="consent-doc-title">
            {DOC_TITLE}
          </h1>
          {userName && (
            <p className="consent-user-greeting muted">
              {userName}님, 이용 전 아래 내용을 확인해 주세요.
            </p>
          )}
        </header>

        <article className="consent-body">
          <section>
            <h2>제1조 목적</h2>
            <p>
              본 동의서는 AI 에이전트 오피스 업무지원 플랫폼(이하 &quot;플랫폼&quot;) 이용에 앞서
              이용자가 숙지하고 동의해야 할 사항을 규정함으로써 안전하고 윤리적인 AI 활용
              환경을 조성하는 것을 목적으로 합니다.
            </p>
          </section>

          <section>
            <h2>제2조 데이터 수집 및 활용</h2>
            <p>
              ① 입력한 내용과 AI 응답은 이용자 본인의 대화 이력으로 저장됩니다. 같은 계정으로
              세션을 다시 열면 이전 대화를 볼 수 있습니다.
            </p>
            <p>② 관리자는 이용자의 대화 내용을 열람할 수 없습니다.</p>
            <p>③ 서비스 운영을 위해 다음 정보도 남을 수 있습니다.</p>
            <ul>
              <li>이용 건수, 토큰 사용량</li>
              <li>접속 시각, 세션 유무</li>
              <li>이용자가 직접 남긴 좋아요·싫어요와 짧은 의견</li>
            </ul>
            <p>④ 운영 정보는 통계와 시스템 유지보수에 쓰일 수 있습니다.</p>
            <p>⑤ 이용자는 본 내용에 동의함을 확인합니다.</p>
          </section>

          <section>
            <h2>제3조 정보 입력 보안 규정</h2>
            <p className="consent-emphasis">
              다음 사항은 반드시 준수하여야 하며, 위반 시 징계 등 불이익 처분의 대상이 될 수
              있습니다.
            </p>
            <p>
              ① <strong>민간 생성형 AI 서비스(Codex, Claude, Gemini 등)</strong>에는 아래
              정보를 절대 입력하지 않습니다.
            </p>
            <ul>
              <li>비공개 행정정보 및 내부 문서</li>
              <li>민감정보(인사, 예산, 수사, 법무 관련 정보 등)</li>
              <li>개인정보(성명, 주민등록번호, 연락처, 주소 등)</li>
              <li>보안등급이 부여된 자료</li>
            </ul>
            <p>
              ② <strong>비공개 정보·민감정보·개인정보</strong>가 포함된 업무는 반드시{" "}
              <strong>내부 보안 모델(로컬 AI)</strong>에서만 처리합니다.
            </p>
            <p>
              ③ 업무 특성상 정보 분류가 불분명한 경우, 입력 전 담당 부서
              {supportContact ? `(${supportContact})` : ""}에 확인 후 사용합니다.
            </p>
          </section>

          <section>
            <h2>제4조 이용 제한 및 금지 행위</h2>
            <p>① 다음 행위는 금지되며, 위반 시 플랫폼 이용이 제한될 수 있습니다.</p>
            <h3>법령 위반 관련</h3>
            <ul>
              <li>불법적인 목적으로 AI를 활용하는 행위</li>
              <li>저작권, 개인정보보호법 등 관련 법령을 위반하는 행위</li>
              <li>허위 정보 생성 및 유포에 AI를 활용하는 행위</li>
            </ul>
            <h3>업무 윤리 위반 관련</h3>
            <ul>
              <li>차별·혐오·폭력적 콘텐츠 생성 행위</li>
              <li>AI 생성 결과물을 검토 없이 공식 문서로 사용하는 행위</li>
              <li>타인의 개인정보를 무단으로 조회·입력하는 행위</li>
              <li>플랫폼을 개인적 이익을 위해 사용하는 행위</li>
            </ul>
            <h3>시스템 보안 관련</h3>
            <ul>
              <li>플랫폼 시스템에 대한 해킹, 무단 접근 시도</li>
              <li>계정을 타인과 공유하거나 양도하는 행위</li>
              <li>플랫폼을 통해 악성코드 배포 또는 보안 취약점을 악용하는 행위</li>
            </ul>
            <p>② 부적절한 이용이 확인될 경우 사전 통보 없이 이용이 제한될 수 있습니다.</p>
          </section>

          <section>
            <h2>제5조 AI 결과물 활용 윤리 기준</h2>
            <p>
              ① AI 생성 결과물은 보조 도구임을 인식하고, 최종 판단과 책임은 반드시 사용자
              본인에게 있음을 확인합니다.
            </p>
            <p>② AI가 생성한 문서·분석·코드 등은 반드시 사용자가 직접 검토·검증 후 활용합니다.</p>
            <p>
              ③ AI 생성 결과물을 공식 문서나 대외 자료로 활용할 경우 반드시 사실 확인 및
              내용 검수를 거칩니다.
            </p>
            <p>④ AI의 답변이 법령·지침과 상이할 경우 공식 법령 및 내부 지침을 우선합니다.</p>
          </section>

          <section>
            <h2>제6조 저작권 및 지식재산권</h2>
            <p>① AI 생성 결과물의 저작권 귀속에 대해서는 관련 법령 및 기관 내부 지침을 따릅니다.</p>
            <p>
              ② 타인의 저작물을 AI에 무단으로 입력하거나 생성 결과물을 저작권 침해 목적으로
              사용하지 않습니다.
            </p>
            <p>③ AI 생성 결과물임을 숨기고 본인 창작물로 허위 표시하지 않습니다.</p>
          </section>

          <section>
            <h2>제7조 이용자 의무</h2>
            <p>① 이용자는 본 동의서의 내용을 충분히 이해하고 준수할 의무가 있습니다.</p>
            <p>② 보안 사고 또는 이상 징후 발견 시 즉시 담당 부서에 신고합니다.</p>
            <p>③ 플랫폼 이용 관련 교육이 시행될 경우 적극 참여합니다.</p>
            <p>
              ④ 본 가이드라인은 AI 기술 발전 및 관련 법령 변경에 따라 수시 개정될 수
              있으며, 개정 시 공지에 따라 숙지할 의무가 있습니다.
            </p>
          </section>

          <section>
            <h2>제8조 면책 사항</h2>
            <p>
              ① 이용자가 AI 생성 결과물을 검토 없이 활용하여 발생한 문제에 대한 책임은
              이용자 본인에게 있습니다.
            </p>
            <p>
              ② 본 동의서의 규정을 위반하여 발생한 보안사고, 법적 분쟁 등의 책임은 위반
              당사자에게 귀속됩니다.
            </p>
          </section>
        </article>

        <footer className="consent-footer">
          <label className="consent-check">
            <input
              type="checkbox"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
            />
            <span>
              본인은 위 {DOC_TITLE}의 내용을 충분히 읽고 이해하였으며, 이에
              동의합니다.
            </span>
          </label>

          {error && <p className="error-text consent-error">{error}</p>}
          {serverError && !error && (
            <p className="error-text consent-error">{serverError}</p>
          )}

          <div className="consent-actions">
            <button type="button" className="btn-consent-back" onClick={onBack}>
              돌아가기
            </button>
            <button
              type="button"
              className="btn-consent-agree"
              disabled={!checked || submitting}
              onClick={() => void handleAgree()}
            >
              {submitting ? "처리 중…" : "동의하기"}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
