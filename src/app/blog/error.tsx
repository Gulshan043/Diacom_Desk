'use client';

import { TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import { useEffect } from 'react';
import { COLUMN } from '@/components/landing/Section';
import { cn } from '@/lib/cn';

const action =
  'inline-flex h-11 items-center justify-center rounded-md px-4 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';

/** Shown in the blog's frame when a page cannot be made, such as while the blog's API cannot be reached. */
export default function BlogError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('[DICOM Desk] The blog could not be loaded', error);
  }, [error]);

  return (
    <div className={cn(COLUMN, 'py-16 sm:py-24')}>
      <div role="alert" className="max-w-[36rem]">
        <TriangleAlert aria-hidden className="mb-4 size-8 text-warn" strokeWidth={1.5} />
        <h1 className="text-2xl font-semibold tracking-[-0.02em]">The blog could not be loaded</h1>
        <p className="mt-3 text-[1.0625rem] leading-relaxed text-fg-muted">
          Something went wrong on our side. Try again in a moment. The viewer works as usual.
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          <button type="button" onClick={reset} className={cn(action, 'bg-accent text-accent-ink hover:bg-accent-strong')}>
            Try again
          </button>
          <Link href="/" className={cn(action, 'border border-line-strong text-fg hover:bg-hover')}>
            Go to the home page
          </Link>
        </div>
      </div>
    </div>
  );
}
