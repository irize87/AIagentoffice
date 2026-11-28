type ChatEmptyStateProps = {
  onStart: () => void;
  disabled?: boolean;
};

export function ChatEmptyState({ onStart, disabled }: ChatEmptyStateProps) {
  return (
    <div className="chat-empty-state">
      <button
        type="button"
        className="chat-start-new-btn"
        disabled={disabled}
        onClick={onStart}
      >
        새 대화 시작하기
      </button>
    </div>
  );
}
