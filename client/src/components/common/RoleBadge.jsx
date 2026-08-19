import { ROLE_BADGE_STYLES, ROLE_LABELS } from '../../hooks/useOrg';

export default function RoleBadge({ role, className = '', children }) {
  const key = String(role || '').toLowerCase();
  const label = ROLE_LABELS[key] || (role || 'Unknown');
  const style = ROLE_BADGE_STYLES[key] || 'border-surface-500/30 bg-surface-700/60 text-surface-200';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide ${style} ${className}`}
    >
      {children || label}
    </span>
  );
}
