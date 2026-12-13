import { Logo } from '@/components/app/Logo';
import { cn } from '@/lib/cn';
import { navLinks, type PublicPage } from './links';
import { MobileNavigation } from './MobileNavigation';
import { OpenAppLink } from './OpenAppLink';
import { COLUMN } from './Section';
import { ThemeToggle } from './ThemeToggle';

/**
 * The public pages' header: the landing page's, and the blog's. A frosted
 * pill floating at the top of the page (landing-header-bar, landing.css), the
 * page showing around it as it scrolls under.
 */
export function LandingHeader({ page = 'landing' }: { page?: PublicPage }) {
  const links = navLinks(page);
  return (
    // Scrolls away on phones held sideways, where it would take a fifth of the screen.
    <header className="sticky top-0 z-40 pt-3 [@media(max-height:30rem)]:relative">
      <div className={COLUMN}>
        <div className="landing-header-bar relative flex h-16 items-center gap-2 rounded-full border border-line pr-2.5 pl-5 sm:gap-4 sm:pl-6">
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
                      'flex min-h-11 items-center rounded-full px-3 text-sm transition-colors hover:text-fg focus-visible:outline-2 focus-visible:outline-accent',
                      current ? 'text-fg' : 'text-fg-muted',
                    )}
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          {/* On phones, in the menu instead, to leave the button room. */}
          <ThemeToggle className="max-lg:ml-auto max-sm:hidden lg:ml-3" />
          <OpenAppLink size="md" pill className="max-sm:ml-auto max-[22rem]:px-3" />
          <MobileNavigation links={links} />
        </div>
      </div>
    </header>
  );
}
