import { useState } from "react";
import { IconDownload } from "./ChatIcons";
import { downloadFileById } from "./downloadFile";
import { FilePreviewModal } from "./FilePreviewModal";
import { isPreviewableFile } from "./filePreview";
import type { ParsedFileAttachment } from "./messageFiles";

type FileAttachmentProps = {
  file: ParsedFileAttachment;
};

export function FileAttachment({ file }: FileAttachmentProps) {
  const [loading, setLoading] = useState(false);
  const [downloadError, setDownloadError] = useState("");
  const [previewOpen, setPreviewOpen] = useState(false);
  const previewable = isPreviewableFile(file.filename);

  const handleDownload = async () => {
    setLoading(true);
    setDownloadError("");
    const result = await downloadFileById(file.fileId, file.filename);
    if (!result.ok) {
      setDownloadError(result.message);
    }
    setLoading(false);
  };

  const sizeLabel =
    file.size != null && file.size > 0
      ? `${(file.size / 1024).toFixed(file.size >= 10240 ? 0 : 1)} KB`
      : null;

  if (previewable) {
    return (
      <>
        <FilePreviewModal
          open={previewOpen}
          file={file}
          onClose={() => setPreviewOpen(false)}
        />
        <div className="file-attachment file-attachment--previewable">
          <button
            type="button"
            className="file-attachment-open"
            onClick={() => setPreviewOpen(true)}
            title="미리보기"
          >
            <span className="file-attachment-icon" aria-hidden>
              📄
            </span>
            <span className="file-attachment-body">
              <span className="file-attachment-name">{file.filename}</span>
              {sizeLabel && (
                <span className="file-attachment-meta">{sizeLabel}</span>
              )}
              <span className="file-attachment-hint">클릭하여 미리보기</span>
            </span>
          </button>
          <button
            type="button"
            className="file-attachment-download-btn"
            disabled={loading}
            title="다운로드"
            aria-label="다운로드"
            onClick={(e) => {
              e.stopPropagation();
              void handleDownload();
            }}
          >
            <IconDownload size={18} />
          </button>
        </div>
        {downloadError && (
          <span className="file-attachment-meta" role="alert">
            {downloadError}
          </span>
        )}
      </>
    );
  }

  return (
    <>
    <button
      type="button"
      className="file-attachment"
      onClick={() => void handleDownload()}
      disabled={loading}
      title="클릭하여 다운로드"
    >
      <span className="file-attachment-icon" aria-hidden>
        📄
      </span>
      <span className="file-attachment-body">
        <span className="file-attachment-name">{file.filename}</span>
        {sizeLabel && (
          <span className="file-attachment-meta">{sizeLabel}</span>
        )}
      </span>
      <span className="file-attachment-dl" aria-hidden>
        <IconDownload />
      </span>
    </button>
    {downloadError && (
      <span className="file-attachment-meta" role="alert">
        {downloadError}
      </span>
    )}
    </>
  );
}
