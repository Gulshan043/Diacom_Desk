import type { ReactNode } from 'react';
import { LandingFooter } from '@/components/landing/LandingFooter';
import { LandingHeader } from '@/components/landing/LandingHeader';
import '@/components/landing/landing.css';
import '@/components/blog/blog.css';

/** The blog: the landing page's header and footer around it, and its look (landing.css: scrolling, sizes on large screens). */
export default function BlogLayout({ children }: { children: ReactNode }) {
  return (
    // data-landing: lets the window scroll (the root layout), as on the landing page.
    <div data-landing className="flex min-h-dvh flex-col bg-canvas">
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-accent px-4 py-2 text-sm font-medium text-accent-ink focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <LandingHeader page="blog" />
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        {children}
      </main>
      <LandingFooter page="blog" />
    </div>
  );
}
