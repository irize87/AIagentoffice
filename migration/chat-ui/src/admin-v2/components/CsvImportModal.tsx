import { useState, type ReactNode } from "react";
import { downloadAdminFile } from "../adminApi";
import { AdminModal } from "./AdminModal";

type Props<T> = {
  title: string;
  description: ReactNode;
  templatePath: string;
  templateFilename: string;
  /** dryRun=true: 검증만, false: 실제 등록 */
  onUpload: (file: File, dryRun: boolean) => Promise<T>;
  renderResult: (result: T) => ReactNode;
  /** 검증 결과로 등록 가능 여부 (오류 없음·등록 대상 있음) */
  canApply: (result: T) => boolean;
  onApplied: () => void;
  onClose: () => void;
};

/** CSV 일괄 등록: 양식 내려받기 → 파일 선택 → 검증(dry-run) → 등록 */
export function CsvImportModal<T>({
  title,
  description,
  templatePath,
  templateFilename,
  onUpload,
  renderResult,
  canApply,
  onApplied,
  onClose,
}: Props<T>) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<T | null>(null);
  const [applied, setApplied] = useState<T | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const run = async (dryRun: boolean) => {
    if (!file) {
      setError("CSV 파일을 선택하세요.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await onUpload(file, dryRun);
      if (dryRun) {
        setPreview(result);
      } else {
        setApplied(result);
        onApplied();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "처리 실패");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminModal title={title} onClose={onClose} wide>
      <div className="admin-v2-import">
        <div className="admin-v2-page-desc">{description}</div>
        <div className="admin-v2-toolbar admin-v2-import-toolbar">
          <button
            type="button"
            className="btn-secondary admin-v2-btn-sm"
            onClick={() =>
              void downloadAdminFile(templatePath, templateFilename).catch((e) =>
                setError(e instanceof Error ? e.message : "양식 다운로드 실패")
              )
            }
          >
            CSV 양식 내려받기
          </button>
          <input
            type="file"
            accept=".csv,text/csv"
            className="admin-v2-file-input"
            disabled={busy || applied !== null}
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              setPreview(null);
              setError("");
            }}
          />
        </div>
        {error && <p className="error-text">{error}</p>}
        {applied !== null ? (
          <>
            <p className="admin-v2-success-text">등록을 마쳤습니다.</p>
            {renderResult(applied)}
          </>
        ) : (
          preview !== null && renderResult(preview)
        )}
        <div className="modal-actions">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>
            닫기
          </button>
          {applied === null && (
            <button
              type="button"
              className="btn-secondary"
              disabled={busy || !file}
              onClick={() => void run(true)}
            >
              {busy && preview === null ? "검증 중…" : "검증"}
            </button>
          )}
          {applied === null && preview !== null && canApply(preview) && (
            <button
              type="button"
              className="btn-primary"
              disabled={busy}
              onClick={() => void run(false)}
            >
              {busy ? "등록 중…" : "등록"}
            </button>
          )}
        </div>
      </div>
    </AdminModal>
  );
}

/** 검증 결과의 오류·건너뜀 목록 */
export function ImportIssueList({
  title,
  issues,
  tone,
}: {
  title: string;
  issues: { line: number; user_id?: string; dept_id?: string; message: string }[];
  tone: "error" | "info";
}) {
  if (issues.length === 0) return null;
  return (
    <div className={`admin-v2-import-issues admin-v2-import-issues--${tone}`}>
      <strong>
        {tone === "error" ? "✖ " : "ℹ "}
        {title} ({issues.length}건)
      </strong>
      <ul>
        {issues.slice(0, 50).map((it, idx) => (
          <li key={`${it.line}-${idx}`}>
            {it.line > 0 ? `${it.line}행` : "파일"}
            {it.user_id || it.dept_id ? ` [${it.user_id || it.dept_id}]` : ""}: {it.message}
          </li>
        ))}
        {issues.length > 50 && <li>… 외 {issues.length - 50}건</li>}
      </ul>
    </div>
  );
}
