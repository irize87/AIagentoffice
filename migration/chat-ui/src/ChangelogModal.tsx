import { useEffect } from "react";
import { createPortal } from "react-dom";
import { IconClose } from "./ChatIcons";

type ChangelogEntry = {
  version: string;
  date: string;
  title: string;
  items: string[];
  current?: boolean;
};

/** 헤더 버전 뱃지 — 도입 기관이 자체 릴리스마다 올린다. */
export const APP_VERSION = "V1.0";

/** 업데이트 히스토리 하단 고정 표기. LICENSE 와 같은 문구를 유지한다. */
const SERVICE_PUBLISHER =
  "서비스 개발 및 배포자 : 서초구청(홍성민 주무관, irize@seocho.go.kr)";

const CHANGELOG: ChangelogEntry[] = [
  {
    version: APP_VERSION,
    date: "2026.10.",
    title: "AI Agent Office 공개판",
    items: [
      "프로바이더 4종(Claude Code, Codex, Antigravity, OpenCode) 캐릭터 오피스",
      "MCP 업무 도구 5종(법령·문서·공공데이터·통계·엑셀)",
      "자체 회원가입·승인·부서 관리, 비밀번호 정책·잠금",
      "상용 프론티어 AI 하네스 연동. 상용 프로바이더는 권장 모델, OpenCode는 로컬 서버 LLM",
      "대화는 본인 이력으로 저장. 관리자는 대화를 열람할 수 없음",
      "운영센터: 장애, 이용성과, 사용량 한도, 감사 로그",
    ],
    current: true,
  },
];

type ChangelogModalProps = {
  open: boolean;
  onClose: () => void;
};

export function ChangelogModal({ open, onClose }: ChangelogModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div className="modal-overlay" role="presentation" onClick={onClose}>
      <div
        className="modal-card changelog-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="changelog-title"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="changelog-modal-head">
          <h2 id="changelog-title" className="modal-title">
            업데이트 히스토리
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
        <ol className="changelog-list">
          {CHANGELOG.map((entry) => (
            <li
              key={entry.version}
              className={`changelog-item${entry.current ? " is-current" : ""}`}
            >
              <div className="changelog-item-meta">
                <span className="changelog-version">{entry.version}</span>
                <time className="changelog-date">{entry.date}</time>
                {entry.current ? (
                  <span className="changelog-current-badge">현재</span>
                ) : null}
              </div>
              <h3 className="changelog-item-title">{entry.title}</h3>
              <ul>
                {entry.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
        <footer className="changelog-publisher">{SERVICE_PUBLISHER}</footer>
      </div>
    </div>,
    document.body
  );
}
