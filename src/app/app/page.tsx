import type { Metadata, Viewport } from 'next';
import { DicomDeskApp } from '@/components/app/DicomDeskApp';

// Opened on its own it is an empty study list, so search engines list the landing page instead.
export const metadata: Metadata = {
  title: 'DICOM Viewer | DICOM Desk',
  robots: { index: false, follow: true },
};

// The on-screen keyboard shrinks the page rather than covering it (Chrome on Android), so the
// report's formatting bar stays above the keyboard while typing.
export const viewport: Viewport = { interactiveWidget: 'resizes-content' };

/** The viewer itself, with its study list, reports and templates. The landing page is at /. */
export default function ViewerPage() {
  return <DicomDeskApp />;
}
