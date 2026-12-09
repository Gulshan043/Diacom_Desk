import type { Metadata } from 'next';
import { LandingPage } from '@/components/landing/LandingPage';

const TITLE = 'DICOM Desk — Browser-Based DICOM Viewer & Radiology Reporting';
const DESCRIPTION =
  'Open DICOM studies in your browser with DICOM Desk. Review medical images, make measurements, write reports beside your images, and use reusable report templates without installing desktop software.';

const SOCIAL_TITLE = 'DICOM Desk | DICOM Viewer & Integrated Reporting';
const SOCIAL_DESCRIPTION =
  'Review DICOM images, prepare radiology reports, and use reusable templates in one browser-based workspace.';

// The sharing image is opengraph-image.png beside this file; Next.js adds it to both cards.
export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  robots: { index: true, follow: true },
  openGraph: {
    type: 'website',
    siteName: 'DICOM Desk',
    locale: 'en_GB',
    title: SOCIAL_TITLE,
    description: SOCIAL_DESCRIPTION,
  },
  twitter: { card: 'summary_large_image', title: SOCIAL_TITLE, description: SOCIAL_DESCRIPTION },
};

export default function HomePage() {
  return <LandingPage />;
}
