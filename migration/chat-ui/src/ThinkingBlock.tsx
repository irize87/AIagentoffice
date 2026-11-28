import { useState } from "react";
import { MessageContent } from "./MessageContent";

type ThinkingBlockProps = {
  thinking: string;
  onCopy?: (message: string) => void;
};

/** 추론 과정 — 기본 접힘, 펼치기 토글 */
export function ThinkingBlock({ thinking, onCopy }: ThinkingBlockProps) {
  const [open, setOpen] = useState(false);
  if (!thinking.trim()) return null;

  return (
    <div className="thinking-block">
      <button
        type="button"
        className="thinking-toggle"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        {open ? "추론 과정 숨기기" : "추론 과정 보기"}
      </button>
      {open ? (
        <div className="thinking-body">
          <MessageContent
            content={thinking}
            mode="plain"
            onCopy={onCopy}
          />
        </div>
      ) : null}
    </div>
  );
}
