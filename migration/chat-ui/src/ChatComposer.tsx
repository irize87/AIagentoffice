import { useCallback, useEffect, useRef, useState } from "react";
import { IconPlus, IconSend, IconStop } from "./ChatIcons";
import {
  createStagedLocalFile,
  formatStagedSize,
  MAX_UPLOAD_BYTES,
  revokeAllStagedPreviews,
  revokeStagedPreview,
  type StagedLocalFile,
} from "./stagedFiles";

export type ChatComposerHandle = {
  addStagedFiles: (files: FileList | File[]) => void;
  insertText: (text: string) => void;
};

type ChatComposerProps = {
  disabled?: boolean;
  sending?: boolean;
  isAiBusy: boolean;
  stopArmed: boolean;
  onSend: (text: string, files: File[]) => Promise<void>;
  onStopOnce: () => Promise<void>;
  onStopAll: () => Promise<void>;
  onToast?: (msg: string) => void;
  attachFilesRef?: React.MutableRefObject<ChatComposerHandle | null>;
};

const MAX_STAGED = 10;

function StagedFileChip({
  item,
  onRemove,
}: {
  item: StagedLocalFile;
  onRemove: () => void;
}) {
  return (
    <div className="composer-staged-item" title={item.filename}>
      {item.previewUrl ? (
        <img src={item.previewUrl} alt={item.filename} className="composer-staged-thumb" />
      ) : (
        <span className="composer-staged-doc" aria-hidden>
          📄
        </span>
      )}
      <span className="composer-staged-name">{item.filename}</span>
      <span className="composer-staged-size">{formatStagedSize(item.size)}</span>
      <button
        type="button"
        className="composer-staged-remove"
        aria-label={`${item.filename} 제거`}
        onClick={onRemove}
      >
        ×
      </button>
    </div>
  );
}

export function ChatComposer({
  disabled,
  sending,
  isAiBusy,
  stopArmed,
  onSend,
  onStopOnce,
  onStopAll,
  onToast,
  attachFilesRef,
}: ChatComposerProps) {
  const [input, setInput] = useState("");
  const [staged, setStaged] = useState<StagedLocalFile[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const stagedRef = useRef(staged);

  stagedRef.current = staged;

  const addStagedFiles = useCallback(
    (files: FileList | File[]) => {
      if (disabled || sending || isAiBusy) {
        return;
      }
      const list = Array.from(files);
      if (list.length === 0) {
        return;
      }
      const maxMb = MAX_UPLOAD_BYTES / (1024 * 1024);
      const oversized = list.filter((file) => file.size > MAX_UPLOAD_BYTES);
      if (oversized.length > 0) {
        onToast?.(`파일당 최대 ${maxMb}MB까지 업로드할 수 있습니다.`);
        return;
      }
      const remaining = MAX_STAGED - stagedRef.current.length;
      if (remaining <= 0) {
        onToast?.(`첨부 파일은 최대 ${MAX_STAGED}개까지 추가할 수 있습니다.`);
        return;
      }
      if (list.length > remaining) {
        onToast?.(`첨부 파일은 최대 ${MAX_STAGED}개까지 추가할 수 있습니다.`);
      }
      const batch = list.slice(0, remaining).map(createStagedLocalFile);
      setStaged((prev) => [...prev, ...batch]);
    },
    [disabled, sending, isAiBusy, onToast]
  );

  const insertText = useCallback((text: string) => {
    const next = text.trim();
    if (!next) return;
    setInput((prev) => (prev.trim() ? `${prev.replace(/\s+$/, "")}\n${next}` : next));
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (!el) return;
      el.focus();
      const pos = el.value.length;
      el.setSelectionRange(pos, pos);
    });
  }, []);

  useEffect(() => {
    if (!attachFilesRef) {
      return;
    }
    attachFilesRef.current = { addStagedFiles, insertText };
    return () => {
      attachFilesRef.current = null;
    };
  }, [attachFilesRef, addStagedFiles, insertText]);

  useEffect(() => {
    return () => {
      revokeAllStagedPreviews(stagedRef.current);
    };
  }, []);

  const removeStaged = (localId: string) => {
    setStaged((prev) => {
      const item = prev.find((s) => s.localId === localId);
      if (item) {
        revokeStagedPreview(item);
      }
      return prev.filter((s) => s.localId !== localId);
    });
  };

  const canSend = !isAiBusy && (input.trim().length > 0 || staged.length > 0) && !sending;

  const handleAction = async () => {
    if (isAiBusy) {
      if (!stopArmed) {
        await onStopOnce();
      } else {
        await onStopAll();
      }
      return;
    }
    if (!canSend || disabled) {
      return;
    }
    const text = input.trim();
    const files = staged.map((s) => s.file);
    await onSend(text, files);
    setInput("");
    revokeAllStagedPreviews(staged);
    setStaged([]);
  };

  return (
    <footer className="chat-footer chat-composer-footer">
      {staged.length > 0 && (
        <div className="composer-staged-refs" aria-label="전송 대기 첨부 파일">
          {staged.map((item) => (
            <StagedFileChip
              key={item.localId}
              item={item}
              onRemove={() => removeStaged(item.localId)}
            />
          ))}
        </div>
      )}
      <div className="composer">
        <input
          ref={fileInputRef}
          type="file"
          className="composer-file-hidden"
          multiple
          onChange={(e) => {
            if (e.target.files) {
              addStagedFiles(e.target.files);
            }
            e.target.value = "";
          }}
        />
        <div className="composer-box">
          <div className="composer-input-wrap">
            {!input.trim() && staged.length === 0 && (
              <div className="composer-hint" aria-hidden="true">
                <span className="composer-hint-title">AI AGENT에게 요청하기</span>
                <span className="composer-hint-sub">
                  (파일 드래그·드롭 · Enter 전송 / Shift + Enter 줄바꿈)
                </span>
              </div>
            )}
            <textarea
              ref={inputRef}
              className="composer-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void handleAction();
                }
              }}
              disabled={disabled || sending}
              aria-label="AI AGENT에게 요청하기"
              rows={1}
            />
          </div>
          <div className="composer-actions">
            <button
              type="button"
              className="composer-attach"
              title="파일 첨부"
              aria-label="파일 첨부"
              disabled={disabled || sending || isAiBusy || staged.length >= MAX_STAGED}
              onClick={() => fileInputRef.current?.click()}
            >
              <IconPlus />
            </button>
            <button
              type="button"
              className={`composer-send${isAiBusy ? " is-stop" : ""}`}
              title={
                isAiBusy
                  ? stopArmed
                    ? "전체 중지 (/stopall)"
                    : "중지 (/stop)"
                  : "전송"
              }
              aria-label={isAiBusy ? "중지" : "전송"}
              disabled={!isAiBusy && !canSend}
              onClick={() => void handleAction()}
            >
              {isAiBusy ? <IconStop /> : <IconSend />}
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
