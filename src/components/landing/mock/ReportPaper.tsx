import { ChevronDown, FileText, ImagePlus, Images, LayoutTemplate, ListPlus } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { DEMO, DEMO_MEASUREMENTS } from './demo';
import { LengthMark } from './marks';
import { SyntheticScan } from './SyntheticScan';

/*
 * Pictures of the report editor: navy like the app around it, the ribbon and
 * the desk in Syncfusion's alt1 (raised, syncfusion-theme.css), and only the
 * page being written white.
 */

/**
 * The report editor's panel: its top row, the ribbon's Insert tab, and the
 * page (children) on its desk. `markFile`: a Marker's number on the File tab.
 */
export function MockReportPanel({
  className,
  markFile,
  children,
}: {
  className?: string;
  markFile?: number;
  children: ReactNode;
}) {
  return (
    <div className={cn('@container flex min-w-0 flex-col bg-panel', className)}>
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-line px-3 text-xs sm:text-[0.8125rem]">
        <span className="flex h-7 min-w-0 flex-1 items-center gap-1.5 rounded-md border border-accent/60 px-2">
          <LayoutTemplate aria-hidden className="size-3.5 shrink-0 text-accent" strokeWidth={1.75} />
          <span className="truncate">Standard report</span>
          <ChevronDown aria-hidden className="ml-auto size-3.5 shrink-0 text-accent" />
        </span>
        <span className="flex h-7 min-w-0 flex-1 items-center gap-1.5 rounded-md border border-accent/60 px-2 @max-[23rem]:hidden">
          <FileText aria-hidden className="size-3.5 shrink-0 text-accent" strokeWidth={1.75} />
          <span className="truncate">{DEMO.patient}</span>
        </span>
      </div>
      <div className="flex h-9 shrink-0 items-stretch gap-3 bg-raised px-3 text-[0.8125rem] whitespace-nowrap text-fg-muted @min-[20rem]:gap-4 @min-[20rem]:px-4">
        {['File', 'Home Tools', 'Insert', 'View'].map((tab) => (
          <span
            key={tab}
            className={cn(
              'flex items-center gap-1.5 border-b-2',
              tab === 'Insert' ? 'border-accent text-accent' : 'border-transparent',
              tab === 'View' && '@max-[17rem]:hidden',
            )}
          >
            {tab}
            {tab === 'File' && markFile !== undefined && <Marker n={markFile} />}
          </span>
        ))}
      </div>
      <div className="flex h-10 shrink-0 items-center gap-1 overflow-hidden border-y border-line bg-raised px-1.5 text-xs whitespace-nowrap @min-[20rem]:px-3">
        <span className="flex h-7 items-center gap-1.5 rounded-md bg-accent-soft px-2 font-medium text-accent-strong">
          <ImagePlus aria-hidden className="size-4" strokeWidth={1.75} />
          Key image
        </span>
        <span className="flex h-7 items-center gap-1.5 px-2 @max-[22rem]:hidden">
          <Images aria-hidden className="size-4" strokeWidth={1.75} />
          Key images
        </span>
        <span className="flex h-7 items-center gap-1.5 px-2">
          <ListPlus aria-hidden className="size-4" strokeWidth={1.75} />
          Measurements
        </span>
      </div>
      <div className="flex flex-1 bg-raised px-3 pt-3 @min-[26rem]:px-4 @min-[26rem]:pt-4">{children}</div>
    </div>
  );
}

/** A numbered dot tying a part of the report to the text beside the picture. */
export function Marker({ n, className }: { n: number; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-[#1b75b0] font-mono text-xs font-medium text-white',
        className,
      )}
    >
      {n}
    </span>
  );
}

export function PaperHeading({ children }: { children: ReactNode }) {
  return <div className="mt-3.5 text-xs font-bold text-[#1f4e79] uppercase">{children}</div>;
}

/** Where the doctor writes: lines, not words, so no finding is made up. */
export function WritingLines({ widths }: { widths: readonly string[] }) {
  return (
    <div className="mt-2 space-y-2">
      {widths.map((width, i) => (
        <div key={i} className="h-1.5 rounded-full bg-[#e3e7eb]" style={{ width }} />
      ))}
    </div>
  );
}

/** The page's type: Word's default face, as the report editor has it. */
export const PAPER_TYPE = 'font-[Calibri,Carlito,"Segoe_UI",sans-serif] text-[0.8125rem] leading-snug text-[#1f2328]';

/**
 * The patient and exam, as the standard report lays them out; also with a
 * template's placeholders in. Goes in a container (@container), whose width
 * decides its columns.
 */
export function PaperDetails({
  values = [DEMO.patient, DEMO.patientId, DEMO.ageSex, DEMO.date, DEMO.exam, DEMO.accession],
  compact = false,
}: {
  values?: readonly string[];
  /** Only the first column's details where the page is narrow. */
  compact?: boolean;
}) {
  const [patient, id, ageSex, date, exam, accession] = values;
  const rows = [
    ['Patient', patient, 'Patient ID', id],
    ['Age / Sex', ageSex, 'Study date', date],
    ['Exam', exam, 'Accession', accession],
  ];
  return (
    <div className="grid grid-cols-[auto_1fr] border-t border-l border-[#cfd6dd] text-xs @min-[26rem]:grid-cols-[auto_1fr_auto_1fr]">
      {rows.flat().map((cell, i) => (
        <div
          key={i}
          className={cn(
            'border-r border-b border-[#cfd6dd] px-1.5 py-1',
            i % 2 === 0 && 'font-bold',
            compact && i % 4 > 1 && '@max-[26rem]:hidden',
          )}
        >
          {cell}
        </div>
      ))}
    </div>
  );
}

/**
 * The demo study's report: the standard report's sections, with the image
 * and the measurements put in. `animated`: those two arrive after the
 * measurement is drawn on the hero's image. `compact`: without the sections
 * before the findings, so the image and the measurements show in little room.
 */
export function ReportPaper({
  className,
  compact = false,
  animated = false,
  markers = false,
}: {
  className?: string;
  compact?: boolean;
  animated?: boolean;
  /** Number the parts the reporting section describes. */
  markers?: boolean;
}) {
  const arrive = (ms: number) =>
    animated ? { className: 'landing-appear', style: { '--landing-delay': `${ms}ms` } as CSSProperties } : {};
  const marker = (n: number) => markers && <Marker n={n} className="absolute top-0 -right-4 @min-[26rem]:-right-5" />;

  return (
    <div className={cn(PAPER_TYPE, 'w-full min-w-0 bg-white px-4 py-5 shadow-[0_1px_3px_rgb(0_0_0/0.12)] @min-[20rem]:px-5 @min-[26rem]:px-7', className)}>
      <div className="text-lg font-bold text-[#1f4e79]">Radiology report</div>
      <div className="relative mt-2.5">
        <PaperDetails compact={compact} />
        {marker(1)}
      </div>
      {!compact && (
        <>
          <PaperHeading>Clinical history</PaperHeading>
          <WritingLines widths={['88%']} />
          <PaperHeading>Technique</PaperHeading>
          <p className="mt-1">CT examination. Series: Scout, Axial 2.5 mm.</p>
        </>
      )}
      <PaperHeading>Findings</PaperHeading>
      <WritingLines widths={['96%', '64%']} />
      <div className="relative mt-3">
        <div {...arrive(1500)}>
          <div className={cn('aspect-[16/10] overflow-hidden bg-black', compact ? 'w-1/2' : 'w-[62%]')}>
            <SyntheticScan plane="axial" fill crop="104 108 340 212">
              <LengthMark />
            </SyntheticScan>
          </div>
          <div className="mt-1 text-xs text-[#595959] italic">{DEMO.series}, image 25</div>
        </div>
        {marker(2)}
      </div>
      <div className="relative mt-3">
        <div {...arrive(1900)}>
          <div className="font-bold">Measurements</div>
          <ul className="mt-0.5 space-y-0.5 text-xs">
            {DEMO_MEASUREMENTS.map((text) => (
              <li key={text}>•&nbsp; {text}</li>
            ))}
          </ul>
        </div>
        {marker(3)}
      </div>
      <PaperHeading>Impression</PaperHeading>
      <WritingLines widths={['72%']} />
    </div>
  );
}
