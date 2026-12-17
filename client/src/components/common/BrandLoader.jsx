import { useId } from 'react';

const CELLS = [
  { cx: 50, cy: 26, cls: 'hive-loader-cell-1' },
  { cx: 30, cy: 61, cls: 'hive-loader-cell-2' },
  { cx: 70, cy: 61, cls: 'hive-loader-cell-3' },
];

function hexPoints(cx, cy, r = 19.5) {
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const angle = ((-90 + i * 60) * Math.PI) / 180;
    pts.push(`${(cx + r * Math.cos(angle)).toFixed(2)},${(cy + r * Math.sin(angle)).toFixed(2)}`);
  }
  return pts.join(' ');
}

/**
 * BrandLoader — Coordinated Agile Hive honeycomb loading indicator.
 */
export default function BrandLoader({ label = 'Loading workspace…', size = 48, className = '' }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const gradId = `loader-grad-${uid}`;

  return (
    <div className={`flex flex-col items-center justify-center gap-3 ${className}`} role="status" aria-live="polite">
      <svg
        width={size}
        height={size}
        viewBox="0 0 100 94"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="15%" y1="5%" x2="85%" y2="95%">
            <stop offset="0%" stopColor="#FDE68A" />
            <stop offset="50%" stopColor="#FBBF24" />
            <stop offset="100%" stopColor="#F97316" />
          </linearGradient>
        </defs>
        <g stroke="#F59E0B" strokeWidth="2.4" strokeLinecap="round" strokeDasharray="4 4" opacity="0.65" className="hive-link-flow">
          <line x1="50" y1="26" x2="30" y2="61" />
          <line x1="30" y1="61" x2="70" y2="61" />
          <line x1="70" y1="61" x2="50" y2="26" />
        </g>
        {CELLS.map(({ cx, cy, cls }, idx) => (
          <g key={idx} className={cls}>
            <polygon
              points={hexPoints(cx, cy)}
              stroke={`url(#${gradId})`}
              strokeWidth="4.4"
              strokeLinejoin="round"
              fill="rgba(11, 17, 32, 0.5)"
            />
            <circle cx={cx} cy={cy} r="4.2" fill="#FBBF24" />
          </g>
        ))}
      </svg>
      {label && <p className="text-sm text-surface-300 font-medium">{label}</p>}
    </div>
  );
}
