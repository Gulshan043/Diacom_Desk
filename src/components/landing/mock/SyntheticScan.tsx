import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import axial from '../images/axial.svg';
import coronal from '../images/coronal.svg';
import sagittal from '../images/sagittal.svg';

/** The drawn CT planes (images/): illustrations, with no patient behind them. Each is 512 units square. */
const PLANES = { axial: axial.src, coronal: coronal.src, sagittal: sagittal.src } as const;

export type Plane = keyof typeof PLANES;

/** The part of each plane worth showing: the body, without the empty air around it. */
const CROP: Record<Plane, string> = {
  axial: '16 74 480 412',
  coronal: '32 0 448 512',
  sagittal: '48 0 464 512',
};

/**
 * A drawn scan, fitted into its box, with measurements or reference lines
 * (children) drawn over it in the scan's own coordinates.
 */
export function SyntheticScan({
  plane,
  crop,
  fill = false,
  className,
  children,
}: {
  plane: Plane;
  /** Another part of the plane to show, as a viewBox. */
  crop?: string;
  /** Cover the box, cutting off what does not fit, instead of fitting inside it. */
  fill?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <svg
      aria-hidden
      viewBox={crop ?? CROP[plane]}
      preserveAspectRatio={`xMidYMid ${fill ? 'slice' : 'meet'}`}
      className={cn('block size-full bg-black', className)}
    >
      <image href={PLANES[plane]} width="512" height="512" />
      {children}
    </svg>
  );
}
