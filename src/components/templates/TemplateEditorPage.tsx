'use client';

import {
  ArrowLeft,
  Braces,
  ChevronUp,
  Copy,
  Eraser,
  FileText,
  LoaderCircle,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Tag,
  Trash2,
  Upload,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { APP_HEADER_SLOT_ID } from '@/components/app/AppHeader';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { cn } from '@/lib/cn';
import {
  TEMPLATE_LIMITS,
  TEMPLATE_MODALITIES,
  TEMPLATE_TYPES,
  modalityLabel,
  type ReportTemplate,
  type TemplateFieldErrors,
  type TemplateModality,
  type TemplateSummary,
  type TemplateType,
} from '@/lib/templates/template';
import {
  NEW_TEMPLATE_VALUES,
  copyValues,
  formValues,
  sameValues,
  toTemplateInput,
  validateTemplateForm,
  type TemplateFormValues,
} from '@/lib/templates/templateForm';
import {
  createTemplate,
  deleteTemplate,
  // fetchDoctors, type Doctor: for the Doctor Name field, hidden for now.
  fetchTemplate,
  fetchTemplates,
  importWordFile,
  saveTemplate,
} from '@/services/templateService';
import { useViewerStore } from '@/store/viewerStore';
import { EditorStatus } from '@/components/document/EditorStatus';
import type { WordEditorApi } from '@/components/document/WordEditor';
import { REPORT_FIELDS, fieldToken, type ReportFieldKey } from '@/lib/report/fields';
import { IMPORT_ACCEPT, checkImportFile, importKind, readImportedDocument } from '@/lib/templates/importDocument';
import { splitDocument } from '@/lib/templates/letterhead';
import { PanelResizeHandle, TEMPLATE_PANEL_WIDTH_VAR, loadPanelWidth } from './PanelResizeHandle';
import { ImportTargetDialog, type ImportTarget } from './ImportTargetDialog';
import { CheckTile, SegmentField, SelectField, StatusField, TextField } from './TemplateFields';

// The editor is a large library: it loads the first time a template is opened, in the browser only.
const WordEditor = dynamic(() => import('@/components/document/WordEditor').then((m) => m.WordEditor), {
  ssr: false,
  loading: () => <p className="p-4 text-[13px] text-fg-muted">Loading the editor…</p>,
});

const MODALITY_OPTIONS = (Object.keys(TEMPLATE_MODALITIES) as TemplateModality[]).map((code) => ({
  value: code,
  label: modalityLabel(code),
}));
const TYPE_OPTIONS = TEMPLATE_TYPES.map((type) => ({ value: type, label: type }));

export type TemplatePageTarget = { kind: 'open'; id: string } | { kind: 'new' };

type Banner = { tone: 'error' | 'success' | 'info'; text: string; reload?: boolean } | null;
type Confirm = 'leave' | 'cancel' | 'clear' | 'delete' | null;

/** The template's documents: a report template's content, a master's header and footer. A new key loads them again. */
interface Documents {
  content: string;
  header: string;
  footer: string;
  key: number;
}
type DocumentName = Exclude<keyof Documents, 'key'>;

const NO_DOCUMENTS = { content: '', header: '', footer: '' } as const;
const DOCUMENT_NAMES: readonly DocumentName[] = ['content', 'header', 'footer'];

/** Each document's name and what it is for. */
const DOCUMENT_INFO: Record<DocumentName, { title: string; hint: string }> = {
  content: {
    title: 'Template Content',
    hint: "The report's text. Reports started from it get the header and footer of its master template.",
  },
  header: { title: 'Header Body', hint: 'The page header of every report started from a report template on this master.' },
  footer: { title: 'Footer Body', hint: 'The page footer of every report started from a report template on this master.' },
};

/** The report fields a document can hold, inserted at its caret: filled with the study's details when a report starts. */
function InsertField({ label, onInsert }: { label: string; onInsert: (token: string) => void }) {
  return (
    <label className="flex items-center gap-2 text-xs text-fg-muted">
      <Braces aria-hidden className="size-3.5" />
      <span className="whitespace-nowrap @max-[44rem]/editor:sr-only">Insert field</span>
      <select
        aria-label={label}
        title="Fields are filled with the study's details when a report starts from this template"
        value=""
        onChange={(event) => {
          const key = event.target.value as ReportFieldKey;
          if (key) onInsert(fieldToken(key));
        }}
        className="h-7 rounded-md border border-line-strong bg-sunken px-2 text-xs text-fg focus:border-accent focus:outline-none"
      >
        <option value="">Choose…</option>
        {REPORT_FIELDS.map((field) => (
          <option key={field.key} value={field.key}>
            {field.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Picks a Word (.docx, .doc), .sfdt or .txt file to replace a document with (see importDocument.ts). */
function ImportButton({ label, busy, onFile }: { label: string; busy: boolean; onFile: (file: File) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        type="button"
        aria-label={label}
        title="Replace this document with a Word (.docx, .doc), .sfdt (exported from the editor) or .txt file"
        onClick={() => input.current?.click()}
        disabled={busy}
        aria-busy={busy || undefined}
        className="flex h-7 items-center gap-1.5 rounded-md border border-line-strong bg-sunken px-2 text-xs text-fg-muted enabled:hover:border-fg-faint/50 enabled:hover:text-fg focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-70"
      >
        {busy ? (
          <LoaderCircle aria-hidden className="size-3.5 shrink-0 animate-spin" />
        ) : (
          <Upload aria-hidden className="size-3.5 shrink-0" />
        )}
        <span className="whitespace-nowrap @max-[44rem]/editor:sr-only">{busy ? 'Importing…' : 'Import'}</span>
      </button>
      <input
        ref={input}
        type="file"
        accept={IMPORT_ACCEPT}
        hidden
        tabIndex={-1}
        onChange={(event) => {
          const file = event.target.files?.[0];
          // The same file can be picked again.
          event.target.value = '';
          if (file) onFile(file);
        }}
      />
    </>
  );
}

/**
 * One template: its settings (the Add / Edit Template form) and its
 * documents: a report template's Template Content, or a master's Header Body
 * and Footer Body, which reports started from report templates on the master
 * get as their page header and footer. An opened template is read-only until
 * Edit; a new one starts in editing. Leaving with unsaved changes asks first.
 */
export function TemplateEditorPage({
  target,
  onBack,
  onChanged,
}: {
  target: TemplatePageTarget;
  /** Back to the list. */
  onBack: () => void;
  /** A template was saved or deleted: the list should be reloaded. */
  onChanged: () => void;
}) {
  const showToast = useViewerStore((s) => s.showToast);
  const [status, setStatus] = useState<'loading' | 'ready' | { error: string }>(target.kind === 'new' ? 'ready' : 'loading');
  const [template, setTemplate] = useState<ReportTemplate | null>(null);
  const [values, setValues] = useState<TemplateFormValues>(NEW_TEMPLATE_VALUES);
  const [baseline, setBaseline] = useState<TemplateFormValues>(NEW_TEMPLATE_VALUES);
  const [editing, setEditing] = useState(target.kind === 'new');
  const [errors, setErrors] = useState<TemplateFieldErrors>({});
  const [banner, setBanner] = useState<Banner>(null);
  const [saving, setSaving] = useState(false);
  const [docs, setDocs] = useState<Documents>({ ...NO_DOCUMENTS, key: 0 });
  const [docDirty, setDocDirty] = useState(false);
  const [masters, setMasters] = useState<TemplateSummary[]>([]);
  // For the Doctor Name field, hidden for now.
  // const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [confirm, setConfirm] = useState<Confirm>(null);
  /** An imported file waiting for the user to agree to replace the document with it. */
  const [pendingImport, setPendingImport] = useState<{ name: DocumentName; fileName: string; sfdt: string } | null>(null);
  /**
   * A file imported into a master, waiting for the user to choose where it goes: its body (as Header Body or
   * Footer Body), or its own page header and footer (as both).
   */
  const [masterImport, setMasterImport] = useState<{
    fileName: string;
    body: string;
    header: string | null;
    footer: string | null;
    target: ImportTarget;
  } | null>(null);
  /** The document a Word file is being converted for, on the server. */
  const [importing, setImporting] = useState<DocumentName | null>(null);
  /** The settings panel folded to a strip, for a wider editor. */
  const [panelCollapsed, setPanelCollapsed] = useState(false);
  /** A master's document in the editor: its header or its footer. */
  const [masterDocument, setMasterDocument] = useState<'header' | 'footer'>('header');
  /** The settings panel's width beside the editor (from lg), as the user left it. */
  const [panelWidth, setPanelWidth] = useState(loadPanelWidth);
  const panelRef = useRef<HTMLElement>(null);
  /** The app header's slot for the template's name (the page mounts after the header). */
  const [headerSlot] = useState(() => (typeof document === 'undefined' ? null : document.getElementById(APP_HEADER_SLOT_ID)));
  const editors: Record<DocumentName, RefObject<WordEditorApi | null>> = {
    content: useRef<WordEditorApi | null>(null),
    header: useRef<WordEditorApi | null>(null),
    footer: useRef<WordEditorApi | null>(null),
  };

  const isNew = template === null;
  const isMaster = values.type === 'Master';
  const dirty = editing && (isNew || docDirty || !sameValues(values, baseline));
  const canEdit = isNew || template.canEdit;

  /** The documents as they are now: the open editors' (with their unsaved changes), the others as loaded. */
  const currentDocuments = () => ({
    content: editors.content.current?.serialize() ?? docs.content,
    header: editors.header.current?.serialize() ?? docs.header,
    footer: editors.footer.current?.serialize() ?? docs.footer,
  });

  const loadMasters = async () => {
    const result = await fetchTemplates({ type: 'Master' });
    if (result.ok) setMasters(result.value);
  };

  const showTemplate = (loaded: ReportTemplate) => {
    setTemplate(loaded);
    setValues(formValues(loaded));
    setBaseline(formValues(loaded));
    setErrors({});
    setDocDirty(false);
    setDocs((current) => ({ content: loaded.content, header: loaded.header, footer: loaded.footer, key: current.key + 1 }));
    setEditing(false);
    setStatus('ready');
  };

  const load = async (id: string) => {
    setStatus('loading');
    const result = await fetchTemplate(id);
    if (result.ok) showTemplate(result.value);
    else setStatus({ error: result.message });
  };

  // Mounted per target (the list remounts the page with a key), so this runs once per template.
  useEffect(() => {
    void fetchTemplates({ type: 'Master' }).then((result) => {
      if (result.ok) setMasters(result.value);
    });
    // For the Doctor Name field, hidden for now.
    // void fetchDoctors().then((result) => {
    //   if (result.ok) setDoctors(result.value);
    // });
    if (target.kind === 'open') {
      void fetchTemplate(target.id).then((result) => {
        if (result.ok) showTemplate(result.value);
        else setStatus({ error: result.message });
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Closing or reloading the tab with unsaved changes asks the browser's own question.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const set = <K extends keyof TemplateFormValues>(key: K, value: TemplateFormValues[K]) => {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  /** Another type shows other documents: those being edited are kept (as they are now) for switching back. */
  // Every document's editor stays open whatever the type (see documentsCard): switching only shows others.
  const chooseType = (type: TemplateType) => {
    if (type !== values.type) set('type', type);
  };

  const discardChanges = () => {
    if (isNew) {
      onBack();
      return;
    }
    showTemplate(template);
    setBanner(null);
  };

  /** Clear: an empty form (the type kept) and empty documents, to start again. */
  const clear = () => {
    setConfirm(null);
    setValues({ ...NEW_TEMPLATE_VALUES, type: values.type });
    setErrors({});
    setDocs((current) => ({ ...NO_DOCUMENTS, key: current.key + 1 }));
    setDocDirty(!isNew);
    setBanner(null);
  };

  const save = async () => {
    const fieldErrors = validateTemplateForm(values);
    if (Object.keys(fieldErrors).length > 0) {
      setErrors(fieldErrors);
      setPanelCollapsed(false);
      setBanner({ tone: 'error', text: 'Please check the highlighted fields.' });
      return;
    }
    setSaving(true);
    const input = toTemplateInput(values, currentDocuments());
    const result = isNew ? await createTemplate(input) : await saveTemplate(template.id, input, template.version);
    setSaving(false);
    if (!result.ok) {
      if (result.fields) setErrors(result.fields);
      setBanner({ tone: 'error', text: result.message, reload: result.status === 409 });
      return;
    }
    const saved = result.value;
    setTemplate(saved);
    setValues(formValues(saved));
    setBaseline(formValues(saved));
    setErrors({});
    setDocDirty(false);
    // The editors already show these documents; keep them without reloading.
    setDocs((current) => ({ content: saved.content, header: saved.header, footer: saved.footer, key: current.key }));
    setEditing(false);
    setBanner(null);
    showToast(isNew ? 'Template created.' : 'Template saved.');
    if (saved.type === 'Master') void loadMasters();
    onChanged();
  };

  const remove = async () => {
    if (!template) return;
    setConfirm(null);
    const result = await deleteTemplate(template.id);
    if (!result.ok) {
      setBanner({ tone: 'error', text: result.message });
      return;
    }
    showToast('Template deleted.');
    onChanged();
    onBack();
  };

  const duplicate = () => {
    if (!template) return;
    const documents = currentDocuments();
    setTemplate(null);
    setValues(copyValues(template));
    setBaseline(NEW_TEMPLATE_VALUES);
    setDocs((current) => ({ ...documents, key: current.key + 1 }));
    setDocDirty(false);
    setEditing(true);
    setBanner({ tone: 'info', text: 'A copy: change what you need, then submit it as your own template.' });
  };

  const back = () => (dirty ? setConfirm('leave') : onBack());

  if (status === 'loading') {
    return (
      <div className="flex flex-1 items-center justify-center gap-2 text-[13px] text-fg-muted">
        <LoaderCircle aria-hidden className="size-4 animate-spin" /> Loading the template…
      </div>
    );
  }
  if (typeof status === 'object') {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-[13px] text-fg-muted">{status.error}</p>
        <Button icon={ArrowLeft} onClick={onBack}>
          Back to templates
        </Button>
      </div>
    );
  }

  const disabled = !editing;
  const masterOptions = masters
    .filter((m) => m.id !== template?.id)
    .map((m) => ({ value: m.id, label: m.active ? m.name : `${m.name} (in-active)` }));
  // A master no longer listed (in-active elsewhere, or not shared) still shows by name.
  if (values.masterTemplateId && !masterOptions.some((o) => o.value === values.masterTemplateId)) {
    masterOptions.push({ value: values.masterTemplateId, label: template?.masterTemplateName ?? 'Unknown master' });
  }
  // The Doctor Name field is hidden for now (see the form).
  // const doctorOptions = doctors.map((d) => ({ value: d.id, label: d.name }));
  // if (values.doctorId && !doctorOptions.some((o) => o.value === values.doctorId)) {
  //   doctorOptions.push({ value: values.doctorId, label: template?.doctorName ?? 'Unknown doctor' });
  // }

  const formTitle = isNew ? 'Add Template' : editing ? 'Edit Template' : 'Template';
  // Submit and Clear are at the bottom; the card's header has what applies to a saved template.
  const formActions = editing ? (
    !isNew && (
      <Button onClick={() => (dirty ? setConfirm('cancel') : discardChanges())} disabled={saving}>
        Cancel
      </Button>
    )
  ) : (
    <>
      {template?.canDelete && (
        <Button variant="ghost" icon={Trash2} onClick={() => setConfirm('delete')}>
          Delete
        </Button>
      )}
      <Button icon={Copy} onClick={duplicate}>
        Duplicate
      </Button>
      {canEdit && (
        <Button variant="primary" icon={Pencil} onClick={() => setEditing(true)}>
          Edit
        </Button>
      )}
    </>
  );

  const saveState = saving ? 'saving' : isNew ? 'new' : dirty ? 'unsaved' : 'saved';
  /**
   * The template's documents in one editor card filling the editing area: a
   * report template's content, or a master's header and footer on two tabs
   * (both stay open, keeping their caret and undo history).
   */
  const shown: DocumentName = isMaster ? masterDocument : 'content';
  /** The template's name and state, shown in the app's header. */
  const pageInfo = (
    <>
      <span aria-hidden className="h-5 w-px shrink-0 bg-line max-sm:hidden" />
      <h1 className="min-w-0 truncate text-[13px] font-semibold">{isNew ? 'New template' : template.name}</h1>
      {!isNew && !template.canEdit && (
        <span className="shrink-0 rounded-full border border-line px-2 py-0.5 text-[11px] text-fg-muted max-md:hidden">
          Read only: shared with you
        </span>
      )}
      {dirty && <span className="shrink-0 text-xs text-warn">Unsaved changes</span>}
    </>
  );

  /**
   * The title of the document in `host`'s editor, at the start of its ribbon's
   * tab line, before File: "Template Content", or a master's Header Body and
   * Footer Body as tabs. What each is for is in its tooltip.
   */
  const ribbonTitle = (host: DocumentName) => (
    <div className="flex h-full items-center border-r border-line pr-2 pl-2">
      {host !== 'content' ? (
        <div
          role="tablist"
          aria-label="Master documents"
          className="flex shrink-0 rounded-md bg-sunken p-0.5"
          onKeyDown={(event) => {
            if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
            event.preventDefault();
            const next = masterDocument === 'header' ? 'footer' : 'header';
            setMasterDocument(next);
            // Each editor has its own tabs: the other document's are in its editor.
            document.getElementById(`template-tab-${next}-in-${next}`)?.focus();
          }}
        >
          {(['header', 'footer'] as const).map((name) => (
            <button
              key={name}
              type="button"
              role="tab"
              id={`template-tab-${name}-in-${host}`}
              aria-selected={name === shown}
              aria-controls={`template-document-${name}`}
              tabIndex={name === shown ? 0 : -1}
              title={DOCUMENT_INFO[name].hint}
              onClick={() => setMasterDocument(name)}
              className={cn(
                'h-7 rounded px-2.5 text-xs font-semibold whitespace-nowrap transition-colors',
                name === shown ? 'bg-accent text-accent-ink' : 'text-fg-muted hover:text-fg',
              )}
            >
              {DOCUMENT_INFO[name].title}
            </button>
          ))}
        </div>
      ) : (
        <h2
          className="flex items-center gap-1.5 px-1.5 text-[13px] font-semibold whitespace-nowrap text-fg"
          title={DOCUMENT_INFO.content.hint}
        >
          <FileText aria-hidden className="size-4 shrink-0 text-accent" strokeWidth={1.75} />
          {DOCUMENT_INFO.content.title}
        </h2>
      )}
    </div>
  );

  const applyImport = (name: DocumentName, fileName: string, sfdt: string) => {
    editors[name].current?.replaceDocument(sfdt);
    showToast(`Imported ${fileName} into ${DOCUMENT_INFO[name].title}.`);
  };

  /** The SFDT of a file picked to import, or why it cannot be imported: Word files are converted on the server. */
  const readImport = async (file: File): Promise<{ ok: true; sfdt: string } | { ok: false; error: string }> => {
    const refused = checkImportFile(file.name, file.size);
    if (refused) return { ok: false, error: refused };
    if (importKind(file.name) !== 'word') return readImportedDocument(file.name, await file.text(), file.size);
    const result = await importWordFile(file);
    return result.ok ? { ok: true, sfdt: result.value } : { ok: false, error: result.message };
  };

  /** A file picked to import into a document: read, then (when the document has anything to lose) confirmed. */
  const importFile = async (name: DocumentName, file: File) => {
    setImporting(name);
    let result;
    try {
      result = await readImport(file);
    } finally {
      setImporting(null);
    }
    if (!result.ok) {
      showToast(result.error);
      return;
    }
    if (name !== 'content') {
      // A master: Header Body, Footer Body, or both from the file's page header and footer (the dialog asks).
      const parts = await splitDocument(result.sfdt);
      const letterhead = Boolean(parts?.header || parts?.footer);
      setMasterImport({
        fileName: file.name,
        // Without its own page header and footer: a letterhead's document is what goes into the report's.
        body: parts?.body ?? result.sfdt,
        header: parts?.header ?? null,
        footer: parts?.footer ?? null,
        target: letterhead ? 'both' : name,
      });
      return;
    }
    if (docDirty || docs[name]) setPendingImport({ name, fileName: file.name, sfdt: result.sfdt });
    else applyImport(name, file.name, result.sfdt);
  };

  /** The master import, where the user chose. */
  const applyMasterImport = (target: ImportTarget) => {
    const pending = masterImport;
    setMasterImport(null);
    if (!pending) return;
    if (target === 'both') {
      if (pending.header) editors.header.current?.replaceDocument(pending.header);
      if (pending.footer) editors.footer.current?.replaceDocument(pending.footer);
      const filled = [pending.header && DOCUMENT_INFO.header.title, pending.footer && DOCUMENT_INFO.footer.title].filter(Boolean);
      setMasterDocument(pending.header ? 'header' : 'footer');
      showToast(`Imported ${pending.fileName} into ${filled.join(' and ')}.`);
      return;
    }
    setMasterDocument(target);
    applyImport(target, pending.fileName, pending.body);
  };

  /** Import and the report fields for the document in `host`'s editor, at the right end of its ribbon's tab line. */
  const ribbonTools = (host: DocumentName) => (
    <div className="flex min-w-0 items-center gap-3">
      {editing ? (
        <>
          <ImportButton
            // A master's import asks where the file goes (ImportTargetDialog).
            label={host === 'content' ? `Import into ${DOCUMENT_INFO.content.title}` : 'Import into the master template'}
            busy={importing === host}
            onFile={(file) => void importFile(host, file)}
          />
          <InsertField
            label={`Insert field into ${DOCUMENT_INFO[host].title}`}
            onInsert={(token) => editors[host].current?.insertText(token)}
          />
        </>
      ) : (
        <span className="flex min-w-0 items-center gap-1.5 text-xs text-fg-faint">
          <Tag aria-hidden className="size-3.5 shrink-0" />
          <span className="truncate">{canEdit ? 'Read only. Choose Edit to change it.' : 'Read only.'}</span>
        </span>
      )}
    </div>
  );

  const documentsCard = (
    <section
      aria-label={isMaster ? 'Header and footer' : DOCUMENT_INFO.content.title}
      className="flex shrink-0 flex-col overflow-hidden rounded-xl border border-line bg-panel lg:min-h-90 lg:flex-1"
    >
      {/* The editors fill this box exactly (its size comes from the layout, not from the editors). */}
      <div className="relative max-lg:h-144 lg:min-h-0 lg:flex-1">
        {DOCUMENT_NAMES.map((name) => (
          // All three editors are made once, with the page, and stay laid out at full size; the others are only
          // invisible. Switching the type or the master's tab then makes no editor (which takes the page about
          // half a second, frozen), and an editor's ribbon fits as soon as it is shown.
          <div
            key={name}
            id={name !== 'content' ? `template-document-${name}` : undefined}
            role={name !== 'content' ? 'tabpanel' : undefined}
            aria-labelledby={name !== 'content' ? `template-tab-${name}-in-${name}` : undefined}
            inert={name !== shown}
            className={cn('absolute inset-0', name !== shown && 'invisible')}
          >
            <WordEditor
              document={{ content: docs[name], key: docs.key }}
              readOnly={!editing}
              documentName={[values.name || 'Template', name !== 'content' ? DOCUMENT_INFO[name].title : ''].filter(Boolean).join(' - ')}
              apiRef={editors[name]}
              onChange={() => setDocDirty(true)}
              status={<EditorStatus state={saveState} />}
              ribbonStart={ribbonTitle(name)}
              ribbonEnd={ribbonTools(name)}
            />
          </div>
        ))}
      </div>
    </section>
  );

  /** Back, Clear and Submit: at the foot of the panel from lg, at the end of the page below. */
  const actionBar = (className: string) => (
    <div className={cn('flex shrink-0 flex-wrap items-center justify-end gap-2', className)}>
      <Button icon={ArrowLeft} onClick={back}>
        Back
      </Button>
      {editing && (
        <>
          <Button variant="danger" icon={Eraser} onClick={() => setConfirm('clear')} disabled={saving}>
            Clear
          </Button>
          <Button variant="primary" icon={saving ? LoaderCircle : isNew ? Plus : Save} onClick={() => void save()} disabled={saving}>
            {saving ? 'Submitting…' : 'Submit'}
          </Button>
        </>
      )}
    </div>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* The template's name and state, in the app's header (no row of their own: more room for the editor). */}
      {headerSlot ? (
        createPortal(pageInfo, headerSlot)
      ) : (
        <div className="flex h-10 shrink-0 items-center gap-2 border-b border-line bg-panel px-3">{pageInfo}</div>
      )}

      <div className="flex min-h-0 flex-1 max-lg:flex-col max-lg:overflow-y-auto">
        {/* The template's settings, in a panel beside the editors from lg (it folds to a strip), above them below. */}
        <section
          aria-label={formTitle}
          className={cn(
            'relative flex shrink-0 flex-col border-line bg-panel max-lg:border-b lg:min-h-0 lg:border-r',
            panelCollapsed ? 'lg:w-12' : 'lg:w-(--template-panel-width)',
          )}
          ref={panelRef}
          style={{ [TEMPLATE_PANEL_WIDTH_VAR]: `${panelWidth}px` } as CSSProperties}
        >
          {!panelCollapsed && <PanelResizeHandle panelRef={panelRef} width={panelWidth} onWidth={setPanelWidth} />}
          <div
            className={cn(
              'flex min-h-12 shrink-0 items-center gap-2 border-b border-line px-2',
              // Folded to a strip: the two buttons stacked at its top, unfold first.
              panelCollapsed && 'lg:flex-col-reverse lg:justify-end lg:gap-2 lg:border-b-0 lg:px-0 lg:pt-2',
            )}
          >
            {/* The panel is named (formTitle) for assistive technology; the app's header names the template. */}
            <button
              type="button"
              aria-label="All templates"
              title="Back to all templates"
              onClick={back}
              className={cn(
                'flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2 text-[13px] font-medium text-fg-muted hover:bg-raised hover:text-fg',
                panelCollapsed && 'lg:w-8 lg:justify-center lg:px-0',
              )}
            >
              <ArrowLeft aria-hidden className="size-4" strokeWidth={1.75} />
              <span className={cn(panelCollapsed && 'lg:sr-only')}>All templates</span>
            </button>
            <button
              type="button"
              aria-expanded={!panelCollapsed}
              aria-label={panelCollapsed ? `Show ${formTitle}` : `Hide ${formTitle}`}
              title={panelCollapsed ? 'Show the template details' : 'Hide the template details: more room for the editors'}
              onClick={() => setPanelCollapsed((folded) => !folded)}
              className={cn(
                'ml-auto flex size-8 shrink-0 items-center justify-center rounded-md text-fg-muted hover:bg-raised hover:text-fg',
                panelCollapsed && 'lg:ml-0',
              )}
            >
              <ChevronUp
                aria-hidden
                className={cn('size-4 transition-transform lg:hidden', panelCollapsed && 'rotate-180')}
                strokeWidth={2}
              />
              {panelCollapsed ? (
                <PanelLeftOpen aria-hidden className="size-4 max-lg:hidden" strokeWidth={1.75} />
              ) : (
                <PanelLeftClose aria-hidden className="size-4 max-lg:hidden" strokeWidth={1.75} />
              )}
            </button>
          </div>
          <div hidden={panelCollapsed} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 lg:overflow-y-auto">
              {formActions && <div className="flex flex-wrap items-center gap-1.5 px-4 pt-4">{formActions}</div>}
              <form
                className="grid gap-4 p-4 sm:max-lg:grid-cols-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (editing) void save();
                }}
              >
                <SegmentField
                  label="Template Type"
                  required
                  value={values.type}
                  onValue={chooseType}
                  options={TYPE_OPTIONS}
                  disabled={disabled}
                  error={errors.type}
                />
                {/*
                  Doctor Name: hidden until we decide what a template's doctor is for.
                  A template that has one keeps it when saved (values.doctorId is unchanged).
                <SelectField
                  label="Doctor Name"
                  value={values.doctorId ?? ''}
                  onValue={(value) => set('doctorId', value || null)}
                  options={doctorOptions}
                  placeholder="Select Doctor Name"
                  disabled={disabled}
                  error={errors.doctorId}
                />
                */}
                <TextField
                  label="Template Name"
                  required
                  value={values.name}
                  onValue={(value) => set('name', value)}
                  placeholder="Enter Template Name"
                  maxLength={TEMPLATE_LIMITS.name}
                  disabled={disabled}
                  error={errors.name}
                />
                {/* A master is for every modality and body part, and built on no other template. */}
                {!isMaster && (
                  <>
                    <SelectField
                      label="Modality"
                      required
                      value={values.modality}
                      onValue={(value) => set('modality', value as TemplateModality | '')}
                      options={MODALITY_OPTIONS}
                      placeholder="Select Modality"
                      disabled={disabled}
                      error={errors.modality}
                    />
                    <TextField
                      label="Body Part"
                      required
                      value={values.bodyPart}
                      onValue={(value) => set('bodyPart', value)}
                      placeholder="e.g. abdomen"
                      maxLength={TEMPLATE_LIMITS.bodyPart}
                      disabled={disabled}
                      error={errors.bodyPart}
                    />
                    <SelectField
                      label="Master Template"
                      required
                      value={values.masterTemplateId ?? ''}
                      onValue={(value) => set('masterTemplateId', value || null)}
                      options={masterOptions}
                      placeholder={masterOptions.length > 0 ? 'Select Master Template' : 'No master templates yet'}
                      disabled={disabled}
                      error={errors.masterTemplateId}
                    />
                  </>
                )}
                <TextField
                  label="Template Title"
                  value={values.title}
                  onValue={(value) => set('title', value)}
                  placeholder="Enter Template Title"
                  maxLength={TEMPLATE_LIMITS.title}
                  disabled={disabled}
                  error={errors.title}
                />
                <TextField
                  label="Template Summary"
                  value={values.summary}
                  onValue={(value) => set('summary', value)}
                  placeholder="Enter Template Summary"
                  maxLength={TEMPLATE_LIMITS.summary}
                  disabled={disabled}
                  error={errors.summary}
                />
                <TextField
                  label="Template Subject"
                  value={values.subject}
                  onValue={(value) => set('subject', value)}
                  placeholder="Enter Template Subject"
                  maxLength={TEMPLATE_LIMITS.subject}
                  disabled={disabled}
                  error={errors.subject}
                />
                <StatusField value={values.active} onValue={(active) => set('active', active)} disabled={disabled} />
                <div className="flex min-w-0 flex-wrap items-end gap-3 sm:max-lg:col-span-2">
                  <CheckTile
                    label="Is_Generic"
                    hint="Generic: every signed-in user can see and use this template (only you and its doctor can change it)."
                    checked={values.isGeneric}
                    onChecked={(checked) => set('isGeneric', checked)}
                    disabled={disabled}
                  />
                  <CheckTile
                    label="Is_Institute"
                    hint="Institute template. Saved with the template; it has no effect until institutes are set up."
                    checked={values.isInstitute}
                    onChecked={(checked) => set('isInstitute', checked)}
                    disabled={disabled}
                  />
                </div>
                {/* Enter in a field submits, as the Submit button does. */}
                <button type="submit" hidden tabIndex={-1} aria-hidden />
              </form>
              {errors.content && <p className="px-4 pb-3 text-xs text-danger">{errors.content}</p>}
            </div>
            {actionBar('border-t border-line p-3 max-lg:hidden')}
          </div>
        </section>

        <div className="flex min-w-0 flex-1 flex-col gap-2 p-2 lg:min-h-0 lg:overflow-y-auto">
          {banner && (
            <div
              role={banner.tone === 'error' ? 'alert' : 'status'}
              className={cn(
                'flex flex-wrap items-center gap-3 rounded-lg border px-4 py-2.5 text-[13px]',
                banner.tone === 'error' && 'border-danger/50 bg-danger/10 text-fg',
                banner.tone === 'success' && 'border-accent/40 bg-accent-soft text-fg',
                banner.tone === 'info' && 'border-line-strong bg-raised text-fg-muted',
              )}
            >
              <span className="min-w-0 flex-1">{banner.text}</span>
              {banner.reload && template && (
                <Button size="sm" icon={RotateCcw} onClick={() => void load(template.id).then(() => setBanner(null))}>
                  Reload their version
                </Button>
              )}
            </div>
          )}
          {documentsCard}
          {actionBar('rounded-xl border border-line bg-panel p-3 lg:hidden')}
        </div>
      </div>

      <ConfirmDialog
        open={confirm === 'leave' || confirm === 'cancel'}
        title="Discard your changes?"
        confirmLabel="Discard changes"
        cancelLabel="Keep editing"
        tone="danger"
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          const leaving = confirm === 'leave';
          setConfirm(null);
          if (leaving) onBack();
          else discardChanges();
        }}
      >
        {isNew ? 'This template has not been saved yet.' : 'Your changes to this template have not been saved.'}
      </ConfirmDialog>
      <ConfirmDialog
        open={confirm === 'clear'}
        title="Clear the template?"
        confirmLabel="Clear"
        cancelLabel="Keep it"
        tone="danger"
        onCancel={() => setConfirm(null)}
        onConfirm={clear}
      >
        Every field and the {isMaster ? 'header and footer' : 'template content'} are emptied.
        {!isNew && ' The saved template changes only when you submit.'}
      </ConfirmDialog>
      <ImportTargetDialog
        fileName={masterImport?.fileName ?? null}
        hasHeader={Boolean(masterImport?.header)}
        hasFooter={Boolean(masterImport?.footer)}
        target={masterImport?.target ?? 'header'}
        onTarget={(target) => setMasterImport((current) => (current ? { ...current, target } : current))}
        onImport={applyMasterImport}
        onCancel={() => setMasterImport(null)}
      />
      <ConfirmDialog
        open={pendingImport !== null}
        title={`Replace the ${pendingImport ? DOCUMENT_INFO[pendingImport.name].title : ''}?`}
        confirmLabel="Replace"
        cancelLabel="Keep it"
        tone="danger"
        onCancel={() => setPendingImport(null)}
        onConfirm={() => {
          if (pendingImport) applyImport(pendingImport.name, pendingImport.fileName, pendingImport.sfdt);
          setPendingImport(null);
        }}
      >
        What it holds now is replaced by &ldquo;{pendingImport?.fileName}&rdquo;.
        {!isNew && ' The saved template changes only when you submit.'}
      </ConfirmDialog>
      <ConfirmDialog
        open={confirm === 'delete'}
        title="Delete this template?"
        confirmLabel="Delete template"
        tone="danger"
        onCancel={() => setConfirm(null)}
        onConfirm={() => void remove()}
      >
        &ldquo;{template?.name}&rdquo; is deleted for everyone it is shared with. This cannot be undone.
      </ConfirmDialog>
    </div>
  );
}
