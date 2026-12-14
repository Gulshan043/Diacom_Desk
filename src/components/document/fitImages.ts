import { ImageElementBox, Layout, SfdtExport, WebLayoutViewer } from '@syncfusion/ej2-documenteditor';

/*
 * Web layout (the text reflowed to the view's width, as on phones) lays an
 * image out at its own size, so a key image, as wide as the printed page,
 * runs off a phone's screen. Here an inline image wider than the room it has
 * is shown at that width instead, its height in proportion: on screen only.
 * The document keeps the image's own size (its print size):
 *
 * - Laid out in pages (Page view, printing, which lays the pages out first),
 *   an image takes its own size again.
 * - Written out (the draft, copying, the Word file), every image shown
 *   smaller is written at its own size.
 * - A copy of an image (the editor's undo keeps copies) has its own size.
 *
 * An image whose size changes on screen (resized by the user) takes that
 * size as its own. Each patch falls back to the editor's own behaviour if
 * the editor's internals are not as expected.
 */

/** Below this share of the area's width, an image shares its line: it is fitted to the whole width instead. */
const MIN_ROOM = 0.5;

interface Fitted {
  /** The image's own size (print size). */
  width: number;
  height: number;
  /** The size it is shown at. */
  shownWidth: number;
  shownHeight: number;
}

/** The images shown smaller than their own size, by image. */
const fitted = new WeakMap<ImageElementBox, Fitted>();
/** The same images, to go through as the document is written; weakly held, so a closed document's go. */
const fittedRefs = new Set<WeakRef<ImageElementBox>>();
const refs = new WeakMap<ImageElementBox, WeakRef<ImageElementBox>>();

function remember(image: ImageElementBox, entry: Fitted): void {
  fitted.set(image, entry);
  let ref = refs.get(image);
  if (!ref) {
    ref = new WeakRef(image);
    refs.set(image, ref);
  }
  fittedRefs.add(ref);
}

function forget(image: ImageElementBox): void {
  fitted.delete(image);
  const ref = refs.get(image);
  if (ref) fittedRefs.delete(ref);
}

/** The parts of the editor's layout read here (not in its typings). */
interface LayoutParts {
  viewer: unknown;
  documentHelper?: { isWebPrinting?: boolean };
}
interface ViewerArea {
  clientArea: { x: number; width: number };
  clientActiveArea: { x: number };
}

/** The size an image of `width` × `height` is shown at in `room`: fitted to it when wider, in proportion. */
export function fittedSize(width: number, height: number, room: number): { width: number; height: number } | null {
  if (!(room > 0) || !(width > room) || !(height > 0)) return null;
  return { width: room, height: (height * room) / width };
}

/** The image's own size: the one it is shown at, unless it is shown smaller. */
function ownSize(image: ImageElementBox): { width: number; height: number } {
  const entry = fitted.get(image);
  if (!entry) return { width: image.width, height: image.height };
  // Its size changed on screen since it was fitted (resized, or an undo): that is its own size now.
  if (image.width !== entry.shownWidth || image.height !== entry.shownHeight) {
    forget(image);
    return { width: image.width, height: image.height };
  }
  return { width: entry.width, height: entry.height };
}

/** Before the layout places an image: fitted to the room in web layout, its own size otherwise. */
function fitForLayout(layout: LayoutParts, image: ImageElementBox): void {
  const own = ownSize(image);
  const viewer = layout.viewer;
  // In the line of text (not floating). The editor's isInlineImage is false for these too: its layout reads the wrapping.
  const inline = image.textWrappingStyle === 'Inline';
  const web = viewer instanceof WebLayoutViewer && !layout.documentHelper?.isWebPrinting && inline;
  if (web) {
    const { clientArea, clientActiveArea } = viewer as unknown as ViewerArea;
    const left = clientArea.x + clientArea.width - clientActiveArea.x;
    const room = left >= clientArea.width * MIN_ROOM ? left : clientArea.width;
    const size = fittedSize(own.width, own.height, room);
    if (size) {
      image.width = size.width;
      image.height = size.height;
      remember(image, { ...own, shownWidth: size.width, shownHeight: size.height });
      return;
    }
  }
  if (fitted.has(image)) {
    image.width = own.width;
    image.height = own.height;
    forget(image);
  }
}

/** Runs `write` with every fitted image at its own size, then shows them fitted again. */
function atOwnSize<T>(write: () => T): T {
  const shown: [ImageElementBox, Fitted][] = [];
  for (const ref of fittedRefs) {
    const image = ref.deref();
    const entry = image && fitted.get(image);
    // Gone from the document (deleted, its document closed).
    if (!image || !entry || !image.line) {
      fittedRefs.delete(ref);
      continue;
    }
    if (image.width !== entry.shownWidth || image.height !== entry.shownHeight) continue;
    image.width = entry.width;
    image.height = entry.height;
    shown.push([image, entry]);
  }
  try {
    return write();
  } finally {
    for (const [image, entry] of shown) {
      image.width = entry.shownWidth;
      image.height = entry.shownHeight;
    }
  }
}

type Method = (this: unknown, ...args: unknown[]) => unknown;

/** Replaces a prototype's method by `wrap(original)`, if it has that method. */
function patch(target: object, name: string, wrap: (original: Method) => Method): void {
  const proto = target as Record<string, unknown>;
  const original = proto[name];
  if (typeof original !== 'function') {
    console.warn(`[DICOM Desk] Document Editor: ${name} not found; images keep their size in web layout.`);
    return;
  }
  proto[name] = wrap(original as Method);
}

let done = false;

/** Fits images to the width in web layout (see above). Repeated calls do nothing. */
export function fitImagesInWebLayout(): void {
  if (done) return;
  done = true;

  patch(Layout.prototype, 'layoutElement', (original) =>
    function (this: unknown, ...args: unknown[]) {
      const [element] = args;
      if (element instanceof ImageElementBox) {
        try {
          fitForLayout(this as LayoutParts, element);
        } catch (error) {
          console.warn('[DICOM Desk] Could not fit an image to the width', error);
        }
      }
      return original.apply(this, args);
    },
  );

  // The draft (serialize), copying and the Word file all write the document through here.
  patch(SfdtExport.prototype, 'write', (original) =>
    function (this: unknown, ...args: unknown[]) {
      return atOwnSize(() => original.apply(this, args));
    },
  );

  patch(ImageElementBox.prototype, 'clone', (original) =>
    function (this: unknown, ...args: unknown[]) {
      const copy = original.apply(this, args);
      const entry = fitted.get(this as ImageElementBox);
      if (copy instanceof ImageElementBox && entry && (this as ImageElementBox).width === entry.shownWidth) {
        copy.width = entry.width;
        copy.height = entry.height;
      }
      return copy;
    },
  );
}
