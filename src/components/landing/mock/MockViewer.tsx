import {
  Axis3d,
  Crosshair,
  DraftingCompass,
  Hand,
  Layers,
  LayoutGrid,
  MessageSquareText,
  PanelLeft,
  Ruler,
  Search,
  SunMedium,
  ZoomIn,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { EllipseRoiIcon } from '@/components/viewer/measurementIcons';
import { cn } from '@/lib/cn';
import { DEMO } from './demo';

/* Pictures of the viewer's parts, as the app draws them. They do nothing: the sections put them in an image role. */

/** From which toolbar width a tool shows, for those a narrow one leaves out. */
type Room = 'some' | 'more' | 'most';

const ROOM: Record<Room, string> = {
  some: '@max-[33rem]:hidden',
  more: '@max-[41rem]:hidden',
  most: '@max-[52rem]:hidden',
};

const TOOLS: { text: string; icon: LucideIcon; room?: Room }[][] = [
  [{ text: 'Series', icon: PanelLeft }],
  [
    { text: 'Window Level', icon: SunMedium },
    { text: 'Pan', icon: Hand },
    { text: 'Stack Scroll', icon: Layers, room: 'some' },
    { text: 'Zoom', icon: ZoomIn },
    { text: 'Magnify', icon: Search, room: 'most' },
  ],
  [
    { text: 'Length', icon: Ruler },
    { text: 'Measurement', icon: DraftingCompass, room: 'some' },
    { text: 'Ellipse', icon: EllipseRoiIcon, room: 'more' },
    { text: 'Pointer HU', icon: Crosshair, room: 'most' },
    { text: 'Annotate', icon: MessageSquareText, room: 'most' },
  ],
  [
    { text: 'Layout', icon: LayoutGrid, room: 'more' },
    { text: 'MPR', icon: Axis3d },
  ],
];

/** The viewer's toolbar, with as many of its tools, and their names, as its width has room for. */
export function MockToolbar({ pressed }: { pressed: readonly string[] }) {
  return (
    <div className="@container flex h-12 shrink-0 items-center overflow-hidden border-b border-line bg-panel px-1.5 py-1">
      {TOOLS.map((group, i) => (
        <div
          key={i}
          className={cn(
            'flex h-full shrink-0 items-center gap-0.5',
            i > 0 && 'border-l border-line @min-[20rem]:ml-1.5 @min-[20rem]:pl-1.5',
          )}
        >
          {group.map(({ text, icon: Icon, room }) => (
            <span
              key={text}
              className={cn(
                'flex h-full min-w-8 flex-col items-center justify-center gap-1 rounded-md px-1.5 @min-[20rem]:min-w-10 @min-[25rem]:min-w-12',
                room && ROOM[room],
                pressed.includes(text) ? 'bg-accent-soft text-accent ring-1 ring-accent/40 ring-inset' : 'text-fg-muted',
              )}
            >
              <Icon aria-hidden className="size-4" strokeWidth={1.6} />
              <span className="text-[0.625rem] leading-none font-medium whitespace-nowrap @max-[25rem]:hidden">{text}</span>
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}

const corner = 'pointer-events-none absolute text-[0.6875rem] leading-[1.4] font-medium text-fg [text-shadow:0_1px_2px_black] max-[22rem]:text-[0.5625rem] sm:text-xs';

/** An image pane: the scan (children) under the text the viewer lays over it. */
export function MockPane({
  className,
  details = true,
  orientation = ['A', 'L', 'P', 'R'],
  children,
}: {
  className?: string;
  /** The text in the corners, all four or the top two. */
  details?: boolean | 'top';
  /** Letters on the top, right, bottom and left edges. */
  orientation?: readonly [string, string, string, string];
  children: ReactNode;
}) {
  const [top, right, bottom, left] = orientation;
  return (
    <div className={cn('relative min-w-0 overflow-hidden bg-black', className)}>
      <div className="absolute inset-0">{children}</div>
      {details && (
        <>
          <div className={cn(corner, 'top-2.5 left-3')}>
            <div>{DEMO.patient}</div>
            <div className="max-sm:hidden">ID {DEMO.patientId}</div>
            <div>{DEMO.date}</div>
          </div>
          <div className={cn(corner, 'top-2.5 right-6 text-right')}>
            <div>{DEMO.series}</div>
            <div>CT · Se 2</div>
          </div>
          {details !== 'top' && (
            <>
              <div className={cn(corner, 'bottom-2.5 left-3')}>
                <div>Im 25 / 48</div>
                <div className="max-sm:hidden">Thk 2.5 mm</div>
              </div>
              <div className={cn(corner, 'right-6 bottom-2.5 text-right')}>
                <div>W 400 L 40</div>
                <div className="max-sm:hidden">Zoom 100%</div>
              </div>
            </>
          )}
          {/* The slice scrollbar. */}
          <div className="absolute inset-y-3 right-2 w-0.5 rounded-full bg-fg/20">
            <div className="absolute top-1/2 -left-[3px] h-7 w-2 rounded-sm bg-fg-muted" />
          </div>
        </>
      )}
      <div className={cn(corner, 'top-2.5 left-1/2 -translate-x-1/2 font-semibold')}>{top}</div>
      <div className={cn(corner, 'top-1/2 right-6 -translate-y-1/2 font-semibold')}>{right}</div>
      <div className={cn(corner, 'bottom-2.5 left-1/2 -translate-x-1/2 font-semibold')}>{bottom}</div>
      <div className={cn(corner, 'top-1/2 left-3 -translate-y-1/2 font-semibold')}>{left}</div>
    </div>
  );
}
