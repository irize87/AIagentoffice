/** 채팅 패널의 좌측 가로 크기 조절 핸들.
 *
 * - 좌측 경계를 드래그하면 채팅 패널이 더 넓게(왼쪽 방향으로 확장)된다.
 * - `minWidth` / `maxWidth` 범위로 클램프.
 * - 마우스/터치 모두 지원.
 * - 더블클릭하면 최소 너비로 복귀.
 * - 드래그 중에는 `<body>` 에 `chat-panel-resizing` 클래스를 부여해 전역 커서/선택 방지.
 *
 * 너비 영속화(localStorage) 는 상위(App)에서 담당.
 */

import { useCallback, useEffect, useRef, useState } from "react";

type ChatPanelResizerProps = {
  /** 현재 너비(px). */
  width: number;
  /** 허용 최소 너비. */
  minWidth: number;
  /** 허용 최대 너비(viewport 의존 — 상위에서 동적으로 산출). */
  maxWidth: number;
  /** 드래그 중 너비 변경 콜백. */
  onChange: (next: number) => void;
  /** 드래그 종료 콜백(영속화 트리거용, 선택). */
  onCommit?: (next: number) => void;
};

export function ChatPanelResizer({
  width,
  minWidth,
  maxWidth,
  onChange,
  onCommit,
}: ChatPanelResizerProps) {
  const [dragging, setDragging] = useState(false);
  /** 드래그 시작 시점의 마우스/터치 X 좌표와 패널 너비를 보관. */
  const startRef = useRef({ x: 0, w: 0 });
  /** 드래그 중 onChange 로 흘려보낸 최신 너비(클램프 후) — 종료 시 commit 에 사용. */
  const latestWidthRef = useRef(width);

  useEffect(() => {
    latestWidthRef.current = width;
  }, [width]);

  const handleMove = useCallback(
    (clientX: number) => {
      const dx = clientX - startRef.current.x;
      // 핸들은 패널 왼쪽에 위치 — 왼쪽으로 끌면 너비 증가 (dx 음수 → 증가).
      const next = startRef.current.w - dx;
      const clamped = Math.min(maxWidth, Math.max(minWidth, next));
      latestWidthRef.current = clamped;
      onChange(clamped);
    },
    [minWidth, maxWidth, onChange],
  );

  useEffect(() => {
    if (!dragging) return;

    const onMouseMove = (e: MouseEvent) => {
      e.preventDefault();
      handleMove(e.clientX);
    };
    const onTouchMove = (e: TouchEvent) => {
      const t = e.touches[0];
      if (!t) return;
      handleMove(t.clientX);
    };
    const onUp = () => {
      setDragging(false);
      onCommit?.(latestWidthRef.current);
    };

    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseup", onUp);
    document.addEventListener("touchmove", onTouchMove, { passive: true });
    document.addEventListener("touchend", onUp);
    document.addEventListener("touchcancel", onUp);
    document.body.classList.add("chat-panel-resizing");

    return () => {
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", onUp);
      document.removeEventListener("touchmove", onTouchMove);
      document.removeEventListener("touchend", onUp);
      document.removeEventListener("touchcancel", onUp);
      document.body.classList.remove("chat-panel-resizing");
    };
  }, [dragging, handleMove, onCommit]);

  /** 키보드 접근성: ←/→ 로 10px, Shift+←/→ 로 50px 조정. */
  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 50 : 10;
    let next = width;
    if (e.key === "ArrowLeft") next = width + step;
    else if (e.key === "ArrowRight") next = width - step;
    else if (e.key === "Home") next = maxWidth;
    else if (e.key === "End") next = minWidth;
    else return;
    e.preventDefault();
    const clamped = Math.min(maxWidth, Math.max(minWidth, next));
    onChange(clamped);
    onCommit?.(clamped);
  };

  return (
    <div
      className={`chat-panel-resizer${dragging ? " is-dragging" : ""}`}
      role="separator"
      aria-orientation="vertical"
      aria-label="채팅 패널 가로 크기 조절"
      aria-valuemin={minWidth}
      aria-valuemax={maxWidth}
      aria-valuenow={Math.round(width)}
      tabIndex={0}
      title="드래그하여 크기 조절 (더블클릭: 최소 크기로)"
      onMouseDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        startRef.current = { x: e.clientX, w: width };
        setDragging(true);
      }}
      onTouchStart={(e) => {
        const t = e.touches[0];
        if (!t) return;
        startRef.current = { x: t.clientX, w: width };
        setDragging(true);
      }}
      onDoubleClick={() => {
        onChange(minWidth);
        onCommit?.(minWidth);
      }}
      onKeyDown={handleKeyDown}
    >
      <span className="chat-panel-resizer-grip" aria-hidden="true" />
    </div>
  );
}
