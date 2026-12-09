import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** The page's column: every section, the header and the footer share its edges. */
export const COLUMN = 'mx-auto w-full max-w-[82rem] px-5 sm:px-8';

/** A section of the page, named by its heading (SectionHeading with the same id). */
export function Section({ id, className, children }: { id: string; className?: string; children: ReactNode }) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-heading`}
      // Scrolled to below the sticky header.
      className={cn('scroll-mt-16 overflow-x-clip border-t border-line py-12 sm:py-16 lg:py-20', className)}
    >
      <div className={COLUMN}>{children}</div>
    </section>
  );
}

export function Eyebrow({ children }: { children: ReactNode }) {
  return <p className="font-mono text-xs tracking-[0.08em] text-fg-muted uppercase">{children}</p>;
}

/** `id`: the section's. */
export function SectionHeading({ id, eyebrow, title }: { id: string; eyebrow?: string; title: string }) {
  return (
    <>
      {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
      <h2
        id={`${id}-heading`}
        className={cn(
          'max-w-[24ch] text-[clamp(1.75rem,3.2vw,2.5rem)] leading-[1.1] font-semibold tracking-[-0.025em] text-balance',
          eyebrow && 'mt-3',
        )}
      >
        {title}
      </h2>
    </>
  );
}

/** One thing the section has to say: a title, and a sentence under it. */
export function Point({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h3 className="text-base font-semibold">{title}</h3>
      <p className="mt-1 max-w-[34rem] text-[0.9375rem] leading-relaxed text-fg-muted">{children}</p>
    </div>
  );
}
