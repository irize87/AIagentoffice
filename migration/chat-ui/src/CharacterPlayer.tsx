/** 캐릭터 WebM 자동 시퀀스 플레이어.
 *
 * 동작:
 * - 현재 변형(예: `idle_stand.webm`)을 N회 연속 재생(기본 3회).
 * - 그 뒤 같은 상태(`idle`)의 다른 변형 중 1개를 **무작위**로 선택해 다시 N회 반복.
 * - 부모로부터 `state`가 변경되면 즉시 새 상태의 무작위 변형으로 전환.
 *
 * 사용:
 * ```tsx
 * <CharacterPlayer color="red" state="idle" />
 * ```
 */

import {
  CSSProperties,
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  CharacterColor,
  CharacterState,
  pickLeastUsedVariant,
  registerVariant,
  unregisterVariant,
  variantKeyFromUrl,
} from "./characterAssets";
import { publicAssetUrl } from "./publicAssetUrl";

const REPEAT_PER_VARIANT = 3;

export type CharacterPlayerHandle = {
  /** 현재 재생 중인 WebM URL (디버그/테스트용). */
  currentSrc: () => string;
};

type Props = {
  color: CharacterColor;
  state: CharacterState;
  className?: string;
  style?: CSSProperties;
  /** false면 첫 변형만 무한 루프(상태 전환 비활성, 데모용). */
  rotateVariants?: boolean;
  /** 무한 루프되는 동영상이 보이지 않는 경우(예: layout-editor) <video>의 attribute 변경. */
  videoProps?: React.VideoHTMLAttributes<HTMLVideoElement>;
};

export const CharacterPlayer = forwardRef<CharacterPlayerHandle, Props>(
  function CharacterPlayer(
    {
      color,
      state,
      className,
      style,
      rotateVariants = true,
      videoProps,
    }: Props,
    ref,
  ) {
    const [currentUrl, setCurrentUrl] = useState<string>(() =>
      pickLeastUsedVariant(color, state, null),
    );
    const repeatCountRef = useRef(0);
    const videoRef = useRef<HTMLVideoElement | null>(null);
    /** 현재 등록된 (state, variantKey) — 해제용. */
    const registeredRef = useRef<{ state: CharacterState; key: string } | null>(
      null,
    );

    useImperativeHandle(
      ref,
      () => ({
        currentSrc: () => currentUrl,
      }),
      [currentUrl],
    );

    // color/state 변경 시 즉시 새 변형 선택 (사용량 최소 우선)
    useEffect(() => {
      const next = pickLeastUsedVariant(color, state, null);
      repeatCountRef.current = 0;
      setCurrentUrl(next);
    }, [color, state]);

    // 현재 (state, variantKey) 점유 등록/해제 — 4명 사이에서 같은 동작이 안 겹치도록
    useEffect(() => {
      const key = variantKeyFromUrl(currentUrl);
      if (!key) return;
      registerVariant(state, key);
      registeredRef.current = { state, key };
      return () => {
        unregisterVariant(state, key);
        registeredRef.current = null;
      };
    }, [currentUrl, state]);

    // 동영상 src 변경 시 강제 load + 자동 재생
    useEffect(() => {
      const v = videoRef.current;
      if (!v) return;
      try {
        // 일부 브라우저는 src 변경만으로 즉시 새 소스 로드를 보장하지 않음
        v.load();
        v.currentTime = 0;
        const playPromise = v.play();
        if (playPromise && typeof playPromise.catch === "function") {
          playPromise.catch(() => {
            /* autoplay 실패 (사용자 제스처 전): 무시 */
          });
        }
      } catch {
        /* play 호출 실패 — 무시 */
      }
    }, [currentUrl]);

    const onEnded = useMemo(
      () => () => {
        if (!rotateVariants) {
          const v = videoRef.current;
          if (v) {
            v.currentTime = 0;
            void v.play().catch(() => undefined);
          }
          return;
        }
        repeatCountRef.current += 1;
        if (repeatCountRef.current < REPEAT_PER_VARIANT) {
          const v = videoRef.current;
          if (v) {
            v.currentTime = 0;
            void v.play().catch(() => undefined);
          }
          return;
        }
        repeatCountRef.current = 0;
        const next = pickLeastUsedVariant(color, state, currentUrl);
        if (next && next !== currentUrl) {
          setCurrentUrl(next);
        } else {
          const v = videoRef.current;
          if (v) {
            v.currentTime = 0;
            void v.play().catch(() => undefined);
          }
        }
      },
      [color, state, currentUrl, rotateVariants],
    );

    return (
      <video
        ref={videoRef}
        className={className}
        style={style}
        src={publicAssetUrl(currentUrl) || undefined}
        autoPlay
        muted
        playsInline
        // loop은 명시적으로 false — onEnded에서 직접 제어
        loop={false}
        draggable={false}
        onEnded={onEnded}
        {...videoProps}
      />
    );
  },
);
