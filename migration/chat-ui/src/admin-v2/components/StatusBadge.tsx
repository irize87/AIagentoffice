type Props = { status: string; label?: string };

const LABELS: Record<string, string> = {
  healthy: "정상",
  warning: "경고",
  critical: "장애",
  unmonitored: "미설정",
  unknown: "미연결",
  idle: "대기",
  maintenance: "점검",
  success: "성공",
  failed: "실패",
  cancelled: "중단",
  running: "실행 중",
  open: "미확인",
  acknowledged: "확인",
  investigating: "조사 중",
  resolved: "해결",
  connected: "연결",
  disconnected: "끊김",
  busy: "처리 중",
  queued: "대기열",
  offline: "오프라인",
};

export function StatusBadge({ status, label }: Props) {
  const text = label || LABELS[status] || status;
  return (
    <span className={`admin-v2-badge admin-v2-badge--${status}`} title={status}>
      {text}
    </span>
  );
}
