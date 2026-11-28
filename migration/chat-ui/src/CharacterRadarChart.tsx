/** 캐릭터 능력치 레이더 차트 (SVG, 외부 차트 라이브러리 없음). */

import { useMemo } from "react";

import type { CharacterAbilities } from "./characterProfile";

const ABILITY_KEYS = [
  "speed",
  "research",
  "reasoning",
  "coding",
  "cost",
  "security",
] as const satisfies readonly (keyof CharacterAbilities)[];

const ABILITY_LABELS: Record<keyof CharacterAbilities, string> = {
  speed: "속도",
  research: "조사",
  reasoning: "추론",
  coding: "코딩",
  cost: "비용",
  security: "보안",
};

const MAX_VALUE = 100;

type CharacterRadarChartProps = {
  abilities: CharacterAbilities;
  accentColor: string;
};

function polarToCartesian(
  cx: number,
  cy: number,
  radius: number,
  angleDeg: number,
): { x: number; y: number } {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(rad),
    y: cy + radius * Math.sin(rad),
  };
}

export function CharacterRadarChart({
  abilities,
  accentColor,
}: CharacterRadarChartProps) {
  const size = 200;
  const cx = size / 2;
  const cy = size / 2;
  const chartRadius = 62;
  const labelRadius = chartRadius + 18;

  const gridLevels = useMemo(() => [20, 40, 60, 80, 100], []);

  const axisAngles = useMemo(
    () => ABILITY_KEYS.map((_, i) => (360 / ABILITY_KEYS.length) * i),
    [],
  );

  const dataPoints = useMemo(
    () =>
      ABILITY_KEYS.map((key, i) => {
        const value = abilities[key];
        const r = (value / MAX_VALUE) * chartRadius;
        return polarToCartesian(cx, cy, r, axisAngles[i]);
      }),
    [abilities, axisAngles, cx, cy, chartRadius],
  );

  const dataPolygon = dataPoints.map((p) => `${p.x},${p.y}`).join(" ");

  return (
    <div className="character-radar-chart" role="img" aria-label="능력치 레이더 차트">
      <svg
        className="character-radar-chart__svg"
        viewBox={`0 0 ${size} ${size}`}
        width={size}
        height={size}
        aria-hidden
      >
        {gridLevels.map((level) => {
          const r = (level / MAX_VALUE) * chartRadius;
          const ring = axisAngles
            .map((angle) => {
              const p = polarToCartesian(cx, cy, r, angle);
              return `${p.x},${p.y}`;
            })
            .join(" ");
          return (
            <polygon
              key={level}
              className="character-radar-chart__grid"
              points={ring}
            />
          );
        })}

        {axisAngles.map((angle, i) => {
          const end = polarToCartesian(cx, cy, chartRadius, angle);
          return (
            <line
              key={ABILITY_KEYS[i]}
              className="character-radar-chart__axis"
              x1={cx}
              y1={cy}
              x2={end.x}
              y2={end.y}
            />
          );
        })}

        <polygon
          className="character-radar-chart__fill"
          points={dataPolygon}
          style={{ fill: accentColor }}
        />
        <polygon
          className="character-radar-chart__stroke"
          points={dataPolygon}
          style={{ stroke: accentColor }}
        />

        {dataPoints.map((p, i) => (
          <circle
            key={ABILITY_KEYS[i]}
            className="character-radar-chart__dot"
            cx={p.x}
            cy={p.y}
            r={3}
            style={{ fill: accentColor }}
          />
        ))}

        {axisAngles.map((angle, i) => {
          const key = ABILITY_KEYS[i];
          const labelPos = polarToCartesian(cx, cy, labelRadius, angle);
          return (
            <text
              key={key}
              className="character-radar-chart__label"
              x={labelPos.x}
              y={labelPos.y}
              textAnchor="middle"
              dominantBaseline="middle"
            >
              <tspan x={labelPos.x} dy="-0.35em">
                {ABILITY_LABELS[key]}
              </tspan>
              <tspan
                className="character-radar-chart__score"
                x={labelPos.x}
                dy="1.15em"
              >
                {abilities[key]}
              </tspan>
            </text>
          );
        })}
      </svg>
    </div>
  );
}
