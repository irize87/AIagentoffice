/**
 * 대시보드 WebM 레이아웃 고정용 설정.
 *
 * `DASHBOARD_LAYOUT_LOCKED === true` 이면:
 * - 브라우저 localStorage 는 읽지도/쓰지도 않음 (전 사용자 동일 화면).
 * - 드래그·관리 모드 UI 비활성.
 *
 * 위치를 바꾼 뒤 여기에 반영하려면:
 * 1) 잠시 `DASHBOARD_LAYOUT_LOCKED` 를 false 로 두고 배치한 뒤,
 * 2) DevTools → Application → localStorage → `aioffice_dashboard_webm_slots_v2` 값을 복사해
 *    아래 `FIXED_DASHBOARD_OVERLAYS` 배열에 붙여 넣거나,
 * 3) 수치만 직접 수정한 다음 `true` 로 되돌리고 빌드·배포.
 */
import type { DashboardWebmOverlay } from "./dashboardOverlayStorage";

/** true: 아래 고정 배열만 사용, 사용자·관리자 UI로 위치 변경 불가 (코드 배포로만 변경). */
export const DASHBOARD_LAYOUT_LOCKED = true;

/** 배포 기준 최종 레이아웃 (src, x, y, width, height, zIndex). */
export const FIXED_DASHBOARD_OVERLAYS: DashboardWebmOverlay[] = [
  {
    src: "/webm/red/idle_stand.webm",
    x: 259,
    y: 108,
    width: 220,
    height: 220,
    zIndex: 0,
  },
  {
    src: "/webm/blue/idle_stand.webm",
    x: 1129,
    y: 92,
    width: 220,
    height: 220,
    zIndex: 1,
  },
  {
    src: "/webm/purple/idle_stand.webm",
    x: 111,
    y: 447,
    width: 220,
    height: 220,
    zIndex: 2,
  },
  {
    src: "/webm/orange/idle_stand.webm",
    x: 1222,
    y: 481,
    width: 220,
    height: 220,
    zIndex: 3,
  },
];

export function cloneFixedDashboardOverlays(): DashboardWebmOverlay[] {
  return FIXED_DASHBOARD_OVERLAYS.map((s) => ({ ...s }));
}
