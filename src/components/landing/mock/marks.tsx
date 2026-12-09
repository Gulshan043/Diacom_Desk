import { cn } from '@/lib/cn';
import { MEASUREMENT_COLOR } from './demo';

/*
 * Measurements and MPR lines as the viewer draws them, over a SyntheticScan
 * (in its coordinates). Colours from lib/cornerstone/measurementStyle.ts.
 */

const HANDLE = 'rgb(38, 182, 235)';
const VALUE_BOX = 'rgba(14, 36, 82, 0.92)';

function Handle({ x, y }: { x: number; y: number }) {
  return <circle cx={x} cy={y} r="3.5" fill={HANDLE} />;
}

function ValueBox({ x, y, width, lines }: { x: number; y: number; width: number; lines: string[] }) {
  return (
    <>
      <rect x={x} y={y} width={width} height={lines.length * 17 + 8} rx="2" fill={VALUE_BOX} />
      {lines.map((line, i) => (
        <text key={line} x={x + 7} y={y + 17 + i * 17} fill={MEASUREMENT_COLOR} fontSize="13" fontWeight="600">
          {line}
        </text>
      ))}
    </>
  );
}

const line = { stroke: MEASUREMENT_COLOR, fill: 'none', strokeWidth: 1.75 };
const link = { stroke: MEASUREMENT_COLOR, strokeWidth: 1, strokeDasharray: '3 3' };

/** The demo study's length, across a vessel of the axial plane. */
export function LengthMark({ label = true, animated = false }: { label?: boolean; animated?: boolean }) {
  return (
    <g>
      <line x1="224" y1="184" x2="272" y2="208" pathLength="1" {...line} className={cn(animated && 'landing-draw')} />
      <g className={cn(animated && 'landing-appear')}>
        <Handle x={224} y={184} />
        <Handle x={272} y={208} />
        {label && (
          <>
            <line x1="272" y1="208" x2="322" y2="172" {...link} />
            <ValueBox x={322} y={156} width={72} lines={['35.4 mm']} />
          </>
        )}
      </g>
    </g>
  );
}

/** The demo study's elliptical ROI, with its Hounsfield statistics. */
export function EllipseMark({ label = true }: { label?: boolean }) {
  return (
    <g>
      <ellipse cx="292" cy="262" rx="30" ry="22" {...line} />
      {label && (
        <>
          <line x1="262" y1="262" x2="196" y2="300" {...link} />
          <ValueBox x={88} y={288} width={112} lines={['Area 903 mm²', 'Mean 142 HU', 'SD 11.8 HU']} />
        </>
      )}
    </g>
  );
}

/** The MPR planes' colours, as the viewer frames them. */
export const PLANE_COLORS = { axial: '#e5483f', sagittal: '#e0c53a', coronal: '#35b552' } as const;

/** Crosshairs on a plane: the two other planes' positions, meeting at a point. */
export function CrosshairMark({
  x,
  y,
  vertical,
  horizontal,
}: {
  x: number;
  y: number;
  /** Colour of the plane each line stands for. */
  vertical: string;
  horizontal: string;
}) {
  const REACH = 150;
  const GAP = 12;
  return (
    <g strokeWidth="1.75">
      <path d={`M${x} ${y - REACH}V${y - GAP}M${x} ${y + GAP}V${y + REACH}`} stroke={vertical} />
      <path d={`M${x - REACH} ${y}H${x - GAP}M${x + GAP} ${y}H${x + REACH}`} stroke={horizontal} />
      <path d={`M${x - 6} ${y}H${x + 6}M${x} ${y - 6}V${y + 6}`} stroke={HANDLE} />
    </g>
  );
}
