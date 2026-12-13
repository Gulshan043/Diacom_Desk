import type { Metadata, Viewport } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import type { ReactNode } from 'react';
import { SITE_NAME, SITE_URL } from '@/lib/site';
import { THEME_SCRIPT } from '@/lib/theme';
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });
// Only for small labels: not preloaded, so it does not compete with the main face and the scripts.
const jetbrainsMono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-jetbrains-mono', display: 'swap', preload: false });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: SITE_NAME,
  description:
    'A lightweight, browser-based DICOM viewer. Files are processed locally and never uploaded. Educational project, not for clinical use.',
  applicationName: SITE_NAME,
};

export const viewport: Viewport = {
  themeColor: '#0b1322',
  colorScheme: 'dark',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // data-scroll-behavior: the landing page and blog scroll smoothly within a page (landing.css), but a move to another page starts at its top at once.
    // suppressHydrationWarning: THEME_SCRIPT may add data-theme before React takes the page over.
    <html lang="en" data-scroll-behavior="smooth" className={`${inter.variable} ${jetbrainsMono.variable}`} suppressHydrationWarning>
      <head>
        {/* The visitor's light theme, if chosen, before the page is drawn (lib/theme.ts). */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      {/*
       * The viewer fills the window and never scrolls; the landing page and the blog (data-landing) are documents that do.
       * e-dark-mode: the editors' theme (Syncfusion) in its dark variant, popups included, in the app's navy (syncfusion-theme.css).
       */}
      <body className="e-dark-mode overflow-hidden has-[[data-landing]]:overflow-auto">{children}</body>
    </html>
  );
}
