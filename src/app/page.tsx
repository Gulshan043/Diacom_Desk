import type { Metadata } from 'next';
import { LandingPage } from '@/components/landing/LandingPage';
import { SITE_NAME } from '@/lib/site';

// In the words people search with, and short enough for a search result to show whole.
const TITLE = `Free Online DICOM Viewer with Reporting | ${SITE_NAME}`;
const DESCRIPTION =
  'Open CT and MRI DICOM files free in your browser. Nothing to install, images never uploaded. Measure, view in MPR and write the report beside the images.';

// The sharing image is opengraph-image.png beside this file; Next.js adds it to both cards.
export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  // The same page is served at more than one address; this is the one to list.
  alternates: { canonical: '/' },
  robots: { index: true, follow: true },
  openGraph: { type: 'website', url: '/', siteName: SITE_NAME, locale: 'en_GB', title: TITLE, description: DESCRIPTION },
  twitter: { card: 'summary_large_image', title: TITLE, description: DESCRIPTION },
};

export default function HomePage() {
  return <LandingPage />;
}
