import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, LayoutGrid, Settings } from "lucide-react";
import { displayAgentName } from "./agentDisplay";
import type { Agent } from "./api";
import { CharacterPlayer } from "./CharacterPlayer";
import {
  ALL_TEST_ANIMS,
  CharacterColor,
  CharacterState,
  SLOT_COLORS,
  characterAssetUrl,
  colorForAgent,
  parseColorFromSrc,
} from "./characterAssets";
import { CharacterStatCard } from "./CharacterStatCard";
import { profileForCharacterSlot } from "./providerProfile";
import {
  type DashboardWebmOverlay,
  loadDashboardOverlays,
  saveDashboardOverlays,
} from "./dashboardOverlayStorage";
import { DASHBOARD_LAYOUT_LOCKED } from "./dashboardFixedLayout";
import { publicAssetUrl } from "./publicAssetUrl";
import { SystemStatusBar } from "./SystemStatusBar";
import { useCharacterStates } from "./useCharacterStates";

/**
 * 대시보드 캔버스 고정 크기 (배경 이미지 원본과 동일).
 * - 모든 캐릭터 좌표(FIXED_DASHBOARD_OVERLAYS)는 이 캔버스 좌표계 기준 px.
 * - stage 가용 영역에 맞춰 등비례(contain) scale 되므로,
 *   브라우저/창 크기와 무관하게 배경과 캐릭터의 상대 위치가 항상 동일.
 */
export const DASHBOARD_CANVAS_WIDTH = 1640;
export const DASHBOARD_CANVAS_HEIGHT = 959;

/** blob 미리보기는 저장하지 않으므로 원래 문자열 유지 */
function overlaysForPersist(
  slots: DashboardWebmOverlay[],
  prevPersistedSrc: readonly string[],
): DashboardWebmOverlay[] {
  return slots.map((s, idx) =>
    typeof s.src === "string" && s.src.startsWith("blob:")
      ? { ...s, src: prevPersistedSrc[idx] ?? "" }
      : { ...s },
  );
}

const SLOT_IDS = [0, 1, 2, 3] as const;
const DEBOUNCE_MS = 400;

/** 관리자 테스트 드롭다운: 색상별 캐릭터 이름. */
const ADMIN_TEST_COLOR_LABEL: Record<CharacterColor, string> = {
  red: "세이지",
  blue: "스파크",
  purple: "프리즘",
  orange: "루나",
};

/** 관리자 테스트 드롭다운: state 그룹 라벨(<optgroup label>). */
const ADMIN_TEST_STATE_LABEL: Record<CharacterState, string> = {
  idle: "idle",
  working: "working",
  busy_queue: "busy_queue",
  unavailable: "unavailable",
};

/** 애니메이션 옵션 value 직렬화 (`state:variant` 형식, "auto" 는 해제). */
type AdminTestAnimValue = "auto" | string;

/** 관리자 테스트 패널 펼침 상태 영속화 키. */
const ADMIN_TEST_PANEL_OPEN_KEY = "aioffice.adminTestPanelOpen";

function serializeAnim(state: CharacterState, variant: string): string {
  return `${state}:${variant}`;
}

function parseAnim(value: string): { state: CharacterState; variant: string } | null {
  if (!value || value === "auto") return null;
  const [state, variant] = value.split(":");
  if (!state || !variant) return null;
  return { state: state as CharacterState, variant };
}

type OfficeDashboardProps = {
  /** 관리자 권한 여부 (loginUserId 기반 판별 결과). true 면 편집/테스트 UI 노출. */
  layoutAdmin: boolean;
  /** 워커 일람 (sort_order 순). 슬롯→agent_id 매핑에 사용. */
  agents?: readonly Agent[];
  /** 사용자가 막 프롬프트를 보낸 agent_id 집합 — working override. */
  localWorkingAgentIds?: ReadonlySet<string>;
  /** 캐릭터 애니메이션 활성화 (서버 폴링 포함). 미로그인 시 false. */
  charactersEnabled?: boolean;
  /** 캐릭터 클릭 시 호출 — 채팅 상단 드롭다운에서 해당 agent 선택. */
  onSelectAgent?: (agentId: string) => void;
};

export function OfficeDashboard({
  layoutAdmin,
  agents,
  localWorkingAgentIds,
  charactersEnabled = true,
  onSelectAgent,
}: OfficeDashboardProps) {
  const initial = loadDashboardOverlays();
  const [layoutMode, setLayoutMode] = useState(false);
  const [activeSlot, setActiveSlot] = useState(0);
  const [slots, setSlots] = useState<DashboardWebmOverlay[]>(initial);
  /** 현재 hover 중이거나 focus를 가진 슬롯 — 스탯창 표시 대상. */
  const [hoverSlot, setHoverSlot] = useState<number | null>(null);
  const hoverHideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  /** 관리자 테스트: 특정 색상의 캐릭터에 특정 애니메이션을 강제 재생.
   *  - `animValue === "auto"` 이면 override 비활성 (정상 자동 모드).
   *  - 본 상태는 관리자 브라우저 내부에서만 사용되며 서버/일반 사용자에게는 영향 없음. */
  const [adminTestColor, setAdminTestColor] = useState<CharacterColor>("red");
  const [adminTestAnim, setAdminTestAnim] = useState<AdminTestAnimValue>("auto");

  /** 관리자 테스트 패널 펼침 여부 (기본: 접힘). localStorage 영속화. */
  const [adminTestPanelOpen, setAdminTestPanelOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem(ADMIN_TEST_PANEL_OPEN_KEY) === "true";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(ADMIN_TEST_PANEL_OPEN_KEY, String(adminTestPanelOpen));
    } catch {
      /* localStorage 차단 환경 무시 */
    }
  }, [adminTestPanelOpen]);

  /** 현재 활성 override (animValue === "auto" 이면 null). */
  const adminOverride = useMemo(() => parseAnim(adminTestAnim), [adminTestAnim]);

  const slotsRef = useRef(slots);
  slotsRef.current = slots;

  const persistedSrcRef = useRef<string[]>(initial.map((s) => s.src));

  /** blob revoke 추적 */
  const blobOwnedRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const owned = blobOwnedRef.current;
    return () => {
      owned.forEach((u) => URL.revokeObjectURL(u));
      owned.clear();
    };
  }, []);

  const persistTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const schedulePersist = useCallback((next: DashboardWebmOverlay[]) => {
    if (persistTimer.current) clearTimeout(persistTimer.current);
    persistTimer.current = window.setTimeout(() => {
      const safe = overlaysForPersist(next, persistedSrcRef.current);
      saveDashboardOverlays(safe);
      persistedSrcRef.current = safe.map((s) => s.src);
      persistTimer.current = null;
    }, DEBOUNCE_MS);
  }, []);

  useEffect(() => {
    if (DASHBOARD_LAYOUT_LOCKED) setLayoutMode(false);
  }, []);

  useEffect(
    () => () => {
      if (hoverHideTimer.current) {
        clearTimeout(hoverHideTimer.current);
        hoverHideTimer.current = null;
      }
    },
    [],
  );

  useEffect(() => {
    if (DASHBOARD_LAYOUT_LOCKED) return;
    schedulePersist(slots);
    return () => {
      if (persistTimer.current) clearTimeout(persistTimer.current);
    };
  }, [slots, schedulePersist]);

  const dragRef = useRef<{
    slotIdx: number;
    kind: "move" | "resize";
    startX: number;
    startY: number;
    orig: DashboardWebmOverlay;
    maxW: number;
    maxH: number;
  } | null>(null);

  /** beginDrag 이후 실제로 임계값 이상 이동했는지. 클릭 이벤트와 드래그 종료를 구분. */
  const wasDraggingRef = useRef(false);
  /** 클릭 임계 (px). */
  const CLICK_DRAG_THRESHOLD = 4;

  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLDivElement | null>(null);

  /**
   * 캔버스(1640x959)를 stage에 contain-fit 시키기 위한 배율.
   * - ResizeObserver로 stage 크기 변경 감지.
   * - 드래그 dx/dy를 캔버스 좌표계로 환산할 때도 사용 (dx / scale).
   */
  const [canvasScale, setCanvasScale] = useState(1);
  const canvasScaleRef = useRef(1);
  useEffect(() => {
    canvasScaleRef.current = canvasScale;
  }, [canvasScale]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const recalc = () => {
      const sw = stage.clientWidth;
      const sh = stage.clientHeight;
      if (sw <= 0 || sh <= 0) return;
      const s = Math.min(
        sw / DASHBOARD_CANVAS_WIDTH,
        sh / DASHBOARD_CANVAS_HEIGHT,
      );
      setCanvasScale(s > 0 ? s : 1);
    };
    recalc();
    const ro = new ResizeObserver(recalc);
    ro.observe(stage);
    return () => ro.disconnect();
  }, []);

  /** 낮은 z 먼저 그려서 높은 z가 위로 올라옴 */
  const sortedIndices = useMemo(() => {
    const arr = [...SLOT_IDS];
    arr.sort((a, b) => slots[a].zIndex - slots[b].zIndex);
    return arr;
  }, [slots]);

  /** 슬롯 인덱스(0..3) → color (src에서 추출, 실패 시 SLOT_COLORS 기본). */
  const slotColors = useMemo<CharacterColor[]>(
    () =>
      SLOT_IDS.map(
        (i) => parseColorFromSrc(slots[i].src) ?? SLOT_COLORS[i],
      ),
    [slots],
  );

  /** 슬롯 인덱스 → agent_id (agents 배열 기준). */
  const slotAgentIds = useMemo<(string | null)[]>(() => {
    const map: (string | null)[] = [null, null, null, null];
    if (!agents || agents.length === 0) return map;
    const used = new Set<string>();
    agents.forEach((a, idx) => {
      const color = colorForAgent(a, idx);
      const slotIdx = SLOT_COLORS.indexOf(color);
      if (slotIdx >= 0 && map[slotIdx] === null) {
        map[slotIdx] = a.id;
        used.add(a.id);
      }
    });
    // 이름 매칭 실패한 agent가 있으면 빈 슬롯에 순차 배치
    agents.forEach((a, idx) => {
      if (used.has(a.id)) return;
      for (let s = 0; s < map.length; s++) {
        if (map[s] === null) {
          map[s] = a.id;
          used.add(a.id);
          break;
        }
      }
      void idx;
    });
    return map;
  }, [agents]);

  const { stateByAgent, modelScores } = useCharacterStates({
    enabled: charactersEnabled,
    localWorkingAgentIds,
  });

  /** 슬롯 인덱스 → 현재 캐릭터 상태. 매핑 실패 시 'idle'. */
  const slotStates = useMemo<CharacterState[]>(
    () =>
      SLOT_IDS.map((i) => {
        const aid = slotAgentIds[i];
        if (!aid) return "idle";
        return stateByAgent.get(aid)?.state ?? "idle";
      }),
    [slotAgentIds, stateByAgent],
  );

  const updateSlot = useCallback((idx: number, patch: Partial<DashboardWebmOverlay>) => {
    setSlots((prev) =>
      prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)),
    );
  }, []);

  const onPointerMove = useCallback((e: PointerEvent) => {
    const ctx = dragRef.current;
    if (!ctx || !stageRef.current) return;
    // 화면 px → 캔버스 좌표계 px 환산 (캔버스가 scale 되어 있으므로 역수 적용).
    const scale = canvasScaleRef.current || 1;
    const dx = (e.clientX - ctx.startX) / scale;
    const dy = (e.clientY - ctx.startY) / scale;
    if (
      Math.abs(dx) > CLICK_DRAG_THRESHOLD ||
      Math.abs(dy) > CLICK_DRAG_THRESHOLD
    ) {
      wasDraggingRef.current = true;
    }
    if (ctx.kind === "move") {
      const nw = ctx.orig.width;
      const nh = ctx.orig.height;
      let nx = ctx.orig.x + dx;
      let ny = ctx.orig.y + dy;
      nx = Math.max(0, Math.min(nx, ctx.maxW - nw));
      ny = Math.max(0, Math.min(ny, ctx.maxH - nh));
      setSlots((prev) =>
        prev.map((s, i) =>
          i === ctx.slotIdx ? { ...s, x: Math.round(nx), y: Math.round(ny) } : s,
        ),
      );
    } else {
      let nw = ctx.orig.width + dx;
      let nh = ctx.orig.height + dy;
      nw = Math.max(80, Math.min(nw, ctx.maxW - ctx.orig.x));
      nh = Math.max(80, Math.min(nh, ctx.maxH - ctx.orig.y));
      setSlots((prev) =>
        prev.map((s, i) =>
          i === ctx.slotIdx
            ? { ...s, width: Math.round(nw), height: Math.round(nh) }
            : s,
        ),
      );
    }
  }, []);

  const endDrag = useCallback(() => {
    dragRef.current = null;
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", endDrag);
    window.removeEventListener("pointercancel", endDrag);
  }, [onPointerMove]);

  const beginDrag = (
    idx: number,
    kind: "move" | "resize",
    e: React.PointerEvent,
  ): void => {
    if (DASHBOARD_LAYOUT_LOCKED) return;
    if (!stageRef.current) return;
    /** 크기 조절·코너 리사이즈는 관리 모드에서만 */
    if (kind === "resize" && !layoutMode) return;
    e.preventDefault();
    e.stopPropagation();
    wasDraggingRef.current = false;
    const orig = slotsRef.current[idx];
    dragRef.current = {
      slotIdx: idx,
      kind,
      startX: e.clientX,
      startY: e.clientY,
      orig: { ...orig },
      // 좌표계는 1640x959 고정 캔버스 기준. 화면 크기와 무관.
      maxW: DASHBOARD_CANVAS_WIDTH,
      maxH: DASHBOARD_CANVAS_HEIGHT,
    };
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", endDrag);
    window.addEventListener("pointercancel", endDrag);
  };

  const handlePickFile = (idx: number, fileList: FileList | null): void => {
    const f = fileList?.[0];
    if (!f || !(f.type.startsWith("video/") || f.name.endsWith(".webm")))
      return;
    const prev = slots[idx]?.src ?? "";
    if (prev.startsWith("blob:")) {
      URL.revokeObjectURL(prev);
      blobOwnedRef.current.delete(prev);
    }
    const blobUrl = URL.createObjectURL(f);
    blobOwnedRef.current.add(blobUrl);
    updateSlot(idx, { src: blobUrl });
  };

  const cur = slots[activeSlot];

  return (
    <aside className="office-dashboard" aria-label="AI Office 대시보드">
      {layoutAdmin && !DASHBOARD_LAYOUT_LOCKED && (
        <div className="office-dashboard-toolbar">
          <button
            type="button"
            className={`office-dashboard-gear${layoutMode ? " is-active" : ""}`}
            title="대시보드 WebM 배치 관리 모드"
            aria-pressed={layoutMode}
            onClick={() => setLayoutMode((v) => !v)}
          >
            <Settings size={20} strokeWidth={2} aria-hidden />
            <span>{layoutMode ? "관리 종료" : "관리 모드"}</span>
          </button>
          {layoutMode && (
            <span className="office-dashboard-ip-hint">
              WebM 레이아웃 편집 (브라우저 저장)
            </span>
          )}
        </div>
      )}

      {layoutMode && layoutAdmin && !DASHBOARD_LAYOUT_LOCKED && (
        <div className="office-dashboard-edit-drawer">
          <div className="office-dashboard-edit-head">
            <LayoutGrid size={16} aria-hidden />
            <span>WebM 오버레이</span>
          </div>

          <div className="office-dashboard-slot-tabs">
            {SLOT_IDS.map((i) => (
              <button
                key={i}
                type="button"
                className={`office-dashboard-slot-tab${activeSlot === i ? " is-active" : ""}`}
                onClick={() => setActiveSlot(i)}
              >
                {i + 1}
              </button>
            ))}
          </div>

          <div className="office-dashboard-fields">
            <label className="office-dashboard-field">
              <span>경로 또는 URL</span>
              <input
                type="text"
                value={cur.src.startsWith("blob:") ? "(로컬 파일 미리보기)" : cur.src}
                placeholder="/webm/red/idle_stand.webm"
                disabled={cur.src.startsWith("blob:")}
                onChange={(e) =>
                  updateSlot(activeSlot, { src: e.target.value.trim() })
                }
              />
            </label>
            {cur.src.startsWith("blob:") ? (
              <button
                type="button"
                className="btn-secondary office-dashboard-blob-clear"
                onClick={() => {
                  const u = slots[activeSlot].src;
                  if (u.startsWith("blob:")) {
                    URL.revokeObjectURL(u);
                    blobOwnedRef.current.delete(u);
                  }
                  updateSlot(activeSlot, {
                    src: persistedSrcRef.current[activeSlot] ?? "",
                  });
                }}
              >
                미리보기 해제
              </button>
            ) : null}
            <label className="office-dashboard-field">
              <span>파일 선택 (미리보기)</span>
              <input
                type="file"
                accept="video/webm,.webm,video/mp4,.mp4"
                onChange={(e) =>
                  handlePickFile(activeSlot, e.target.files)
                }
              />
            </label>
            <label className="office-dashboard-field">
              <span>X (px)</span>
              <input
                type="number"
                value={Math.round(cur.x)}
                onChange={(e) =>
                  updateSlot(activeSlot, {
                    x: Number(e.target.value) || 0,
                  })
                }
              />
            </label>
            <label className="office-dashboard-field">
              <span>Y (px)</span>
              <input
                type="number"
                value={Math.round(cur.y)}
                onChange={(e) =>
                  updateSlot(activeSlot, {
                    y: Number(e.target.value) || 0,
                  })
                }
              />
            </label>
            <label className="office-dashboard-field">
              <span>가로 (px)</span>
              <input
                type="number"
                min={80}
                value={Math.round(cur.width)}
                onChange={(e) =>
                  updateSlot(activeSlot, {
                    width: Math.max(80, Number(e.target.value) || 160),
                  })
                }
              />
            </label>
            <label className="office-dashboard-field">
              <span>세로 (px)</span>
              <input
                type="number"
                min={80}
                value={Math.round(cur.height)}
                onChange={(e) =>
                  updateSlot(activeSlot, {
                    height: Math.max(80, Number(e.target.value) || 120),
                  })
                }
              />
            </label>
            <label className="office-dashboard-field">
              <span>레이어 (숫자가 클수록 위)</span>
              <select
                value={String(cur.zIndex)}
                onChange={(e) =>
                  updateSlot(activeSlot, {
                    zIndex: Number(e.target.value) as 0 | 1 | 2 | 3,
                  })
                }
              >
                <option value="0">0 (맨 아래)</option>
                <option value="1">1</option>
                <option value="2">2</option>
                <option value="3">3 (맨 위)</option>
              </select>
            </label>
          </div>
          <p className="office-dashboard-edit-note muted">
            레이아웃은 브라우저 localStorage에 저장됩니다. WebM은 채팅 UI의
            {" "}
            <code>public/webm/</code>
            {" "}
            에 두면 주소는
            {" "}
            <code>/webm/색상/idle_stand.webm</code>
            형식입니다. 알파 포함 WebM 권장.
          </p>
        </div>
      )}

      <div className="office-dashboard-stage" ref={stageRef}>
        {/* 관리자 전용 — 우상단 floating 애니메이션 테스트 드롭다운.
         *  관리자 브라우저에서만 노출되며, 선택된 색상의 캐릭터에 선택된 애니메이션을
         *  강제 재생. 서버나 일반 사용자에게는 영향 없음(클라이언트 상태). */}
        {layoutAdmin && !layoutMode && (
          <div
            className={`office-dashboard-admin-test${
              adminTestPanelOpen ? " is-open" : " is-collapsed"
            }`}
            role="group"
            aria-label="관리자 애니메이션 테스트"
          >
            <button
              type="button"
              className="office-dashboard-admin-test-toggle"
              aria-label={
                adminTestPanelOpen
                  ? "관리자 테스트 패널 닫기"
                  : "관리자 테스트 패널 열기"
              }
              aria-expanded={adminTestPanelOpen}
              title={
                adminTestPanelOpen
                  ? "패널 접기"
                  : "관리자 애니메이션 테스트 열기"
              }
              onClick={() => setAdminTestPanelOpen((v) => !v)}
            >
              {adminTestPanelOpen ? (
                <ChevronRight size={16} aria-hidden />
              ) : (
                <ChevronLeft size={16} aria-hidden />
              )}
            </button>
            <div
              className="office-dashboard-admin-test-body"
              aria-hidden={!adminTestPanelOpen}
            >
              <select
                className="office-dashboard-admin-test-select"
                aria-label="캐릭터"
                value={adminTestColor}
                tabIndex={adminTestPanelOpen ? 0 : -1}
                onChange={(e) =>
                  setAdminTestColor(e.target.value as CharacterColor)
                }
              >
                {SLOT_COLORS.map((c) => (
                  <option key={c} value={c}>
                    {ADMIN_TEST_COLOR_LABEL[c]}
                  </option>
                ))}
              </select>
              <select
                className="office-dashboard-admin-test-select"
                aria-label="애니메이션"
                value={adminTestAnim}
                tabIndex={adminTestPanelOpen ? 0 : -1}
                onChange={(e) =>
                  setAdminTestAnim(e.target.value as AdminTestAnimValue)
                }
              >
                <option value="auto">자동</option>
                {/* state 별 그룹화 — 같은 variant 가 다른 state 에 있을 때 구분 위함. */}
                {(["idle", "working", "unavailable"] as const).map(
                  (st) => {
                    const items = ALL_TEST_ANIMS.filter((a) => a.state === st);
                    if (items.length === 0) return null;
                    return (
                      <optgroup key={st} label={ADMIN_TEST_STATE_LABEL[st]}>
                        {items.map((a) => {
                          const v = serializeAnim(a.state, a.variant);
                          return (
                            <option key={v} value={v}>
                              {a.variant}
                            </option>
                          );
                        })}
                      </optgroup>
                    );
                  },
                )}
              </select>
              {adminOverride && (
                <button
                  type="button"
                  className="office-dashboard-admin-test-reset"
                  title="자동 모드로 복귀"
                  tabIndex={adminTestPanelOpen ? 0 : -1}
                  onClick={() => setAdminTestAnim("auto")}
                >
                  해제
                </button>
              )}
            </div>
          </div>
        )}
        <div
          className="office-dashboard-canvas"
          ref={canvasRef}
          style={{
            width: DASHBOARD_CANVAS_WIDTH,
            height: DASHBOARD_CANVAS_HEIGHT,
            transform: `translate(-50%, -50%) scale(${canvasScale})`,
          }}
        >
        {sortedIndices.map((idx) => {
          const s = slots[idx];
          if (!s.src.trim()) return null;
          const agentForSlot = slotAgentIds[idx]
            ? (agents ?? []).find((a) => a.id === slotAgentIds[idx]) ?? null
            : null;
          const canSelect =
            !layoutMode && !!agentForSlot && typeof onSelectAgent === "function";
          const slotTitle = layoutMode
            ? undefined
            : agentForSlot
              ? `${displayAgentName(agentForSlot.name)} · 클릭하여 선택`
              : DASHBOARD_LAYOUT_LOCKED
                ? undefined
                : "드래그하여 위치 이동 (이 PC·이 브라우저에 저장)";
          const color = slotColors[idx];
          const profile = profileForCharacterSlot(
            color,
            agentForSlot?.default_model,
            modelScores,
          );
          const agentMeta =
            agentForSlot && stateByAgent.get(agentForSlot.id);
          const showStatCard =
            !layoutMode && hoverSlot === idx && charactersEnabled;
          return (
            <div
              key={idx}
              className={`office-dashboard-video-wrap${layoutMode ? " is-editing" : DASHBOARD_LAYOUT_LOCKED ? " is-layout-fixed" : " is-user-drag"}${layoutMode && activeSlot === idx ? " is-slot-active" : ""}${canSelect ? " is-selectable" : ""}${showStatCard ? " is-stat-open" : ""}`}
              data-character-color={color}
              role={canSelect ? "button" : undefined}
              tabIndex={canSelect ? 0 : undefined}
              aria-label={
                canSelect && agentForSlot
                  ? `${displayAgentName(agentForSlot.name)} 선택`
                  : undefined
              }
              style={{
                left: s.x,
                top: s.y,
                width: s.width,
                height: s.height,
                zIndex: 30 + s.zIndex + (showStatCard ? 100 : 0),
              }}
              title={slotTitle}
              onClick={
                canSelect
                  ? (ev) => {
                      // 드래그 직후의 click 은 무시
                      if (wasDraggingRef.current) {
                        wasDraggingRef.current = false;
                        return;
                      }
                      if (agentForSlot && onSelectAgent) {
                        ev.stopPropagation();
                        onSelectAgent(agentForSlot.id);
                      }
                    }
                  : undefined
              }
              onKeyDown={
                canSelect
                  ? (ev) => {
                      if (ev.key === "Enter" || ev.key === " ") {
                        ev.preventDefault();
                        if (agentForSlot && onSelectAgent) {
                          onSelectAgent(agentForSlot.id);
                        }
                      }
                    }
                  : undefined
              }
              onPointerDown={
                layoutMode || DASHBOARD_LAYOUT_LOCKED
                  ? undefined
                  : (ev) => {
                      if (ev.button !== 0) return;
                      beginDrag(idx, "move", ev);
                    }
              }
              onMouseEnter={
                layoutMode
                  ? undefined
                  : () => {
                      if (hoverHideTimer.current) {
                        clearTimeout(hoverHideTimer.current);
                        hoverHideTimer.current = null;
                      }
                      setHoverSlot(idx);
                    }
              }
              onMouseLeave={
                layoutMode
                  ? undefined
                  : () => {
                      // 카드와 캐릭터 사이 12px gap 위로 마우스가 잠깐 지나갈 때 깜빡임 방지
                      if (hoverHideTimer.current) {
                        clearTimeout(hoverHideTimer.current);
                      }
                      hoverHideTimer.current = setTimeout(() => {
                        setHoverSlot((cur) => (cur === idx ? null : cur));
                        hoverHideTimer.current = null;
                      }, 120);
                    }
              }
              onFocus={
                layoutMode
                  ? undefined
                  : () => {
                      if (hoverHideTimer.current) {
                        clearTimeout(hoverHideTimer.current);
                        hoverHideTimer.current = null;
                      }
                      setHoverSlot(idx);
                    }
              }
              onBlur={
                layoutMode
                  ? undefined
                  : (ev) => {
                      if (
                        ev.currentTarget.contains(
                          ev.relatedTarget as Node | null,
                        )
                      ) {
                        return;
                      }
                      setHoverSlot((cur) => (cur === idx ? null : cur));
                    }
              }
            >
              {layoutMode ? (
                <button
                  type="button"
                  className="office-dashboard-video-select-hit"
                  title={`슬롯 ${idx + 1}`}
                  onClick={() => setActiveSlot(idx)}
                />
              ) : null}
              {(() => {
                /** 관리자 테스트 override 가 이 색상에 적용 중인지. */
                const overrideForThisColor =
                  adminOverride && adminTestColor === color
                    ? adminOverride
                    : null;
                if (overrideForThisColor) {
                  const forcedSrc = characterAssetUrl(
                    color,
                    overrideForThisColor.state,
                    overrideForThisColor.variant,
                  );
                  return (
                    <video
                      key={`admin-test-${color}-${overrideForThisColor.state}-${overrideForThisColor.variant}`}
                      className="office-dashboard-video"
                      src={publicAssetUrl(forcedSrc) || undefined}
                      autoPlay
                      muted
                      loop
                      playsInline
                      draggable={false}
                    />
                  );
                }
                if (layoutMode || s.src.startsWith("blob:")) {
                  return (
                    <video
                      className="office-dashboard-video"
                      src={publicAssetUrl(s.src) || undefined}
                      autoPlay
                      muted
                      loop
                      playsInline
                      draggable={false}
                    />
                  );
                }
                return (
                  <CharacterPlayer
                    className="office-dashboard-video"
                    color={color}
                    state={slotStates[idx]}
                  />
                );
              })()}
              {showStatCard ? (
                <CharacterStatCard
                  profile={profile}
                  state={slotStates[idx]}
                  wsConnected={agentMeta?.wsConnected ?? false}
                  activeUsers={agentMeta?.activeUsers ?? 0}
                  activeUserWs={agentMeta?.activeUserWs ?? 0}
                  activeStreams={agentMeta?.activeStreams ?? 0}
                  queueDepth={agentMeta?.queueDepth ?? 0}
                  todayPrompts={agentMeta?.todayPrompts ?? 0}
                  slotWidth={s.width}
                  slotHeight={s.height}
                  placement={profile.placement}
                />
              ) : null}
              {layoutMode ? (
                <>
                  <button
                    type="button"
                    className="office-dashboard-drag-move"
                    title="위치 이동"
                    onPointerDown={(e) => beginDrag(idx, "move", e)}
                  >
                    이동
                  </button>
                  <button
                    type="button"
                    className="office-dashboard-drag-resize"
                    title="크기 조정"
                    aria-label={`슬롯 ${idx + 1} 크기 조정`}
                    onPointerDown={(e) => beginDrag(idx, "resize", e)}
                  />
                </>
              ) : null}
            </div>
          );
        })}
        </div>
      </div>
      <SystemStatusBar enabled={charactersEnabled} />
    </aside>
  );
}
