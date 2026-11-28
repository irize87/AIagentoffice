/** Agent 작업 중 표시용 별 펄스 로더 */

type StarLoaderProps = {
  size?: number;
  gap?: number;
  speed?: number;
  className?: string;
};

function StarShape({
  color,
  size,
  delay,
  speed,
}: {
  color: string;
  size: number;
  delay: number;
  speed: number;
}) {
  return (
    <div
      className="star-shape"
      style={{
        width: size,
        height: size,
        animationDelay: `${delay}s`,
        animationDuration: `${speed}s`,
      }}
      aria-hidden
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 100 100"
        className="star-shape-svg"
      >
        <g>
          <rect x="44" y="15" width="12" height="35" rx="6" ry="6" fill={color} />
          <rect
            x="44"
            y="15"
            width="12"
            height="35"
            rx="6"
            ry="6"
            fill={color}
            transform="rotate(72 50 50)"
          />
          <rect
            x="44"
            y="15"
            width="12"
            height="35"
            rx="6"
            ry="6"
            fill={color}
            transform="rotate(144 50 50)"
          />
          <rect
            x="44"
            y="15"
            width="12"
            height="35"
            rx="6"
            ry="6"
            fill={color}
            transform="rotate(216 50 50)"
          />
          <rect
            x="44"
            y="15"
            width="12"
            height="35"
            rx="6"
            ry="6"
            fill={color}
            transform="rotate(288 50 50)"
          />
        </g>
      </svg>
    </div>
  );
}

export function StarLoader({
  size = 28,
  gap = 14,
  speed = 1.2,
  className = "",
}: StarLoaderProps) {
  return (
    <div
      className={`star-loader ${className}`.trim()}
      style={{ gap }}
      role="status"
      aria-label="에이전트 작업 중"
    >
      <StarShape color="#E91E63" size={size} delay={0} speed={speed} />
      <StarShape color="#2196F3" size={size} delay={speed / 3} speed={speed} />
      <StarShape color="#8BC34A" size={size} delay={(2 * speed) / 3} speed={speed} />
    </div>
  );
}
