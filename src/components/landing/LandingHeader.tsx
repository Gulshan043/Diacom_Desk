import { Logo } from '@/components/app/Logo';
import { cn } from '@/lib/cn';
import { SECTION_LINKS } from './links';
import { MobileNavigation } from './MobileNavigation';
import { OpenAppLink } from './OpenAppLink';
import { COLUMN } from './Section';

export function LandingHeader() {
  return (
    // Scrolls away on phones held sideways, where it would take a fifth of the screen.
    <header className="sticky top-0 z-40 border-b border-line bg-canvas [@media(max-height:30rem)]:relative">
      <div className={cn(COLUMN, 'flex h-16 items-center gap-2 sm:gap-4')}>
        <a
          href="#overview"
          aria-label="DICOM Desk, top of the page"
          className="flex min-h-11 items-center rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
        >
          <Logo />
        </a>
        <nav aria-label="Sections" className="ml-auto hidden lg:block">
          <ul className="flex items-center gap-1">
            {SECTION_LINKS.map(({ href, label }) => (
              <li key={href}>
                <a
                  href={href}
                  className="flex min-h-11 items-center rounded-md px-3 text-sm text-fg-muted transition-colors hover:text-fg focus-visible:outline-2 focus-visible:outline-accent"
                >
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <OpenAppLink size="md" className="max-lg:ml-auto max-[22rem]:px-3 lg:ml-3" />
        <MobileNavigation />
      </div>
    </header>
  );
}
