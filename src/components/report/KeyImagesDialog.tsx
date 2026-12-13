'use client';

import {
  Check,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CircleDashed,
  FilePlus2,
  FileText,
  LocateFixed,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { KEY_IMAGE_KINDS, KEY_IMAGE_KIND_ORDER } from '@/components/viewer/keyImageKinds';
import { Button, IconButton } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import { formatDicomDate, formatPersonName } from '@/lib/dicom/format';
import { plural } from '@/lib/path';
import { addKeyImagesToReport } from '@/services/reportService';
import { selectOpenStudy, useViewerStore, type KeyImage } from '@/store/viewerStore';

const NO_IMAGES: readonly KeyImage[] = [];

/** "Key image: CT Chest, image 3 of 40" reads "CT Chest, image 3 of 40" here: the dialog says what they are. */
const shortCaption = (image: KeyImage) => image.caption.replace(/^Key image:\s*/, '');

/**
 * The open study's key images, captured with the star in a pane's corner. One
 * is shown large, with what it is and its actions (show its image in the
 * viewer, add it to the report, delete it); the rest are listed beside it to
 * pick from (or step through with the arrow keys). All can be added to the
 * report at once. A modal <dialog>: Esc and a click outside close it.
 */
export function KeyImagesDialog() {
  const open = useViewerStore((s) => s.isKeyImagesOpen);
  const setOpen = useViewerStore((s) => s.setKeyImagesOpen);
  const setReportPanelOpen = useViewerStore((s) => s.setReportPanelOpen);
  const removeKeyImage = useViewerStore((s) => s.removeKeyImage);
  const study = useViewerStore(selectOpenStudy);
  const studyUID = study?.studyInstanceUID ?? null;
  const images = useViewerStore((s) => (studyUID ? s.keyImages[studyUID] : undefined)) ?? NO_IMAGES;
  const hasReport = useViewerStore((s) => (studyUID ? studyUID in s.reports : false));
  const dialogRef = useRef<HTMLDialogElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const titleId = useId();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  /** The images added to the report since the dialog opened. */
  const [added, setAdded] = useState<ReadonlySet<string>>(new Set());
  const [notice, setNotice] = useState<string | null>(null);

  // Each opening starts afresh, on the newest image.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setSelectedId(images.at(-1)?.id ?? null);
      setAdded(new Set());
      setNotice(null);
    }
  }

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  // The selected image (the first, if it went) and its place.
  const found = images.findIndex((image) => image.id === selectedId);
  const index = found >= 0 ? found : 0;
  const current = images[index];

  // The selected thumbnail stays in sight as the arrow keys move through them.
  useEffect(() => {
    listRef.current
      ?.querySelector('[aria-current="true"]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [current?.id]);

  const select = (at: number) => {
    const image = images[(at + images.length) % images.length];
    if (image) setSelectedId(image.id);
  };

  const add = (chosen: readonly KeyImage[]) => {
    const count = addKeyImagesToReport(chosen);
    if (count === 0) {
      setNotice('The report is not open. Open it, then add the images again.');
      return;
    }
    setAdded((now) => new Set([...now, ...chosen.slice(0, count).map((image) => image.id)]));
    setNotice(`${plural(count, 'key image')} added to the report, after the caret.`);
  };

  const remove = (image: KeyImage) => {
    if (!studyUID) return;
    // The next one takes its place (the one before, if it was the last).
    const next = images[index + 1] ?? images[index - 1];
    removeKeyImage(studyUID, image.id);
    setSelectedId(next?.id ?? null);
    setNotice('Key image deleted.');
  };

  const showInViewer = (image: KeyImage) => {
    if (!image.instanceId) return;
    useViewerStore.getState().showInstance(image.instanceId);
    setOpen(false);
  };

  const openReport = () => {
    setOpen(false);
    setReportPanelOpen(true);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDialogElement>) => {
    if (images.length < 2 || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return;
    event.preventDefault();
    event.stopPropagation();
    select(index + (event.key === 'ArrowLeft' ? -1 : 1));
  };

  const patient = study ? (formatPersonName(study.patientName) ?? study.patientID) : null;
  const subtitle = [patient, formatDicomDate(study?.studyDate ?? null), study?.studyDescription]
    .filter(Boolean)
    .join(' · ');
  const allAdded = images.length > 0 && images.every((image) => added.has(image.id));

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        setOpen(false);
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) setOpen(false);
      }}
      onKeyDown={onKeyDown}
      className={cn(
        'm-auto w-[min(64rem,94vw)] flex-col overflow-hidden rounded-xl border border-line bg-panel p-0 text-fg shadow-2xl backdrop:bg-black/70 open:flex',
        images.length > 0 ? 'h-[min(42rem,90vh)]' : 'max-h-[90vh]',
      )}
    >
      {/* Header: what, whose, and whether the images can go into a report yet. */}
      <header className="flex shrink-0 items-center gap-3 border-b border-line py-3 pr-3 pl-5">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
          <Star aria-hidden className="size-[18px] fill-current" strokeWidth={1.75} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h2 id={titleId} className="text-[15px] font-semibold">
              Key images
            </h2>
            {images.length > 0 && (
              <span className="rounded-full bg-raised px-2 py-px text-[11px] font-medium text-fg-muted tabular-nums">
                {images.length}
              </span>
            )}
          </div>
          {subtitle && (
            <p className="truncate text-xs text-fg-muted" title={subtitle}>
              {subtitle}
            </p>
          )}
        </div>
        <span
          className={cn(
            'hidden shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium sm:inline-flex',
            hasReport ? 'border-ok/30 text-ok' : 'border-line-strong text-fg-muted',
          )}
          title={hasReport ? 'Key images can be added to this study’s report' : 'Start the report to add key images to it'}
        >
          {hasReport ? (
            <CircleCheck aria-hidden className="size-3.5" strokeWidth={2} />
          ) : (
            <CircleDashed aria-hidden className="size-3.5" strokeWidth={2} />
          )}
          {hasReport ? 'Report started' : 'No report yet'}
        </span>
        <IconButton icon={X} label="Close" onClick={() => setOpen(false)} />
      </header>

      {current ? (
        <div className="flex min-h-0 flex-1 max-md:flex-col">
          {/* The selected image, large. */}
          <section aria-label="Selected key image" className="flex min-h-0 min-w-0 flex-1 flex-col">
            <div className="group relative min-h-0 flex-1 bg-black">
              {/* A data: URL captured here; next/image has nothing to optimise. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={current.src}
                alt={current.caption}
                className="absolute inset-0 size-full object-contain p-3"
              />
              <span className="absolute top-3 left-3 rounded-md bg-black/70 px-2 py-0.5 text-[11px] font-medium text-white/90 tabular-nums">
                {index + 1} / {images.length}
              </span>
              {added.has(current.id) && (
                <span className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-md bg-ok px-2 py-0.5 text-[11px] font-semibold text-black">
                  <Check aria-hidden className="size-3" strokeWidth={2.5} />
                  In the report
                </span>
              )}
              {images.length > 1 && (
                <>
                  <StepButton side="left" onClick={() => select(index - 1)} />
                  <StepButton side="right" onClick={() => select(index + 1)} />
                </>
              )}
            </div>

            {/* What it is, and its actions beside it while there is room; below it in a narrow window, never squeezing it. */}
            <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-t border-line px-4 py-3">
              <div data-testid="key-image-details" className="min-w-0 grow basis-56">
                <p className="truncate text-[13px] font-medium" title={current.caption}>
                  {shortCaption(current)}
                </p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-fg-muted">
                  <KindLabel image={current} />
                  <span aria-hidden className="text-fg-faint">
                    ·
                  </span>
                  <span className="whitespace-nowrap tabular-nums">
                    {current.width} × {current.height} px
                  </span>
                </p>
              </div>
              <div data-testid="key-image-actions" className="flex flex-wrap items-center gap-1.5">
                <Button
                  size="sm"
                  variant="ghost"
                  icon={LocateFixed}
                  disabled={!current.instanceId}
                  title="Show the image this was taken from in the viewer"
                  onClick={() => showInViewer(current)}
                >
                  Show in viewer
                </Button>
                <IconButton
                  icon={Trash2}
                  label="Delete this key image"
                  className="size-7 hover:text-danger"
                  onClick={() => remove(current)}
                />
                {hasReport && (
                  <Button
                    size="sm"
                    variant={added.has(current.id) ? 'secondary' : 'primary'}
                    icon={added.has(current.id) ? Check : FilePlus2}
                    title="Add this image to the report, after the caret"
                    onClick={() => add([current])}
                  >
                    {added.has(current.id) ? 'Add again' : 'Add to report'}
                  </Button>
                )}
              </div>
            </div>
          </section>

          {/* Every key image, to pick from. */}
          <aside
            aria-label="All key images"
            className="flex shrink-0 flex-col border-line bg-sunken/50 md:w-64 md:border-l max-md:border-t"
          >
            <p className="shrink-0 px-4 pt-3 pb-2 text-[11px] font-semibold tracking-wider text-fg-faint uppercase">
              All key images
            </p>
            <ul
              ref={listRef}
              className="flex min-h-0 flex-1 gap-1.5 overflow-auto px-2 pb-2 md:flex-col max-md:max-h-28"
            >
              {images.map((image, i) => {
                const selected = image.id === current.id;
                const { label } = KEY_IMAGE_KINDS[image.kind];
                return (
                  <li key={image.id} className="max-md:w-56 max-md:shrink-0">
                    <button
                      type="button"
                      aria-current={selected}
                      onClick={() => setSelectedId(image.id)}
                      className={cn(
                        'flex w-full items-center gap-2.5 rounded-lg border p-1.5 text-left transition-colors',
                        'focus-visible:outline-2 focus-visible:outline-accent',
                        selected
                          ? 'border-accent bg-accent-soft'
                          : 'border-transparent hover:border-line-strong hover:bg-raised',
                      )}
                    >
                      <span className="relative block h-12 w-16 shrink-0 overflow-hidden rounded-md bg-black">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={image.src} alt="" className="size-full object-contain" />
                        {added.has(image.id) && (
                          <span className="absolute right-0.5 bottom-0.5 flex size-4 items-center justify-center rounded-full bg-ok text-black">
                            <Check aria-label="In the report" className="size-2.5" strokeWidth={3} />
                          </span>
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span
                          className={cn(
                            'block text-[11px] font-medium tabular-nums',
                            selected ? 'text-accent' : 'text-fg-faint',
                          )}
                        >
                          #{i + 1} · {label}
                        </span>
                        <span className="line-clamp-2 text-xs leading-4 text-fg" title={image.caption}>
                          {shortCaption(image)}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </aside>
        </div>
      ) : (
        <EmptyState />
      )}

      <footer className="flex shrink-0 flex-wrap items-center gap-2 border-t border-line bg-raised/40 px-5 py-3">
        <p className="min-w-0 flex-1 text-xs text-fg-muted" role="status">
          {notice ??
            (images.length === 0
              ? 'Key images are kept for this study until the page is reloaded.'
              : hasReport
                ? images.length > 1
                  ? 'Use ← and → to go through the images. Images are added after the caret in the report.'
                  : 'Images are added after the caret in the report.'
                : 'Start the report to add key images to it. They stay here until then.')}
        </p>
        {hasReport ? (
          images.length > 0 && (
            <Button size="sm" variant={allAdded ? 'secondary' : 'primary'} icon={FilePlus2} onClick={() => add(images)}>
              {images.length > 1 ? `Add all ${images.length} to report` : 'Add to report'}
            </Button>
          )
        ) : (
          <Button size="sm" variant={images.length > 0 ? 'primary' : 'secondary'} icon={FileText} onClick={openReport}>
            Open report
          </Button>
        )}
      </footer>
    </dialog>
  );
}

/** The previous or next image, over the edge of the large one; clearer on hover. */
function StepButton({ side, onClick }: { side: 'left' | 'right'; onClick: () => void }) {
  const Icon = side === 'left' ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      aria-label={side === 'left' ? 'Previous key image' : 'Next key image'}
      title={side === 'left' ? 'Previous (←)' : 'Next (→)'}
      onClick={onClick}
      className={cn(
        'absolute top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white/80 transition',
        'opacity-60 group-hover:opacity-100 hover:bg-black/80 hover:text-white focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-accent',
        side === 'left' ? 'left-3' : 'right-3',
      )}
    >
      <Icon aria-hidden className="size-5" strokeWidth={2} />
    </button>
  );
}

/** How a key image was taken, with its menu icon. */
function KindLabel({ image }: { image: KeyImage }) {
  const { label, icon: Icon } = KEY_IMAGE_KINDS[image.kind];
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap">
      <Icon aria-hidden className="size-3.5 shrink-0" strokeWidth={1.75} />
      {label}
    </span>
  );
}

/** No key images: how to take one, and the four ways. */
function EmptyState() {
  return (
    <div className="flex flex-col items-center overflow-y-auto px-6 py-10 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-accent-soft text-accent">
        <Star aria-hidden className="size-6" strokeWidth={1.6} />
      </span>
      <p className="mt-3 text-sm font-semibold">No key images yet</p>
      <p className="mt-1 max-w-md text-[13px] leading-relaxed text-fg-muted">
        Capture one with the <Star aria-label="star" className="inline size-3.5 align-[-2px]" strokeWidth={1.75} /> in
        an image&rsquo;s bottom-right corner. Key images are kept here, ready to add to the report whenever you like,
        with or without a report open.
      </p>
      <ul className="mt-6 grid w-full max-w-xl grid-cols-1 gap-2 text-left sm:grid-cols-2">
        {KEY_IMAGE_KIND_ORDER.map((kind) => {
          const { label, description, icon: Icon } = KEY_IMAGE_KINDS[kind];
          return (
            <li key={kind} className="flex items-start gap-3 rounded-lg border border-line bg-raised/40 p-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-raised text-accent">
                <Icon aria-hidden className="size-4" strokeWidth={1.75} />
              </span>
              <span className="min-w-0">
                <span className="block text-[13px] font-medium">{label}</span>
                <span className="block text-xs leading-snug text-fg-muted">{description}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
