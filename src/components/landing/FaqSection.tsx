import { Plus } from 'lucide-react';
import { Section, SectionHeading } from './Section';

/** Only what keeps someone from opening the app; the sections above say what it does. */
const QUESTIONS: { question: string; answer: string }[] = [
  {
    question: 'Are my DICOM images uploaded?',
    answer: 'No. DICOM Desk reads DICOM images directly in your browser. The image files are never uploaded.',
  },
  {
    question: 'Do I need an account to view studies?',
    answer:
      'No. Viewing is available without an account. A free sign-in adds access to the saved study list and templates.',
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

export function FaqSection() {
  return (
    <Section id="faq" className="bg-panel">
      <div className="grid gap-x-16 gap-y-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div>
          <SectionHeading id="faq" title="Before you open it" />
        </div>
        {/* The browser's own disclosure: keyboard, screen readers and find-in-page work without a script. */}
        <div className="landing-answers border-b border-line">
          {QUESTIONS.map(({ question, answer }) => (
            <details key={question} className="group border-t border-line">
              <summary className="flex min-h-14 list-none items-center justify-between gap-6 rounded-md py-4 text-[1.0625rem] font-medium hover:text-accent-strong focus-visible:outline-2 focus-visible:outline-accent [&::-webkit-details-marker]:hidden">
                {question}
                <Plus
                  aria-hidden
                  className="size-5 shrink-0 text-fg-muted transition-transform duration-200 group-open:rotate-45 motion-reduce:transition-none"
                  strokeWidth={1.5}
                />
              </summary>
              <p className="max-w-[40rem] pb-6 text-[0.9375rem] leading-relaxed text-fg-muted">{answer}</p>
            </details>
          ))}
        </div>
      </div>
    </Section>
  );
}
