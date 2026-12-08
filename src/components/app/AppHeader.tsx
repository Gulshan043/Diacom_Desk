'use client';

import { FileText, LayoutList, LayoutTemplate, X, type LucideIcon } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { AccountMenu } from '@/components/auth/AccountMenu';
import { Button, IconButton } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import { clearDataset } from '@/services/intakeService';
import { useViewerStore } from '@/store/viewerStore';
import { EngineStatusBadge } from './EngineStatusBadge';
import { Logo } from './Logo';

function ImportReportButton() {
  const issueCount = useViewerStore((s) => s.issues.length);
  const hasErrors = useViewerStore((s) => s.issues.some((issue) => issue.severity === 'error'));
  const setOpen = useViewerStore((s) => s.setImportReportOpen);
  const label = issueCount > 0 ? `Import report (${issueCount} files not loaded)` : 'Import report';

  return (
    <span className="relative">
      <IconButton icon={FileText} label={label} className="max-sm:size-7" onClick={() => setOpen(true)} />
      {issueCount > 0 && (
        <span
          aria-hidden
          className={cn(
            'pointer-events-none absolute -top-0.5 -right-0.5 min-w-4 rounded-full px-1 text-center text-[10px] leading-4 font-semibold tabular-nums',
            hasErrors ? 'bg-danger text-black' : 'bg-warn text-black',
          )}
        >
          {issueCount > 99 ? '99+' : issueCount}
        </span>
      )}
    </span>
  );
}

/** A page of the header's navigation, marked while it is the one shown. */
function PageButton({
  icon,
  text,
  title,
  current,
  onClick,
}: {
  icon: LucideIcon;
  text: string;
  title: string;
  current: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      variant="ghost"
      icon={icon}
      aria-current={current ? 'page' : undefined}
      title={title}
      // On a phone only the icon shows, at the size of the header's other icon buttons.
      className={cn('max-sm:size-7 max-sm:px-0', current && 'bg-accent-soft text-accent hover:bg-accent-soft hover:text-accent')}
      onClick={onClick}
    >
      <span className="max-sm:sr-only">{text}</span>
    </Button>
  );
}

/** The study list and the report templates page, the one shown marked. */
function PageNav() {
  const view = useViewerStore((s) => s.view);
  const showStudyList = useViewerStore((s) => s.showStudyList);
  const showTemplates = useViewerStore((s) => s.showTemplates);
  return (
    <nav aria-label="Pages" className="flex items-center gap-0.5">
      <PageButton icon={LayoutList} text="Studies" title="Study list" current={view === 'studies'} onClick={showStudyList} />
      <PageButton
        icon={LayoutTemplate}
        text="Templates"
        title="Report templates"
        current={view === 'templates'}
        onClick={showTemplates}
      />
    </nav>
  );
}

/** The element in the header beside the logo where a page shows what it is about (a portal target). */
export const APP_HEADER_SLOT_ID = 'app-header-context';

const noSubscription = () => () => {};

/**
 * The header's slot, once it is on the page, for a page to portal into. Read from the DOM: the header
 * may mount in the same render as the page, and React renders the page again once the slot is there.
 */
export function useAppHeaderSlot(): HTMLElement | null {
  return useSyncExternalStore(
    noSubscription,
    () => document.getElementById(APP_HEADER_SLOT_ID),
    () => null,
  );
}

/**
 * Header of the study list and the templates page. The viewer has no header: its logo sits at the
 * top of the series column and its actions are in the toolbar.
 */
export function AppHeader() {
  const hasData = useViewerStore((s) => s.instanceOrder.length > 0 || s.issues.length > 0);
  const isImporting = useViewerStore((s) => s.intake.status === 'running');

  return (
    // Relative: a page may centre its title in it.
    <header className="relative flex h-12 shrink-0 items-center gap-3 border-b border-line bg-panel px-3 max-sm:gap-2 max-sm:px-2">
      <Logo />
      {/* What the page is about (the templates list's title, the template being edited), put here by the page. */}
      <div id={APP_HEADER_SLOT_ID} className="flex min-w-0 items-center gap-2" />
      {/* The upload options sit below the list itself. */}
      <div className="ml-auto flex min-w-0 items-center gap-1.5 max-sm:gap-0.5">
        <EngineStatusBadge />
        {hasData && (
          <>
            <ImportReportButton />
            <IconButton icon={X} label="Close all images" className="max-sm:size-7" disabled={isImporting} onClick={clearDataset} />
          </>
        )}
        <PageNav />
        <span aria-hidden className="mx-1 h-5 w-px bg-line max-sm:hidden" />
        <AccountMenu />
      </div>
    </header>
  );
}
