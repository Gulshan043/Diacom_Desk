'use client';

import { ArrowLeft, FilePlus2, LayoutTemplate, LoaderCircle, LogIn, RotateCcw, Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAppHeaderSlot } from '@/components/app/AppHeader';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import { TEMPLATE_MODALITIES, type TemplateModality, type TemplateSummary } from '@/lib/templates/template';
import { NO_TEMPLATE_FILTERS, filterTemplates, type TemplateFilters as Filters } from '@/lib/templates/templateList';
import { fetchTemplates } from '@/services/templateService';
import { useAuthStore } from '@/store/authStore';
import { useViewerStore } from '@/store/viewerStore';
import { TemplateEditorPage, type TemplatePageTarget } from './TemplateEditorPage';

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });

const filterSelect =
  'h-8 rounded-md border border-line-strong bg-sunken px-2 text-xs text-fg focus:border-accent focus:outline-none';

function TemplateList({
  templates,
  state,
  onReload,
  onOpen,
  onNew,
}: {
  templates: TemplateSummary[];
  state: 'loading' | 'ready' | { error: string };
  onReload: () => void;
  onOpen: (id: string) => void;
  onNew: () => void;
}) {
  const [filters, setFilters] = useState<Filters>(NO_TEMPLATE_FILTERS);
  const shown = useMemo(() => filterTemplates(templates, filters), [templates, filters]);
  const setFilter = <K extends keyof Filters>(key: K, value: Filters[K]) => setFilters((f) => ({ ...f, [key]: value }));
  const headerSlot = useAppHeaderSlot();
  // In the middle of the header where there is room for it; beside the logo, as a template's name is, where not.
  const title = (
    <>
      <span aria-hidden className="h-5 w-px shrink-0 bg-line max-sm:hidden xl:hidden" />
      <h1 className="min-w-0 truncate text-[13px] font-semibold xl:pointer-events-none xl:absolute xl:left-1/2 xl:-translate-x-1/2">
        Report templates
      </h1>
    </>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {headerSlot ? createPortal(title, headerSlot) : <h1 className="sr-only">Report templates</h1>}

      <div className="flex flex-wrap items-center gap-2 border-b border-line bg-panel px-3 py-2">
        <label className="relative min-w-48 flex-1 sm:max-w-80">
          <span className="sr-only">Search templates</span>
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-fg-faint" />
          <input
            type="search"
            value={filters.search}
            onChange={(event) => setFilter('search', event.target.value)}
            placeholder="Search name, body part, title…"
            className="h-8 w-full rounded-md border border-line-strong bg-sunken pr-2 pl-8 text-xs text-fg placeholder:text-fg-faint focus:border-accent focus:outline-none"
          />
        </label>
        <select aria-label="Template type" value={filters.type} onChange={(e) => setFilter('type', e.target.value as Filters['type'])} className={filterSelect}>
          <option value="">All types</option>
          <option value="Report">Report</option>
          <option value="Master">Master</option>
        </select>
        <select
          aria-label="Modality"
          value={filters.modality}
          onChange={(e) => setFilter('modality', e.target.value as Filters['modality'])}
          className={filterSelect}
        >
          <option value="">All modalities</option>
          {(Object.keys(TEMPLATE_MODALITIES) as TemplateModality[]).map((code) => (
            <option key={code} value={code}>
              {code}
            </option>
          ))}
        </select>
        <select aria-label="Status" value={filters.status} onChange={(e) => setFilter('status', e.target.value as Filters['status'])} className={filterSelect}>
          <option value="">Any status</option>
          <option value="active">Active</option>
          <option value="inactive">In-Active</option>
        </select>
        <span className="ml-auto text-xs text-fg-faint tabular-nums">
          {state === 'ready' && `${shown.length} of ${templates.length}`}
        </span>
        <Button variant="primary" icon={FilePlus2} onClick={onNew}>
          New template
        </Button>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        {state === 'loading' ? (
          <p className="flex items-center gap-2 p-6 text-[13px] text-fg-muted">
            <LoaderCircle aria-hidden className="size-4 animate-spin" /> Loading templates…
          </p>
        ) : typeof state === 'object' ? (
          <div className="flex flex-col items-start gap-3 p-6">
            <p className="text-[13px] text-fg-muted">{state.error}</p>
            <Button icon={RotateCcw} onClick={onReload}>
              Try again
            </Button>
          </div>
        ) : templates.length === 0 ? (
          <div className="mx-auto mt-16 max-w-md p-6 text-center">
            <LayoutTemplate aria-hidden className="mx-auto size-8 text-fg-faint" strokeWidth={1.5} />
            <h2 className="mt-3 text-[15px] font-semibold">No templates yet</h2>
            <p className="mt-2 text-[13px] leading-relaxed text-fg-muted">
              Start with a <strong className="text-fg">Master</strong> template (your letterhead and layout), then add{' '}
              <strong className="text-fg">Report</strong> templates on it for each modality and body part.
            </p>
            <Button variant="primary" icon={FilePlus2} className="mt-4" onClick={onNew}>
              New template
            </Button>
          </div>
        ) : shown.length === 0 ? (
          <p className="p-6 text-[13px] text-fg-muted">No templates match these filters.</p>
        ) : (
          <table className="w-full min-w-4xl border-collapse text-left text-[13px]">
            <thead className="sticky top-0 z-10 bg-panel text-xs text-fg-muted">
              <tr className="border-b border-line">
                {['Name', 'Type', 'Modality', 'Body part', 'Master', 'Doctor', 'Status', 'Updated'].map((heading) => (
                  <th key={heading} scope="col" className="px-3 py-2 font-medium">
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((t) => (
                <tr key={t.id} className="border-b border-line/70 hover:bg-raised">
                  <td className="px-3 py-2">
                    <button
                      type="button"
                      onClick={() => onOpen(t.id)}
                      className="text-left font-medium text-fg hover:text-accent hover:underline focus-visible:outline-2 focus-visible:outline-accent"
                    >
                      {t.name}
                    </button>
                    <span className="ml-2 inline-flex gap-1 align-middle">
                      {t.isGeneric && <span className="rounded bg-accent-soft px-1.5 text-[10px] text-accent">Generic</span>}
                      {!t.canEdit && <span className="rounded border border-line px-1.5 text-[10px] text-fg-faint">Read only</span>}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-fg-muted">{t.type}</td>
                  <td className="px-3 py-2 text-fg-muted" title={t.modality ? TEMPLATE_MODALITIES[t.modality] : 'Every modality'}>
                    {t.modality ?? '—'}
                  </td>
                  <td className="px-3 py-2 text-fg-muted">{t.bodyPart || '—'}</td>
                  <td className="max-w-48 truncate px-3 py-2 text-fg-muted">{t.masterTemplateName ?? '—'}</td>
                  <td className="px-3 py-2 text-fg-muted">{t.doctorName ?? '—'}</td>
                  <td className="px-3 py-2">
                    <span className={cn('text-xs font-medium', t.active ? 'text-accent' : 'text-fg-faint')}>
                      {t.active ? 'Active' : 'In-Active'}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-fg-muted tabular-nums">{formatDate(t.updatedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function SignedOut() {
  const openDialog = useAuthStore((s) => s.openDialog);
  const showStudyList = useViewerStore((s) => s.showStudyList);
  return (
    <div className="mx-auto mt-20 max-w-md p-6 text-center">
      <LayoutTemplate aria-hidden className="mx-auto size-8 text-fg-faint" strokeWidth={1.5} />
      <h1 className="mt-3 text-[15px] font-semibold">Sign in to use report templates</h1>
      <p className="mt-2 text-[13px] leading-relaxed text-fg-muted">
        Templates are saved to your account, so they are there on any computer. They hold no patient data.
      </p>
      <div className="mt-4 flex justify-center gap-2">
        <Button icon={ArrowLeft} onClick={showStudyList}>
          Studies
        </Button>
        <Button variant="primary" icon={LogIn} onClick={() => openDialog('signIn')}>
          Sign in
        </Button>
      </div>
    </div>
  );
}

/**
 * The report templates page: the list, or one template open in the editor.
 * Needs a signed-in user (templates are stored with their account).
 */
export function TemplatesView() {
  const authStatus = useAuthStore((s) => s.status);
  const userId = useAuthStore((s) => s.user?.id ?? null);

  if (authStatus === 'unknown') {
    return (
      <p className="flex items-center gap-2 p-6 text-[13px] text-fg-muted">
        <LoaderCircle aria-hidden className="size-4 animate-spin" /> Checking your account…
      </p>
    );
  }
  if (authStatus === 'signedOut' || !userId) return <SignedOut />;
  // Each user has their own list: another user starts afresh.
  return <UserTemplates key={userId} />;
}

function UserTemplates() {
  const [page, setPage] = useState<{ target: TemplatePageTarget; key: number } | null>(null);
  const [templates, setTemplates] = useState<TemplateSummary[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | { error: string }>('loading');

  const show = (result: Awaited<ReturnType<typeof fetchTemplates>>) => {
    if (result.ok) {
      setTemplates(result.value);
      setState('ready');
    } else {
      setState({ error: result.message });
    }
  };

  const reload = () => {
    // A list on screen stays while it refreshes; an error gives way to the spinner.
    setState((current) => (current === 'ready' ? current : 'loading'));
    void fetchTemplates().then(show);
  };

  useEffect(() => {
    void fetchTemplates().then(show);
  }, []);

  if (page) {
    return (
      <TemplateEditorPage
        key={page.key}
        target={page.target}
        onBack={() => setPage(null)}
        onChanged={reload}
      />
    );
  }
  return (
    <TemplateList
      templates={templates}
      state={state}
      onReload={reload}
      onOpen={(id) => setPage({ target: { kind: 'open', id }, key: Date.now() })}
      onNew={() => setPage({ target: { kind: 'new' }, key: Date.now() })}
    />
  );
}
