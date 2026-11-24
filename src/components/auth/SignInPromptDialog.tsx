'use client';

import { HardDrive, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { LogoMark } from '@/components/app/Logo';
import { Button, IconButton } from '@/components/ui/Button';
import { useAuthStore } from '@/store/authStore';
import { useViewerStore } from '@/store/viewerStore';

/**
 * Offered once after files were added while signed out: an account keeps the
 * study list between visits. Uses the native <dialog> (focus trap and Esc).
 */
export function SignInPromptDialog() {
  const open = useAuthStore((s) => s.isSignInPromptOpen);
  const close = useAuthStore((s) => s.closeSignInPrompt);
  const openDialog = useAuthStore((s) => s.openDialog);
  const studies = useViewerStore((s) => s.studies);
  const openStudy = useViewerStore((s) => s.openStudy);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const choose = (mode: 'signIn' | 'register') => {
    close();
    openDialog(mode);
  };

  // With one study loaded, continuing without an account opens it; with several, the list stays.
  const openWithoutSignIn = () => {
    close();
    if (studies.length === 1) openStudy(studies[0]!.studyInstanceUID);
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="sign-in-prompt-title"
      onClose={close}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
      className="m-auto w-[min(26rem,94vw)] flex-col overflow-hidden rounded-xl border border-line bg-panel p-0 text-fg shadow-2xl backdrop:bg-black/65 open:flex"
    >
      <div className="flex justify-end px-1.5 pt-1.5">
        <IconButton icon={X} label="Close" onClick={close} />
      </div>
      <div className="flex flex-col items-center px-6 pb-6 text-center">
        <LogoMark className="size-10" />
        <h2 id="sign-in-prompt-title" className="mt-3 text-base font-semibold">
          Keep your studies for next time
        </h2>
        <p className="mt-2 text-[13px] leading-relaxed text-fg-muted">
          Your studies are open now, but the list is cleared when you leave this page. Sign in or create an account to
          keep it on this device.
        </p>
        <p className="mt-3 flex items-start gap-2 text-left text-xs leading-relaxed text-fg-muted">
          <HardDrive aria-hidden className="mt-0.5 size-4 shrink-0 text-accent" strokeWidth={1.75} />
          Only the list is saved here. Your images are never uploaded.
        </p>
        <div className="mt-5 flex w-full flex-col gap-2">
          <Button variant="primary" onClick={() => choose('register')}>
            Create account
          </Button>
          <Button variant="secondary" onClick={() => choose('signIn')}>
            Sign in
          </Button>
          <Button variant="ghost" onClick={openWithoutSignIn}>
            {studies.length === 1 ? 'Open without signing in' : 'Continue without signing in'}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
