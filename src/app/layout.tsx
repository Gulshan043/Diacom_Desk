import type { Metadata, Viewport } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import type { ReactNode } from 'react';
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });
const jetbrainsMono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-jetbrains-mono', display: 'swap' });

export const metadata: Metadata = {
  title: 'DICOM Desk',
  description:
    'A lightweight, browser-based DICOM viewer. Files are processed locally and never uploaded. Educational project, not for clinical use.',
  applicationName: 'DICOM Desk',
};

export const viewport: Viewport = {
  themeColor: '#0d0f11',
  colorScheme: 'dark',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      {/*
       * The viewer fills the window and never scrolls; the landing page (data-landing) is a document that does.
       * No e-dark-mode: the editors' theme (Syncfusion) is in its light variant, popups included.
       */}
      <body className="overflow-hidden has-[[data-landing]]:overflow-auto">{children}</body>
    </html>
  );
}
