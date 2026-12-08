import { Crop, Expand, Lasso, ScanText, type LucideIcon } from 'lucide-react';
import type { KeyImageKind } from '@/store/viewerStore';

/** The ways to take a key image, as the Key image menu offers them and the Key images dialog names them. */
export const KEY_IMAGE_KINDS: Record<
  KeyImageKind,
  {
    label: string;
    /** What it captures, for a tooltip or a list. */
    description: string;
    icon: LucideIcon;
  }
> = {
  selection: { label: 'Selection', description: 'Drag a rectangle over the part of the image to keep', icon: Crop },
  full: { label: 'Full image', description: 'The whole image as shown, with its measurements', icon: Expand },
  details: {
    label: 'With patient details',
    description: 'The whole image with the patient and study text shown over it',
    icon: ScanText,
  },
  freeform: { label: 'Freeform', description: 'Draw around the part of the image to keep', icon: Lasso },
};

/** The menu's order. */
export const KEY_IMAGE_KIND_ORDER: readonly KeyImageKind[] = ['selection', 'full', 'details', 'freeform'];
