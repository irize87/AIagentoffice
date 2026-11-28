import { ReactNode } from "react";

type Props = {
  title: string;
  value: ReactNode;
  hint?: string;
};

export function MetricCard({ title, value, hint }: Props) {
  return (
    <div className="admin-v2-metric">
      <div className="admin-v2-metric-title">{title}</div>
      <div className="admin-v2-metric-value">{value}</div>
      {hint && <div className="admin-v2-metric-hint">{hint}</div>}
    </div>
  );
}
