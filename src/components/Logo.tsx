import clsx from 'clsx';

/** Custom "DS" monogram: navy tile, red inner frame and underline bar, serif lettering. */
export function Monogram({ size = 40, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={clsx('shrink-0', className)} aria-label="DS monogram">
      <defs>
        <linearGradient id="dsg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#152a66" /><stop offset="1" stopColor="#0b1f4b" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="14" fill="url(#dsg)" />
      <rect x="4" y="4" width="56" height="56" rx="11" fill="none" stroke="#c8102e" strokeWidth="2" />
      <text x="31.5" y="41.5" textAnchor="middle" fontFamily="'Playfair Display', Georgia, serif" fontSize="27" fontWeight="700" fill="#fff" letterSpacing="-1">DS</text>
      <rect x="18" y="47" width="28" height="3" rx="1.5" fill="#c8102e" />
    </svg>
  );
}

export function Logo({ collapsed, light }: { collapsed?: boolean; light?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <Monogram size={38} />
      {!collapsed && (
        <div className="leading-tight">
          <div className={clsx('font-display text-[15px] font-bold', light ? 'text-white' : 'text-navy-900 dark:text-white')}>Dennis Sleeba</div>
          <div className={clsx('text-[10px] font-semibold uppercase tracking-[0.18em]', light ? 'text-red-300' : 'text-brand-red')}>Sales Pipeline</div>
        </div>
      )}
    </div>
  );
}
