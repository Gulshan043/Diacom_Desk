import { Logo } from '@/components/app/Logo';
import { cn } from '@/lib/cn';
import { navLinks, type PublicPage } from './links';
import { MobileNavigation } from './MobileNavigation';
import { OpenAppLink } from './OpenAppLink';
import { COLUMN } from './Section';

/** The public pages' header: the landing page's, and the blog's. */
export function LandingHeader({ page = 'landing' }: { page?: PublicPage }) {
  const links = navLinks(page);
  return (
    // Scrolls away on phones held sideways, where it would take a fifth of the screen.
    // landing-header: its frosted-glass background (landing.css).
    <header className="landing-header sticky top-0 z-40 border-b border-line [@media(max-height:30rem)]:relative">
      <div className={cn(COLUMN, 'flex h-16 items-center gap-2 sm:gap-4')}>
        <a
          href={page === 'landing' ? '#overview' : '/'}
          aria-label={page === 'landing' ? 'DICOM Desk, top of the page' : 'DICOM Desk, home'}
          className="flex min-h-11 items-center rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
        >
          <Logo />
        </a>
        <nav aria-label="Main" className="ml-auto hidden lg:block">
          <ul className="flex items-center gap-1">
            {links.map(({ href, label, current }) => (
              <li key={href}>
                <a
                  href={href}
                  aria-current={current ? 'page' : undefined}
                  className={cn(
                    'flex min-h-11 items-center rounded-md px-3 text-sm transition-colors hover:text-fg focus-visible:outline-2 focus-visible:outline-accent',
                    current ? 'text-fg' : 'text-fg-muted',
                  )}
                >
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <OpenAppLink size="md" className="max-lg:ml-auto max-[22rem]:px-3 lg:ml-3" />
        <MobileNavigation links={links} />
      </div>
    </header>
  );
}
