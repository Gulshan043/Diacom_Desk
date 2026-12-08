'use client';

import { FileText, LayoutTemplate, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { IconButton } from '@/components/ui/Button';
import type { TemplateSummary } from '@/lib/templates/template';
import { rankTemplates } from '@/lib/templates/templateList';
import { reportFieldsForStudy } from '@/services/reportService';
import { fetchTemplates } from '@/services/templateService';
import { useAuthStore } from '@/store/authStore';
import type { DicomStudy } from '@/types/dicom';

/** The select's value for the standard report (a template id is never empty). */
export const STANDARD_REPORT = 'standard';

/** The user's active report templates, suggested ones for the study first; none when signed out or on error. */
function useReportTemplates(study: DicomStudy | null): TemplateSummary[] {
  const signedIn = useAuthStore((s) => s.status === 'signedIn');
  const [templates, setTemplates] = useState<TemplateSummary[]>([]);

  useEffect(() => {
    if (!signedIn) return;
    let stale = false;
    void fetchTemplates({ type: 'Report', active: true }).then((result) => {
      if (!stale) setTemplates(result.ok ? result.value : []);
    });
    return () => {
      stale = true;
    };
  }, [signedIn]);

  if (!signedIn || !study) return [];
  const bodyPart = reportFieldsForStudy(study.studyInstanceUID)?.BodyPart;
  const ranked = rankTemplates(templates, study.modalities, bodyPart && bodyPart !== '—' ? bodyPart : null);
  return [...ranked.suggested, ...ranked.others];
}

const fieldClass =
  'flex h-7 min-w-0 flex-1 items-center gap-1.5 rounded-md border border-line bg-panel px-2 focus-within:border-accent focus-within:ring-1 focus-within:ring-accent';

/**
 * The report panel's top row: the template the report starts from (choosing
 * another starts it over), the report's name (the patient's by default, used
 * when it is printed or exported) and Close.
 */
export function ReportHeader({
  study,
  templateId,
  onTemplate,
  name,
  defaultName,
  onName,
  onClose,
}: {
  study: DicomStudy | null;
  /** The template of the report being written: STANDARD_REPORT, a template id, or null before one is chosen. */
  templateId: string | null;
  onTemplate: (templateId: string) => void;
  name: string;
  defaultName: string;
  onName: (name: string) => void;
  onClose: () => void;
}) {
  const templates = useReportTemplates(study);
  // A template no longer listed (deactivated meanwhile) still shows as the report's.
  const known = templateId === null || templateId === STANDARD_REPORT || templates.some((t) => t.id === templateId);

  return (
    <div className="flex h-11 shrink-0 items-center gap-2 border-b border-line pr-1.5 pl-4">
      <label className={fieldClass} title="The template the report starts from">
        <LayoutTemplate aria-hidden className="size-3.5 shrink-0 text-fg-faint" strokeWidth={1.75} />
        <select
          aria-label="Report template"
          disabled={!study}
          value={templateId ?? ''}
          onChange={(event) => event.target.value && onTemplate(event.target.value)}
          className="h-full min-w-0 flex-1 cursor-pointer truncate bg-transparent text-[13px] text-fg outline-none disabled:cursor-default"
        >
          <option value="" disabled>
            Select Template
          </option>
          <option value={STANDARD_REPORT}>Standard report</option>
          {templates.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
          {!known && <option value={templateId}>Current template</option>}
        </select>
      </label>
      <label className={fieldClass} title="The report's name, used when it is printed or exported">
        <FileText aria-hidden className="size-3.5 shrink-0 text-fg-faint" strokeWidth={1.75} />
        <span aria-hidden className="-ml-1 self-start pt-0.5 text-[11px] leading-none text-danger">
          *
        </span>
        <input
          aria-label="Report name"
          required
          disabled={!study}
          value={name}
          placeholder={defaultName || 'Report name'}
          onChange={(event) => onName(event.target.value)}
          // An emptied name goes back to the patient's.
          onBlur={() => !name.trim() && onName(defaultName)}
          // The viewer's shortcuts (arrows, Home, End…) are not for this field.
          onKeyDown={(event) => event.stopPropagation()}
          className="h-full min-w-0 flex-1 truncate bg-transparent text-[13px] text-fg outline-none placeholder:text-fg-faint"
        />
      </label>
      <IconButton icon={X} label="Close report" onClick={onClose} />
    </div>
  );
}
