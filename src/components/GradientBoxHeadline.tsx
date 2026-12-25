interface ChamferWordProps {
  text: string;
  gradientId: string;
  className?: string;
}

/**
 * Outlined display box with a 2px orange-to-pink gradient border and a 45-degree
 * bottom-right chamfered corner, rendered without a fill so the 3D scene breathes behind it.
 */
export function ChamferWord({ text, gradientId, className = "" }: ChamferWordProps) {
  return (
    <span className={`relative inline-flex items-center px-[0.22em] pt-[0.02em] pb-[0.08em] leading-[0.95] ${className}`}>
      <svg
        aria-hidden="true"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="absolute inset-0 w-full h-full pointer-events-none"
      >
        <defs>
          <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ff8a3d" />
            <stop offset="48%" stopColor="#ff5a5f" />
            <stop offset="100%" stopColor="#ff3d8b" />
          </linearGradient>
        </defs>
        <polygon
          points="0.8,0.8 99.2,0.8 99.2,72 88,99.2 0.8,99.2"
          fill="none"
          stroke={`url(#${gradientId})`}
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <span className="relative z-10">{text}</span>
    </span>
  );
}

export function GradientWord({ text, className = "" }: { text: string; className?: string }) {
  return (
    <span
      className={`relative inline-flex items-center px-[0.22em] pt-[0.02em] pb-[0.08em] leading-[0.95] border-2 border-transparent ${className}`}
      style={{
        borderImage: "linear-gradient(125deg, #ffb347 0%, #ff8a3d 36%, #ff5a5f 68%, #ff3d8b 100%) 1",
      }}
    >
      {text}
    </span>
  );
}
