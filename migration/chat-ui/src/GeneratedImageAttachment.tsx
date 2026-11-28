import { useEffect, useState } from "react";
import { IconDownload } from "./ChatIcons";
import { downloadFileById, fetchFileBlob } from "./downloadFile";
import { FilePreviewModal } from "./FilePreviewModal";
import type { ParsedFileAttachment } from "./messageFiles";

type GeneratedImageAttachmentProps = {
  file: ParsedFileAttachment;
};

export function GeneratedImageAttachment({ file }: GeneratedImageAttachmentProps) {
  const [thumbUrl, setThumbUrl] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [downloadError, setDownloadError] = useState("");

  useEffect(() => {
    let revoked: string | null = null;
    void fetchFileBlob(file.fileId)
      .then((blob) => {
        revoked = URL.createObjectURL(blob);
        setThumbUrl(revoked);
      })
      .catch(() => setThumbUrl(null));
    return () => {
      if (revoked) URL.revokeObjectURL(revoked);
    };
  }, [file.fileId]);

  const handleDownload = async () => {
    setLoading(true);
    setDownloadError("");
    const result = await downloadFileById(file.fileId, file.filename);
    if (!result.ok) {
      setDownloadError(result.message);
    }
    setLoading(false);
  };

  return (
    <>
      <FilePreviewModal
        open={previewOpen}
        file={file}
        onClose={() => setPreviewOpen(false)}
      />
      <div className="generated-image-attachment">
        <button
          type="button"
          className="generated-image-thumb-btn"
          onClick={() => setPreviewOpen(true)}
          title="클릭하여 크게 보기"
        >
          {thumbUrl ? (
            <img
              src={thumbUrl}
              alt={file.filename}
              className="generated-image-thumb"
            />
          ) : (
            <span className="generated-image-placeholder">🖼</span>
          )}
        </button>
        <div className="generated-image-meta">
          <span className="generated-image-name">{file.filename}</span>
          {downloadError && (
            <span className="file-attachment-meta" role="alert">
              {downloadError}
            </span>
          )}
          <button
            type="button"
            className="file-attachment-download-btn"
            disabled={loading}
            title="다운로드"
            aria-label="다운로드"
            onClick={() => void handleDownload()}
          >
            <IconDownload size={18} />
          </button>
        </div>
      </div>
    </>
  );
}
