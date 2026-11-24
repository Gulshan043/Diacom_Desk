import { useAuthStore } from '@/store/authStore';

const OFFER_KEY = 'dicom-desk:sign-in-offered';

/**
 * After files were added: offers an account to a signed-out user, once per
 * browser session, so the study list can be kept between visits.
 */
export function offerSignIn(): void {
  if (useAuthStore.getState().status !== 'signedOut') return;
  try {
    if (sessionStorage.getItem(OFFER_KEY)) return;
    sessionStorage.setItem(OFFER_KEY, '1');
  } catch {
    // Storage blocked: offer anyway, this once.
  }
  useAuthStore.getState().openSignInPrompt();
}
