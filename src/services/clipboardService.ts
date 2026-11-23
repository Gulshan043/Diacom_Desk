import { canCopyImages, copyViewportImage } from '@/lib/cornerstone/captureImage';
import { useViewerStore } from '@/store/viewerStore';

/**
 * Copies a viewport's image to the clipboard and says how it went in a toast.
 * Must be started from a click or tap: browsers only allow clipboard writes
 * during a user action. Nothing leaves the device; the clipboard is local.
 */
export async function copyImageToClipboard(element: HTMLElement): Promise<void> {
  const { showToast } = useViewerStore.getState();
  if (!canCopyImages()) {
    showToast('This browser cannot copy images to the clipboard.');
    return;
  }
  try {
    await copyViewportImage(element);
    showToast('Image copied to the clipboard.');
  } catch (error) {
    console.warn('[DICOM Desk] Could not copy the image', error);
    showToast(
      error instanceof DOMException && error.name === 'NotAllowedError'
        ? 'The browser did not allow copying to the clipboard.'
        : 'The image could not be copied.',
    );
  }
}
