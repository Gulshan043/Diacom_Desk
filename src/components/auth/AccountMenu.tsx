'use client';

import { ChevronDown, LogOut } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { signOut } from '@/services/authService';
import { useAuthStore } from '@/store/authStore';

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? [parts[0]![0], parts.at(-1)![0]] : [parts[0]?.[0], parts[0]?.[1]];
  return letters.filter(Boolean).join('').toUpperCase() || '?';
}

/** The signed-in user's menu: who is signed in, and Sign out. */
function UserMenu({ name, email }: { name: string; email: string }) {
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`Account: ${name}`}
        onClick={() => setOpen((o) => !o)}
        className="flex h-8 items-center gap-2 rounded-md pr-1.5 pl-1 text-[13px] text-fg-muted transition-colors hover:bg-raised hover:text-fg focus-visible:outline-2 focus-visible:outline-accent"
      >
        <span
          aria-hidden
          className="grid size-6 place-items-center rounded-full bg-accent-soft text-[10px] font-semibold text-accent"
        >
          {initials(name)}
        </span>
        <span className="max-w-[10rem] truncate max-sm:hidden">{name}</span>
        <ChevronDown aria-hidden className="size-3.5" />
      </button>
      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label="Account"
          className="absolute top-full right-0 z-40 mt-1.5 w-64 overflow-hidden rounded-lg border border-line bg-panel shadow-2xl"
        >
          <div className="border-b border-line px-3.5 py-3">
            <p className="truncate text-[13px] font-medium text-fg">{name}</p>
            <p className="truncate text-xs text-fg-muted">{email}</p>
          </div>
          <button
            type="button"
            role="menuitem"
            disabled={signingOut}
            onClick={async () => {
              setSigningOut(true);
              await signOut();
              setSigningOut(false);
              setOpen(false);
            }}
            className="flex w-full items-center gap-2 px-3.5 py-2.5 text-left text-[13px] text-fg-muted transition-colors hover:bg-raised hover:text-fg focus-visible:bg-raised focus-visible:outline-none disabled:opacity-50"
          >
            <LogOut aria-hidden className="size-4" strokeWidth={1.75} />
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}

/** Header account controls: Sign in and Create account, or the signed-in user's menu. */
export function AccountMenu() {
  const status = useAuthStore((s) => s.status);
  const user = useAuthStore((s) => s.user);
  const openDialog = useAuthStore((s) => s.openDialog);

  // Nothing until the session is known, so the header does not flicker.
  if (status === 'unknown') return null;
  if (status === 'signedIn' && user) return <UserMenu name={user.name} email={user.email} />;
  return (
    <div className="flex items-center gap-1.5 max-sm:gap-0.5">
      <Button variant="ghost" size="sm" className="max-sm:px-2" onClick={() => openDialog('signIn')}>
        Sign in
      </Button>
      <Button variant="secondary" size="sm" className="max-sm:px-2" onClick={() => openDialog('register')}>
        Create account
      </Button>
    </div>
  );
}
