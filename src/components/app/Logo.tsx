import { cn } from '@/lib/cn';

/** The app's mark: a frame with a crosshair. Decorative. */
export function LogoMark({ className = 'size-6' }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 32 32" className={className}>
      <rect x="4" y="4" width="24" height="24" rx="5" fill="none" stroke="var(--color-accent)" strokeWidth="2.25" />
      <circle cx="16" cy="16" r="5" fill="none" stroke="var(--color-fg)" strokeWidth="2.25" />
      <path d="M16 8v3M16 21v3M8 16h3M21 16h3" stroke="var(--color-accent)" strokeWidth="2.25" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <LogoMark />
      {/* On phones the header is crowded: show the mark only, keep the name for screen readers. */}
      <span className="text-[0.9375rem] font-semibold tracking-tight whitespace-nowrap text-fg max-sm:sr-only">
        DICOM <span className="text-fg-muted">Desk</span>
      </span>
    </div>
  );
}
