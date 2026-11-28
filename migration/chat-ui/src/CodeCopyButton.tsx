import { useState } from "react";
import { IconCopy } from "./ChatIcons";
import { copyTextToClipboard } from "./copyToClipboard";

type CodeCopyButtonProps = {
  text: string;
  onCopied?: (message: string) => void;
  variant?: "block" | "inline";
};

export function CodeCopyButton({
  text,
  onCopied,
  variant = "block",
}: CodeCopyButtonProps) {
  const [busy, setBusy] = useState(false);

  const handleClick = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (busy || !text) return;
    setBusy(true);
    const ok = await copyTextToClipboard(text);
    onCopied?.(ok ? "복사되었습니다." : "복사에 실패했습니다.");
    setBusy(false);
  };

  return (
    <button
      type="button"
      className={`md-code-copy-btn md-code-copy-btn--${variant}`}
      title="코드 복사"
      aria-label="코드 복사"
      onClick={(e) => void handleClick(e)}
      disabled={busy}
    >
      <IconCopy size={variant === "inline" ? 14 : 16} />
    </button>
  );
}
