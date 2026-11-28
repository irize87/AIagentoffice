/** 캐릭터 스탯창 — 마우스 hover 시 캐릭터 옆에 뜨는 정보 패널.
 *
 * 배치 규칙:
 * - RED / PURPLE → 캐릭터의 오른쪽 (`placement="right"`)
 * - BLUE / ORANGE → 캐릭터의 왼쪽 (`placement="left"`)
 *
 * 표시 구조 (위에서 아래):
 * 1. 프로필 이미지 (전체 너비)
 * 2. "AI AGENT [컬러토큰]" + 온라인/오프라인 뱃지 — 한 줄
 * 3. 모델: <model>
 * 4. 해시태그 (#xxx #yyy ...)
 * 5. 능력치 레이더 차트
 * 6. 실시간 통계 (현재 대화중인 유저 / 응답 중 / 큐 / 오늘 누적)
 */

import { CSSProperties, useMemo } from "react";

import { displayAgentNameNode } from "./agentDisplay";
import { CharacterRadarChart } from "./CharacterRadarChart";
import type { CharacterState } from "./characterAssets";
import type { CharacterProfile, StatCardPlacement } from "./characterProfile";
import { publicAssetUrl } from "./publicAssetUrl";

type CharacterStatCardProps = {
  profile: CharacterProfile;
  state: CharacterState;
  wsConnected: boolean;
  activeUsers: number;
  activeUserWs: number;
  activeStreams: number;
  queueDepth: number;
  todayPrompts: number;
  /** 캐릭터 슬롯 영역의 width(px) — 카드 좌/우 anchor 계산에 사용. */
  slotWidth: number;
  /** 캐릭터 슬롯 영역의 height(px). */
  slotHeight: number;
  placement: StatCardPlacement;
  /** 카드 자체에 입력 가능한 추가 className. */
  className?: string;
};

/** 온라인 여부 판정 — WS 연결 + state가 unavailable이 아닐 때 온라인. */
function isOnline(state: CharacterState, wsConnected: boolean): boolean {
  return wsConnected && state !== "unavailable";
}

export function CharacterStatCard({
  profile,
  state,
  wsConnected,
  activeUsers,
  activeUserWs,
  activeStreams,
  queueDepth,
  todayPrompts,
  slotWidth,
  slotHeight,
  placement,
  className,
}: CharacterStatCardProps) {
  const online = isOnline(state, wsConnected);

  /** placement에 따른 위치 — 캐릭터 슬롯의 (0,0) 기준 좌상단 px 좌표.
   *
   * - 기본 verticalOffset은 슬롯 높이의 8%만큼 아래에서 시작.
   * - 캐릭터별 `profile.verticalOffsetPx`(음수 가능)로 추가 보정.
   *   PURPLE/ORANGE처럼 화면 하단에 가까운 캐릭터는 -30px 위로 끌어올려 카드 하단 잘림 방지.
   */
  const positionStyle = useMemo<CSSProperties>(() => {
    const gap = 12;
    const baseOffset = Math.max(0, slotHeight * 0.08);
    const top = baseOffset + profile.verticalOffsetPx;
    if (placement === "right") {
      return { left: slotWidth + gap, top };
    }
    return { right: slotWidth + gap, top };
  }, [placement, slotWidth, slotHeight, profile.verticalOffsetPx]);

  return (
    <div
      className={`character-stat-card character-stat-card--${placement} character-stat-card--${profile.color}${className ? " " + className : ""}`}
      role="tooltip"
      aria-label={`${profile.displayName} 정보`}
      style={positionStyle}
    >
      <div className="character-stat-card__image-wrap">
        <img
          className="character-stat-card__image"
          src={publicAssetUrl(profile.profileImage)}
          alt={`${profile.displayName} 프로필`}
          draggable={false}
        />
      </div>

      <header className="character-stat-card__name-row">
        <div className="character-stat-card__name">
          {displayAgentNameNode(profile.displayName)}
        </div>
        <span
          className={`character-stat-card__online-badge${online ? " is-online" : " is-offline"}`}
          title={online ? "온라인" : "오프라인"}
        >
          <span className="character-stat-card__online-dot" aria-hidden />
          {online ? "온라인" : "오프라인"}
        </span>
      </header>

      <div className="character-stat-card__model">
        <span className="character-stat-card__model-label">모델</span>
        <span className="character-stat-card__model-value">{profile.model}</span>
      </div>

      <div className="character-stat-card__hashtags">
        {profile.hashtags.map((t) => (
          <span key={t} className="character-stat-card__hashtag">
            #{t}
          </span>
        ))}
      </div>

      <section className="character-stat-card__section character-stat-card__section--abilities">
        <div className="character-stat-card__section-title">능력치</div>
        <CharacterRadarChart
          abilities={profile.abilities}
          accentColor={profile.accentColor}
        />
      </section>

      <section className="character-stat-card__section character-stat-card__section--stats">
        <div className="character-stat-card__section-title">실시간 통계</div>
        <ul className="character-stat-card__stats">
          <li>
            <span className="character-stat-card__stat-label">대화중인 유저</span>
            <span
              className={`character-stat-card__stat-value${activeUsers > 0 ? " is-active" : ""}`}
            >
              {activeUsers.toLocaleString()}명
              {activeUserWs > activeUsers ? (
                <span className="character-stat-card__stat-sub">
                  {" "}
                  ({activeUserWs.toLocaleString()}탭)
                </span>
              ) : null}
            </span>
          </li>
          <li>
            <span className="character-stat-card__stat-label">응답 생성 중</span>
            <span
              className={`character-stat-card__stat-value${activeStreams > 0 ? " is-active" : ""}`}
            >
              {activeStreams.toLocaleString()}건
            </span>
          </li>
          <li>
            <span className="character-stat-card__stat-label">큐 대기</span>
            <span
              className={`character-stat-card__stat-value${queueDepth > 0 ? " is-active" : ""}`}
            >
              {queueDepth.toLocaleString()}건
            </span>
          </li>
          <li>
            <span className="character-stat-card__stat-label">오늘 누적</span>
            <span className="character-stat-card__stat-value">
              {todayPrompts.toLocaleString()}건
            </span>
          </li>
        </ul>
      </section>
    </div>
  );
}
