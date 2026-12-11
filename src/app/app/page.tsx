import type { Metadata } from 'next';
import { DicomDeskApp } from '@/components/app/DicomDeskApp';

// Opened on its own it is an empty study list, so search engines list the landing page instead.
export const metadata: Metadata = {
  title: 'DICOM Viewer | DICOM Desk',
  robots: { index: false, follow: true },
};

/** The viewer itself, with its study list, reports and templates. The landing page is at /. */
export default function ViewerPage() {
  return <DicomDeskApp />;
}
