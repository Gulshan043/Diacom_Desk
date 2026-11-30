'use client';

import { useEffect } from 'react';
import { commandForKey } from '@/lib/shortcuts';
import {
  deleteSelectedMeasurements,
  goToImage,
  redoMeasurement,
  resetView,
  stepImage,
  toggleCine,
  toggleInvert,
  toggleTool,
  transformView,
  undoMeasurement,
} from '@/services/viewerService';
import { toggleMpr } from '@/services/mprService';
import { useViewerStore } from '@/store/viewerStore';

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

/** Window-level keyboard shortcuts for the viewer, active while it is shown. */
export function useViewerShortcuts(): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // event.defaultPrevented is deliberately not checked: Cornerstone's
      // viewport element calls preventDefault() on every keydown while it has
      // focus (to track modifier keys), which is exactly after the user has
      // clicked or dragged on the image.
      if (isTypingTarget(event.target)) return;
      // A modal (the import report) owns the keyboard while open.
      if (document.querySelector('dialog[open]')) return;
      const command = commandForKey(event, useViewerStore.getState().mpr ? 'mpr' : 'stack');
      if (!command) return;
      // Space on a focused button presses it.
      if (command.type === 'cine' && event.target instanceof HTMLButtonElement) return;
      event.preventDefault();

      switch (command.type) {
        case 'tool':
          // A held key repeats; toggling on every repeat would flicker.
          if (!event.repeat) toggleTool(command.tool);
          break;
        case 'transform':
          // One quarter turn or flip per press, not a spin while the key is held.
          if (!event.repeat) transformView(command.action);
          break;
        case 'invert':
          toggleInvert();
          break;
        case 'reset':
          resetView();
          break;
        case 'mpr':
          if (!event.repeat) toggleMpr();
          break;
        case 'cine':
          if (!event.repeat) toggleCine();
          break;
        case 'deleteSelected':
          deleteSelectedMeasurements();
          break;
        // A held key repeats the step, as in editors.
        case 'undo':
          undoMeasurement();
          break;
        case 'redo':
          redoMeasurement();
          break;
        case 'step':
          stepImage(command.delta);
          break;
        case 'first':
          goToImage(0);
          break;
        case 'last':
          // Clamped to the last image of the series (or the last slice of an MPR plane).
          goToImage(Number.MAX_SAFE_INTEGER);
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
