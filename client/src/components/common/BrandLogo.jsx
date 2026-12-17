import { useId } from 'react';

const HEX_CENTERS = [
  { cx: 50, cy: 26, nodeClass: 'hive-node-1' },
  { cx: 30, cy: 61, nodeClass: 'hive-node-2' },
  { cx: 70, cy: 61, nodeClass: 'hive-node-3' },
];

function hexPoints(cx, cy, r = 19.5) {
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const angle = ((-90 + i * 60) * Math.PI) / 180;
    pts.push(`${(cx + r * Math.cos(angle)).toFixed(2)},${(cy + r * Math.sin(angle)).toFixed(2)}`);
  }
  return pts.join(' ');
}

const SIZE_MAP = {
  xs: { icon: 24, title: 'text-sm', tagline: 'text-[10px]', gap: 'gap-2' },
  sm: { icon: 30, title: 'text-base', tagline: 'text-[11px]', gap: 'gap-2.5' },
  md: { icon: 36, title: 'text-xl', tagline: 'text-xs', gap: 'gap-3' },
  lg: { icon: 48, title: 'text-2xl', tagline: 'text-sm', gap: 'gap-3.5' },
  xl: { icon: 64, title: 'text-3xl', tagline: 'text-sm', gap: 'gap-4' },
};

/**
 * BrandLogo — Official SprintHive Agile Hive SVG brand mark.
 *
 * Variants:
 *  - "symbol": Three connected hexagonal cells only.
 *  - "compact": Symbol + SprintHive wordmark.
 *  - "full": Symbol + SprintHive wordmark + "Plan. Collaborate. Deliver." tagline.
 */
export default function BrandLogo({
  variant = 'compact',
  size = 'md',
  animated = true,
  theme = 'dark',
  className = '',
}) {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const gradId = `hive-grad-${uid}`;
  const nodeGradId = `hive-node-${uid}`;
  const glowId = `hive-glow-${uid}`;

  const dims = SIZE_MAP[size] || SIZE_MAP.md;
  const isLight = theme === 'light';

  const strokeStart = isLight ? '#F59E0B' : '#FDE68A';
  const strokeMid = isLight ? '#EA580C' : '#FBBF24';
  const strokeEnd = isLight ? '#C2410C' : '#F97316';
  const linkStroke = isLight ? '#D97706' : '#F59E0B';

  const wordmarkStyle = isLight
    ? {
        background: 'linear-gradient(90deg, #D97706 0%, #EA580C 100%)',
        WebkitBackgroundClip: 'text',
        WebkitTextFillColor: 'transparent',
        backgroundClip: 'text',
      }
    : {
        background: 'linear-gradient(90deg, #FDE68A 0%, #FBBF24 45%, #F97316 100%)',
        WebkitBackgroundClip: 'text',
        WebkitTextFillColor: 'transparent',
        backgroundClip: 'text',
      };

  const symbolSvg = (
    <svg
      width={dims.icon}
      height={dims.icon}
      viewBox="0 0 100 94"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden={variant !== 'symbol'}
      role={variant === 'symbol' ? 'img' : undefined}
      aria-label={variant === 'symbol' ? 'SprintHive Agile Hive logo' : undefined}
      className={`flex-shrink-0 transition-transform duration-200 group-hover:-translate-y-0.5 ${
        animated ? 'hive-float' : ''
      }`}
      style={{
        filter: isLight
          ? 'drop-shadow(0 2px 6px rgba(245, 158, 11, 0.2))'
          : 'drop-shadow(0 0 10px rgba(245, 158, 11, 0.28))',
      }}
    >
      <defs>
        <linearGradient id={gradId} x1="15%" y1="5%" x2="85%" y2="95%">
          <stop offset="0%" stopColor={strokeStart} />
          <stop offset="50%" stopColor={strokeMid} />
          <stop offset="100%" stopColor={strokeEnd} />
        </linearGradient>
        <radialGradient id={nodeGradId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FDE68A" />
          <stop offset="60%" stopColor="#FBBF24" />
          <stop offset="100%" stopColor="#F59E0B" />
        </radialGradient>
        <filter id={glowId} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="2.2" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Connecting dashed collaboration triangle */}
      <g
        stroke={linkStroke}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeDasharray="4 4"
        opacity="0.72"
        className={animated ? 'hive-link-flow' : ''}
      >
        <line x1="50" y1="26" x2="30" y2="61" />
        <line x1="30" y1="61" x2="70" y2="61" />
        <line x1="70" y1="61" x2="50" y2="26" />
      </g>

      {/* Three outlined hexagonal cells */}
      {HEX_CENTERS.map(({ cx, cy }, idx) => (
        <polygon
          key={idx}
          points={hexPoints(cx, cy)}
          stroke={`url(#${gradId})`}
          strokeWidth="4.4"
          strokeLinejoin="round"
          fill={isLight ? 'rgba(251, 191, 36, 0.06)' : 'rgba(11, 17, 32, 0.45)'}
        />
      ))}

      {/* Glowing amber nodes inside each hexagon */}
      {HEX_CENTERS.map(({ cx, cy, nodeClass }, idx) => (
        <circle
          key={idx}
          cx={cx}
          cy={cy}
          r="4.2"
          fill={`url(#${nodeGradId})`}
          filter={`url(#${glowId})`}
          className={animated ? nodeClass : ''}
        />
      ))}
    </svg>
  );

  if (variant === 'symbol') {
    return <span className={`inline-flex items-center ${className}`}>{symbolSvg}</span>;
  }

  return (
    <span className={`inline-flex items-center ${dims.gap} select-none ${className}`}>
      {symbolSvg}
      <span className="flex flex-col leading-none">
        <span
          className={`font-semibold tracking-tight ${dims.title}`}
          style={wordmarkStyle}
        >
          SprintHive
        </span>
        {variant === 'full' && (
          <span
            className={`mt-1 font-medium tracking-wide ${dims.tagline} ${
              isLight ? 'text-slate-600' : 'text-surface-300'
            }`}
          >
            Plan. Collaborate. Deliver.
          </span>
        )}
      </span>
    </span>
  );
}
