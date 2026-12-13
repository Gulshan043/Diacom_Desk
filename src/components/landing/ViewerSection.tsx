import { cn } from '@/lib/cn';
import { CrosshairMark, PLANE_COLORS } from './mock/marks';
import { MockPane, MockToolbar } from './mock/MockViewer';
import { SyntheticScan, type Plane } from './mock/SyntheticScan';
import { Point, Section, SectionHeading } from './Section';

/** The three planes, with the point the crosshairs mark in each and the colours of the other two planes' lines. */
const MPR: {
  plane: Plane;
  orientation: readonly [string, string, string, string];
  x: number;
  y: number;
  vertical: string;
  horizontal: string;
}[] = [
  {
    plane: 'axial',
    orientation: ['A', 'L', 'P', 'R'],
    x: 268,
    y: 252,
    vertical: PLANE_COLORS.sagittal,
    horizontal: PLANE_COLORS.coronal,
  },
  {
    plane: 'sagittal',
    orientation: ['H', 'P', 'F', 'A'],
    x: 267,
    y: 232,
    vertical: PLANE_COLORS.coronal,
    horizontal: PLANE_COLORS.axial,
  },
  {
    plane: 'coronal',
    orientation: ['H', 'L', 'F', 'R'],
    x: 268,
    y: 232,
    vertical: PLANE_COLORS.sagittal,
    horizontal: PLANE_COLORS.axial,
  },
];

/** The viewer in MPR: the section's picture, dark in either theme. On phones, the axial plane above the other two. */
function MprPreview() {
  return (
    <div
      role="img"
      aria-label="The viewer showing a synthetic chest CT in three planes, axial, sagittal and coronal, with crosshairs marking the same point in each."
      className="theme-dark landing-rise mt-8 overflow-hidden rounded-xl border border-line-strong bg-panel"
    >
      <MockToolbar pressed={['MPR']} />
      <div className="grid grid-cols-2 gap-1 bg-sunken p-1 md:grid-cols-3">
        {MPR.map(({ plane, orientation, x, y, vertical, horizontal }) => (
          <div
            key={plane}
            className={cn('min-w-0 border', plane === 'axial' && 'max-md:col-span-2')}
            style={{ borderColor: PLANE_COLORS[plane] }}
          >
            <MockPane
              details={false}
              orientation={orientation}
              className={cn(
                plane === 'axial' ? 'h-[clamp(12rem,56vw,22rem)]' : 'h-[clamp(9rem,46vw,18rem)]',
                // Beside each other: as tall as leaves the rest of the section on the same screen.
                'md:h-64 lg:h-[clamp(11rem,calc(100dvh-32rem),22rem)]',
                '[@media(min-width:64rem)_and_(max-height:50rem)]:h-[clamp(11rem,calc(100dvh-27rem),22rem)]',
              )}
            >
              <SyntheticScan plane={plane}>
                <CrosshairMark x={x} y={y} vertical={vertical} horizontal={horizontal} />
              </SyntheticScan>
              <span
                className="absolute top-2.5 left-3 text-xs font-semibold capitalize max-[22rem]:left-1.5 max-[22rem]:text-[0.625rem]"
                style={{ color: PLANE_COLORS[plane] }}
              >
                {plane}
              </span>
            </MockPane>
          </div>
        ))}
      </div>
    </div>
  );
}

const POINTS = [
  { title: 'Drop in a study', text: 'DICOM files, a whole folder or a ZIP archive. It opens in your browser.' },
  { title: 'See it in three planes', text: 'MPR links the axial, sagittal and coronal planes by their crosshairs.' },
  { title: 'Measure it', text: 'Lengths, angles, Cobb angles and ROIs, with Hounsfield values on CT.' },
];

export function ViewerSection() {
  return (
    <Section id="viewer">
      <SectionHeading wide id="viewer" eyebrow="DICOM viewer" title="View CT and MRI studies in your browser." />
      <MprPreview />
      <ul className="mt-8 grid gap-x-10 gap-y-6 md:grid-cols-3">
        {POINTS.map(({ title, text }) => (
          <li key={title}>
            <Point title={title}>{text}</Point>
          </li>
        ))}
      </ul>
    </Section>
  );
}
