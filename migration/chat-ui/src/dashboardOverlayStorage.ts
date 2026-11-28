/** 대시보드 WebM 4개 슬롯 로컬 설정 (브라우저별). */

import {
  DASHBOARD_LAYOUT_LOCKED,
  cloneFixedDashboardOverlays,
} from "./dashboardFixedLayout";

export type DashboardWebmOverlay = {
  /** 비디오 URL (예: /dashboard/clip1.webm) */
  src: string;
  /** 대시보드 스테이지 기준 픽셀 */
  x: number;
  y: number;
  width: number;
  height: number;
  /** 0 상단 … 3 하단 레이어링 */
  zIndex: number;
};

/** v2: 잠금 해제 시 브라우저별 레이아웃 저장용 */
const STORAGE_KEY = "aioffice_dashboard_webm_slots_v2";
const COUNT = 4;

function clampZ(value: unknown, fallback: number): number {
  const n =
    typeof value === "number" && Number.isFinite(value)
      ? Math.round(value)
      : fallback;
  return Math.min(COUNT - 1, Math.max(0, n));
}

/** 고정 레이와 동일 초기값 (잠금 해제 시 LS 머지 기준). */
export function defaultDashboardOverlays(): DashboardWebmOverlay[] {
  return cloneFixedDashboardOverlays();
}

export function loadDashboardOverlays(): DashboardWebmOverlay[] {
  if (DASHBOARD_LAYOUT_LOCKED) {
    return cloneFixedDashboardOverlays();
  }

  const base = cloneFixedDashboardOverlays();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.length !== COUNT) return base;
    return parsed.map((row, idx) => {
      const r = row as Record<string, unknown>;
      const d = base[idx];
      return {
        src: typeof r.src === "string" ? r.src : d.src,
        x: typeof r.x === "number" ? r.x : d.x,
        y: typeof r.y === "number" ? r.y : d.y,
        width:
          typeof r.width === "number" && r.width > 0 ? r.width : d.width,
        height:
          typeof r.height === "number" && r.height > 0 ? r.height : d.height,
        zIndex: clampZ(r.zIndex, idx),
      };
    });
  } catch {
    return base;
  }
}

export function saveDashboardOverlays(slots: DashboardWebmOverlay[]): void {
  if (DASHBOARD_LAYOUT_LOCKED) {
    return;
  }
  const normalized = slots.map((s, idx) => ({
    ...s,
    zIndex: clampZ(s.zIndex, idx),
  }));
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    /* 저장 실패 무시 */
  }
}
