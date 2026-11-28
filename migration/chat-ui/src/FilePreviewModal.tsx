import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { IconClose, IconDownload } from "./ChatIcons";
import { downloadFileById, fetchFileBlob, fetchFileText } from "./downloadFile";
import { getPreviewKind, type PreviewKind } from "./filePreview";
import { MessageContent } from "./MessageContent";
import type { ParsedFileAttachment } from "./messageFiles";

type FilePreviewModalProps = {
  open: boolean;
  file: ParsedFileAttachment;
  onClose: () => void;
};

export function FilePreviewModal({ open, file, onClose }: FilePreviewModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [text, setText] = useState("");
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const kind: PreviewKind | null = getPreviewKind(file.filename);

  useEffect(() => {
    if (!open || !kind) {
      return;
    }
    setError("");
    setText("");
    setImageUrl(null);
    setLoading(true);
    if (kind === "image") {
      void fetchFileBlob(file.fileId)
        .then((blob) => {
          const url = URL.createObjectURL(blob);
          setImageUrl(url);
        })
        .catch(() => setError("미리보기를 불러오지 못했습니다."))
        .finally(() => setLoading(false));
      return () => {
        setImageUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return null;
        });
      };
    }
    void fetchFileText(file.fileId)
      .then((body) => setText(body))
      .catch(() => setError("미리보기를 불러오지 못했습니다."))
      .finally(() => setLoading(false));
  }, [open, file.fileId, kind]);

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

  const handleDownload = async () => {
    setDownloading(true);
    const result = await downloadFileById(file.fileId, file.filename);
    if (!result.ok) {
      setError(result.message);
    }
    setDownloading(false);
  };

  if (!open || !kind) {
    return null;
  }

  return createPortal(
    <div
      className="modal-overlay file-preview-overlay"
      role="presentation"
      onClick={onClose}
    >
      <div
        className="file-preview-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="file-preview-title"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="file-preview-header">
          <h2 id="file-preview-title" className="file-preview-title">
            {file.filename}
          </h2>
          <div className="file-preview-header-actions">
            <button
              type="button"
              className="btn-secondary file-preview-download"
              disabled={downloading}
              onClick={() => void handleDownload()}
            >
              <IconDownload size={16} />
              다운로드
            </button>
            <button
              type="button"
              className="file-preview-close"
              aria-label="닫기"
              onClick={onClose}
            >
              <IconClose size={20} />
            </button>
          </div>
        </header>
        <div className="file-preview-body">
          {loading && <p className="file-preview-status">불러오는 중…</p>}
          {error && <p className="file-preview-error">{error}</p>}
          {!loading && !error && kind === "image" && imageUrl && (
            <div className="file-preview-image-wrap">
              <img
                src={imageUrl}
                alt={file.filename}
                className="file-preview-img"
              />
            </div>
          )}
          {!loading && !error && kind === "markdown" && (
            <div className="file-preview-md">
              <MessageContent content={text} mode="markdown" />
            </div>
          )}
          {!loading && !error && kind === "html" && (
            <iframe
              className="file-preview-iframe"
              title={file.filename}
              sandbox=""
              srcDoc={text}
            />
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
