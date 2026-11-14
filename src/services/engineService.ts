import { initCornerstone } from '@/lib/cornerstone/initCornerstone';
import { useViewerStore } from '@/store/viewerStore';

/**
 * Starts Cornerstone3D and mirrors its readiness into application state.
 * Safe to call repeatedly: it is a no-op while starting or once ready, and
 * retries after a failure.
 */
export function startEngine(): void {
  const { engine, setEngineState } = useViewerStore.getState();
  if (engine.status === 'initializing' || engine.status === 'ready') return;

  setEngineState({ status: 'initializing' });
  initCornerstone().then(
    (environment) =>
      setEngineState({
        status: 'ready',
        backend: environment.backend,
        renderer: environment.renderer,
        softwareRasterizer: environment.softwareRasterizer,
      }),
    (error: unknown) => {
      console.error('[DICOM Desk] Cornerstone3D initialisation failed', error);
      setEngineState({
        status: 'failed',
        message:
          'The imaging engine could not be started, so images cannot be displayed. Reload the page to try again, or use a current version of Chrome, Edge, Firefox or Safari.',
      });
    },
  );
}
