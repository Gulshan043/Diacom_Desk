import { EllipseMark, LengthMark } from './mock/marks';
import { MockPane } from './mock/MockViewer';
import { Marker, MockReportPanel, ReportPaper } from './mock/ReportPaper';
import { SyntheticScan } from './mock/SyntheticScan';
import { Point, Section, SectionHeading } from './Section';

/** Numbered as the picture's markers are. */
const PARTS = [
  { title: 'Details filled in for you', text: 'The patient and the exam are in the report when it opens.' },
  { title: 'Key images in one click', text: 'The image on screen goes in, measurements and all.' },
  { title: 'Every measurement, as a list', text: 'All those made on the study, inserted at once.' },
  { title: 'Out to Word, paper or PDF', text: 'Export a Word file, print, or save as PDF when you print.' },
];

/**
 * The image, and the report it goes into lying over its right side. Drawn
 * smaller, so the section fits on one screen. Not on phones, where the hero's
 * picture has just shown it. Dark in either theme, as the app is.
 */
function ReportingPreview() {
  return (
    <div
      role="img"
      aria-label="A synthetic chest CT slice with two measurements, and the white report in front of it. The report holds the patient's details (1), the image (2) and the list of measurements (3), and its editor has a File tab (4)."
      className="theme-dark landing-rise grid grid-cols-12 [zoom:0.72] max-md:hidden lg:[zoom:0.8] [@media(min-width:64rem)_and_(max-height:40rem)]:[zoom:0.62]"
    >
      <div className="col-[1/10] row-start-1 mb-14 overflow-hidden rounded-xl border border-line-strong">
        {/* What the report covers is left out: the bottom corner's text, and the letter on the right. */}
        <MockPane className="h-full" details="top" orientation={['A', '', 'P', 'R']}>
          <SyntheticScan plane="axial" fill crop="60 30 550 435">
            <EllipseMark label={false} />
            <LengthMark />
          </SyntheticScan>
        </MockPane>
      </div>
      <div className="z-10 col-[7/-1] row-start-1 mt-14 overflow-hidden rounded-lg shadow-[0_24px_64px_rgb(0_0_0/0.65)] in-data-[theme=light]:shadow-[0_24px_64px_rgb(15_23_42/0.35)]">
        <MockReportPanel markFile={4}>
          <ReportPaper compact markers />
        </MockReportPanel>
      </div>
    </div>
  );
}

export function ReportingSection() {
  return (
    <Section id="reporting" className="bg-panel">
      <div className="grid items-center gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div>
          <SectionHeading id="reporting" eyebrow="Radiology reporting" title="Write the report beside the images." />
          <ol className="mt-8 grid gap-x-10 gap-y-6 md:max-lg:grid-cols-2">
            {PARTS.map(({ title, text }, i) => (
              <li key={title} className="flex gap-4">
                <Marker n={i + 1} className="max-md:hidden" />
                <Point title={title}>{text}</Point>
              </li>
            ))}
          </ol>
        </div>
        <ReportingPreview />
      </div>
    </Section>
  );
}
