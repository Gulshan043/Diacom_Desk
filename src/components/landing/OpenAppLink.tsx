import { cn } from '@/lib/cn';
import { APP_PATH } from './links';

const sizes = { md: 'h-11 px-4 text-sm', lg: 'h-12 px-6 text-[0.9375rem]' };

/** The page's one action. `pill`: fully rounded, as in the header's pill. */
export function OpenAppLink({ size = 'lg', pill = false, className }: { size?: keyof typeof sizes; pill?: boolean; className?: string }) {
  return (
    // A full page load, not next/link: the viewer's large bundle is not prefetched here, and leaving the viewer
    // unloads it (its WebGL contexts, workers and open studies) as closing it always has.
    <a
      href={APP_PATH}
      className={cn(
        'inline-flex shrink-0 items-center justify-center font-medium whitespace-nowrap transition-colors',
        pill ? 'rounded-full' : 'rounded-md',
        'bg-accent text-accent-ink hover:bg-accent-strong',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
        sizes[size],
        className,
      )}
    >
      Open DICOM Desk
    </a>
  );
}
