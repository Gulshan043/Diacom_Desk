import { Lock, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { PAPER_TYPE, PaperDetails, PaperHeading, WritingLines } from './mock/ReportPaper';
import { Point, Section, SectionHeading } from './Section';

/** The master template's part of the sheet: the letterhead at its top or foot. */
function LetterheadBand({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn('bg-[#1b75b0]/10 outline-1 outline-[#1b75b0]/60 outline-dashed', className)}>{children}</div>
  );
}

function SheetTag({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('flex items-center gap-1.5 font-sans text-xs font-semibold', className)}>{children}</div>;
}

/** One report page, taken apart: which of it comes from the master, and which from the doctor's own template. */
function TemplateSheet() {
  return (
    <div
      role="img"
      aria-label="One report page. Its header and footer come from the master template, shared with everyone. Everything between them comes from a report template for chest CT, private to one doctor, with placeholders such as PatientName."
      className="landing-rise md:max-lg:[zoom:0.9] [@media(min-width:64rem)_and_(max-height:40rem)]:[zoom:0.85]"
    >
      <div className={cn(PAPER_TYPE, 'theme-light @container bg-white p-3 shadow-[0_24px_64px_rgb(0_0_0/0.45)] sm:p-4 in-data-[theme=light]:shadow-[0_16px_48px_rgb(15_23_42/0.16)]')}>
        <LetterheadBand className="px-4 py-4 sm:px-6">
          <SheetTag className="text-[#155d8c]">
            <Users aria-hidden className="size-3.5 shrink-0" strokeWidth={2} />
            Master template · Shared with everyone
          </SheetTag>
          <div className="mt-3 flex items-end justify-between gap-4">
            <div className="text-xl font-bold text-[#1f4e79]">Your letterhead</div>
            <div className="text-right text-xs text-[#57606a]">Header</div>
          </div>
        </LetterheadBand>
        <div className="px-4 py-6 sm:px-6">
          <SheetTag className="text-[#57606a]">
            <Lock aria-hidden className="size-3.5 shrink-0" strokeWidth={2} />
            Report template · Private to you
          </SheetTag>
          <div className="mt-3 mb-2.5 text-lg font-bold text-[#1f4e79]">CT chest</div>
          <PaperDetails
            values={[
              '{{PatientName}}',
              '{{PatientID}}',
              '{{PatientAgeSex}}',
              '{{StudyDate}}',
              '{{Modality}}',
              '{{AccessionNumber}}',
            ]}
          />
          <PaperHeading>Technique</PaperHeading>
          <WritingLines widths={['70%']} />
          <PaperHeading>Findings</PaperHeading>
          <WritingLines widths={['94%', '88%', '52%']} />
          <PaperHeading>Impression</PaperHeading>
          <WritingLines widths={['66%']} />
        </div>
        <LetterheadBand className="flex items-center justify-between gap-4 px-4 py-3 text-xs text-[#57606a] sm:px-6">
          <span className="h-1.5 w-2/5 rounded-full bg-[#1b75b0]/25" />
          Footer
        </LetterheadBand>
      </div>
    </div>
  );
}

export function TemplatesSection({ canImportWord }: { canImportWord: boolean }) {
  return (
    <Section id="templates">
      <div className="grid items-center gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div className="max-lg:order-last">
          <TemplateSheet />
        </div>
        <div>
          <SectionHeading id="templates" eyebrow="Radiology report templates" title="Your report format, ready for the right study." />
          <ul className="mt-8 grid gap-x-10 gap-y-6 md:max-lg:grid-cols-2 [@media(min-width:64rem)_and_(max-height:40rem)]:mt-5 [@media(min-width:64rem)_and_(max-height:40rem)]:gap-y-4">
            <li>
              <Point title="One letterhead for everyone">
                Master templates hold the header and footer, shared with every signed-in user.
              </Point>
            </li>
            <li>
              <Point title="Templates of your own">
                Report templates are private to you, and offered by modality and body part.
              </Point>
            </li>
            <li>
              <Point title="Details that fill themselves in">
                Placeholders such as <span className="font-mono text-[0.8125rem] text-accent">{'{{PatientName}}'}</span>{' '}
                become the study&rsquo;s own.
              </Point>
            </li>
            {canImportWord && (
              <li>
                <Point title="Start from Word">Import the Word templates you already have.</Point>
              </li>
            )}
          </ul>
        </div>
      </div>
    </Section>
  );
}
