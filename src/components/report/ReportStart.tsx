'use client';

import { FileText, LayoutTemplate, LoaderCircle, LogIn } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import type { TemplateSummary } from '@/lib/templates/template';
import { rankTemplates } from '@/lib/templates/templateList';
import { reportFieldsForStudy } from '@/services/reportService';
import { fetchTemplates } from '@/services/templateService';
import { useAuthStore } from '@/store/authStore';
import type { DicomStudy } from '@/types/dicom';

function Choice({
  title,
  detail,
  busy,
  disabled,
  onChoose,
}: {
  title: string;
  detail: string;
  busy: boolean;
  disabled: boolean;
  onChoose: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        disabled={disabled}
        onClick={onChoose}
        className={cn(
          'flex w-full items-center gap-3 rounded-lg border border-line px-3 py-2.5 text-left transition-colors',
          'hover:border-accent/60 hover:bg-raised focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-60',
        )}
      >
        {busy ? (
          <LoaderCircle aria-hidden className="size-4 shrink-0 animate-spin text-accent" />
        ) : (
          <FileText aria-hidden className="size-4 shrink-0 text-fg-faint" strokeWidth={1.6} />
        )}
        <span className="min-w-0">
          <span className="block truncate text-[13px] font-medium text-fg">{title}</span>
          <span className="block truncate text-xs text-fg-muted">{detail}</span>
        </span>
      </button>
    </li>
  );
}

/**
 * The first step of a study's report: choose what it starts from, the
 * standard report or one of the user's report templates. The patient and
 * exam details are filled into the fields either way.
 */
export function ReportStart({
  study,
  onStart,
}: {
  study: DicomStudy;
  /** Null for the standard report. Resolves once the report is open (or failed). */
  onStart: (templateId: string | null) => Promise<void>;
}) {
  const signedIn = useAuthStore((s) => s.status === 'signedIn');
  const openDialog = useAuthStore((s) => s.openDialog);
  const [templates, setTemplates] = useState<TemplateSummary[] | 'loading' | { error: string }>('loading');
  const [starting, setStarting] = useState<string | null | undefined>(undefined);
  const [bodyPart] = useState(() => {
    const value = reportFieldsForStudy(study.studyInstanceUID)?.BodyPart;
    return value && value !== '—' ? value : null;
  });

  useEffect(() => {
    if (!signedIn) return;
    void fetchTemplates({ type: 'Report', active: true }).then((result) =>
      setTemplates(result.ok ? result.value : { error: result.message }),
    );
  }, [signedIn]);

  const start = async (templateId: string | null) => {
    setStarting(templateId);
    try {
      await onStart(templateId);
    } finally {
      setStarting(undefined);
    }
  };
  const busy = starting !== undefined;
  const ranked = Array.isArray(templates) ? rankTemplates(templates, study.modalities, bodyPart) : null;
  const choice = (t: TemplateSummary) => (
    <Choice
      key={t.id}
      title={t.name}
      detail={[t.modality, t.bodyPart, t.title].filter(Boolean).join(' · ')}
      busy={starting === t.id}
      disabled={busy}
      onChoose={() => void start(t.id)}
    />
  );

  return (
    <div className="h-full overflow-y-auto p-4">
      <h3 className="text-[15px] font-semibold">Start the report</h3>
      <p className="mt-1 text-[13px] leading-relaxed text-fg-muted">
        Choose what it starts from. The patient and exam details ({study.modalities.join(', ') || 'study'}
        {bodyPart ? `, ${bodyPart}` : ''}) are filled in.
      </p>

      <ul className="mt-4 space-y-2">
        <Choice
          title="Standard report"
          detail="Patient and exam, history, technique, comparison, findings, impression"
          busy={starting === null}
          disabled={busy}
          onChoose={() => void start(null)}
        />
      </ul>

      {!signedIn ? (
        <div className="mt-5 rounded-lg border border-dashed border-line p-3 text-[13px] text-fg-muted">
          <p>Sign in to start from your own report templates.</p>
          <Button size="sm" icon={LogIn} className="mt-2" onClick={() => openDialog('signIn')}>
            Sign in
          </Button>
        </div>
      ) : templates === 'loading' ? (
        <p className="mt-5 flex items-center gap-2 text-[13px] text-fg-muted">
          <LoaderCircle aria-hidden className="size-4 animate-spin" /> Loading your templates…
        </p>
      ) : !Array.isArray(templates) ? (
        <p className="mt-5 text-[13px] text-fg-muted">{templates.error}</p>
      ) : templates.length === 0 ? (
        <p className="mt-5 flex items-start gap-2 text-[13px] leading-relaxed text-fg-muted">
          <LayoutTemplate aria-hidden className="mt-0.5 size-4 shrink-0" strokeWidth={1.6} />
          No active report templates yet. Create them on the Templates page, from the study list.
        </p>
      ) : (
        <>
          {ranked && ranked.suggested.length > 0 && (
            <section aria-label="Suggested templates" className="mt-5">
              <h4 className="mb-2 text-[11px] font-semibold tracking-wider text-fg-muted uppercase">Suggested for this study</h4>
              <ul className="space-y-2">{ranked.suggested.map(choice)}</ul>
            </section>
          )}
          {ranked && ranked.others.length > 0 && (
            <section aria-label="Other templates" className="mt-5">
              <h4 className="mb-2 text-[11px] font-semibold tracking-wider text-fg-muted uppercase">Other templates</h4>
              <ul className="space-y-2">{ranked.others.map(choice)}</ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
