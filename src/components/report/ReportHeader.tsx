'use client';

import { FileText, LayoutTemplate, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { IconButton } from '@/components/ui/Button';
import { Select, type SelectOption } from '@/components/ui/Select';
import type { TemplateSummary } from '@/lib/templates/template';
import { templatesForStudy } from '@/lib/templates/templateList';
import { reportFieldsForStudy } from '@/services/reportService';
import { fetchTemplates } from '@/services/templateService';
import { useAuthStore } from '@/store/authStore';
import type { DicomStudy } from '@/types/dicom';

/** The select's value for the standard report (a template id is never empty). */
export const STANDARD_REPORT = 'standard';

/**
 * The user's active report templates (all), and those for the study's modality, the ones for its body part
 * first (forStudy); none when signed out or on error.
 */
function useReportTemplates(study: DicomStudy | null): { all: TemplateSummary[]; forStudy: TemplateSummary[] } {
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

  if (!signedIn || !study) return { all: [], forStudy: [] };
  const bodyPart = reportFieldsForStudy(study.studyInstanceUID)?.BodyPart;
  return {
    all: templates,
    forStudy: templatesForStudy(templates, study.modalities, bodyPart && bodyPart !== '—' ? bodyPart : null),
  };
}

/** As the template's Select beside it: in the blue of the editor's chosen tab, a ring added while in use. */
const fieldClass =
  'flex h-7 min-w-0 flex-1 items-center gap-1.5 rounded-md border border-accent/60 bg-panel px-2 transition-colors hover:border-accent focus-within:border-accent focus-within:ring-1 focus-within:ring-accent';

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
  // The report's template still shows when it is not one for the study (or no longer listed: deactivated meanwhile).
  const listed =
    templateId === null || templateId === STANDARD_REPORT || templates.forStudy.some((t) => t.id === templateId);
  const current = listed ? null : templates.all.find((t) => t.id === templateId);
  const options: SelectOption[] = [
    { value: STANDARD_REPORT, label: 'Standard report' },
    ...templates.forStudy.map((t) => ({ value: t.id, label: t.name })),
    ...(!listed && templateId !== null ? [{ value: templateId, label: current?.name ?? 'Current template' }] : []),
  ];

  return (
    <div className="flex h-11 shrink-0 items-center gap-2 border-b border-line pr-1.5 pl-4">
      <Select
        label="Report template"
        title="The template the report starts from"
        icon={LayoutTemplate}
        placeholder="Select Template"
        value={templateId}
        options={options}
        disabled={!study}
        onChange={onTemplate}
        className="flex-1"
      />
      <label className={fieldClass} title="The report's name, used when it is printed or exported">
        <FileText aria-hidden className="size-3.5 shrink-0 text-accent" strokeWidth={1.75} />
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
