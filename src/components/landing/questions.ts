/**
 * The page's questions, shown (FaqSection) and told to search engines
 * (StructuredData). Only what keeps someone from opening the app, in the
 * words people search with; the other sections say what it does.
 */
export const QUESTIONS: readonly { question: string; answer: string }[] = [
  {
    question: 'How do I open DICOM files online?',
    answer:
      'Open DICOM Desk and drop in your DICOM (.dcm) files, a whole folder or a ZIP archive. The studies it finds are listed; click one to view it. There is nothing to install.',
  },
  {
    question: 'Are my DICOM images uploaded?',
    answer: 'No. DICOM Desk reads DICOM images directly in your browser. The image files are never uploaded.',
  },
  {
    question: 'Is DICOM Desk free, and do I need an account?',
    answer:
      'It is free, and viewing is available without an account. A free sign-in adds access to the saved study list and templates.',
  },
  {
    question: 'Does DICOM Desk work on tablets and phones?',
    answer: 'Yes. DICOM Desk works on phones and tablets and supports touch gestures.',
  },
  {
    question: 'Is DICOM Desk a certified medical device?',
    answer:
      'No. DICOM Desk is not a certified medical device and is not intended for diagnosis. It is a browser-based DICOM viewing and reporting application.',
  },
];
