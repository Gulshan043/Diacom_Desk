import { LogoMark } from '@/components/app/Logo';
import { cn } from '@/lib/cn';
import { BLOG_PATH } from '@/lib/blog/paths';
import { APP_PATH, type PublicPage, SECTION_LINKS, sectionHref } from './links';
import { COLUMN, Eyebrow } from './Section';

/** Only links that lead somewhere. */
function footerLinks(page: PublicPage) {
  return [
    {
      title: 'Product',
      links: SECTION_LINKS.filter(({ href }) => href !== '#faq').map(({ href, label }) => ({
        href: sectionHref(href, page),
        label,
      })),
    },
    {
      title: 'Get started',
      links: [
        { href: APP_PATH, label: 'Open the viewer' },
        { href: BLOG_PATH, label: 'Blog' },
        { href: sectionHref('#faq', page), label: 'FAQ' },
      ],
    },
  ];
}

/** The public pages' footer: the landing page's, and the blog's. */
export function LandingFooter({ page = 'landing' }: { page?: PublicPage }) {
  const groups = footerLinks(page);
  return (
    <footer className="border-t border-line bg-sunken">
      <div className={cn(COLUMN, 'pt-10 lg:pt-12')}>
        <div className="flex flex-col justify-between gap-x-16 gap-y-8 md:flex-row">
          <div>
            {/* Not Logo, which leaves the name out on phones. */}
            <p className="flex items-center gap-2.5 text-lg font-semibold tracking-tight">
              <LogoMark className="size-7" />
              <span>
                DICOM <span className="text-fg-muted">Desk</span>
              </span>
            </p>
            <p className="mt-3 max-w-[22rem] text-[0.9375rem] leading-relaxed text-balance text-fg-muted">
              A browser-based DICOM viewer with integrated reporting and reusable report templates.
            </p>
          </div>
          <nav aria-label="Footer" className="grid grid-cols-[1fr_auto] gap-x-10 md:gap-x-16 lg:gap-x-24">
            {groups.map(({ title, links }) => (
              <div key={title}>
                <Eyebrow>{title}</Eyebrow>
                <ul className="mt-2">
                  {links.map(({ href, label }) => (
                    <li key={href}>
                      {/* To the viewer, a full page load, as in OpenAppLink. */}
                      <a
                        href={href}
                        className="inline-flex min-h-9 items-center rounded-md text-[0.9375rem] whitespace-nowrap text-fg transition-colors hover:text-accent-strong focus-visible:outline-2 focus-visible:outline-accent pointer-coarse:min-h-11"
                      >
                        {label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>
        <div className="mt-8 flex flex-col justify-between gap-x-10 gap-y-2 border-t border-line py-5 text-sm leading-relaxed text-fg-muted lg:flex-row-reverse">
          <p>
            <strong className="font-semibold text-fg">Important:</strong> DICOM Desk is not a certified medical device and
            is not intended for diagnosis.
          </p>
          {/* The year the page was built. */}
          <p className="shrink-0">© {new Date().getFullYear()} DICOM Desk</p>
        </div>
      </div>
    </footer>
  );
}
