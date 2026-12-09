import { Info } from 'lucide-react';
import { Logo } from '@/components/app/Logo';
import { cn } from '@/lib/cn';
import { COLUMN } from './Section';

export function LandingFooter() {
  return (
    <footer className="border-t border-line bg-sunken">
      <div className={cn(COLUMN, 'py-8 lg:py-10')}>
        <div className="flex gap-3 rounded-lg border border-line-strong p-4 sm:p-5">
          <Info aria-hidden className="mt-0.5 size-5 shrink-0 text-warn" strokeWidth={1.75} />
          <p className="max-w-[56rem] text-[0.9375rem] leading-relaxed text-fg">
            <strong className="font-semibold">Important:</strong> DICOM Desk is not a certified medical device and is not
            intended for diagnosis. It is provided as a DICOM viewing and reporting application.
          </p>
        </div>
        <div className="mt-8 flex items-center justify-between gap-6">
          <Logo />
          {/* The year the page was built. */}
          <p className="text-sm text-fg-muted">© {new Date().getFullYear()} DICOM Desk</p>
        </div>
      </div>
    </footer>
  );
}
