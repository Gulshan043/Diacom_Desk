'use client';

import {
  ArrowLeft,
  BookOpen,
  Braces,
  Building2,
  ChevronUp,
  ClipboardList,
  Copy,
  FileStack,
  FileText,
  Globe,
  Heading,
  LoaderCircle,
  Mail,
  Pencil,
  RotateCcw,
  Save,
  ScanLine,
  Stethoscope,
  Tag,
  Trash2,
  UserRound,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import { useEffect, useRef, useState, type ReactNode } from 'react';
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
  fetchDoctors,
  fetchTemplate,
  fetchTemplates,
  saveTemplate,
  type Doctor,
} from '@/services/templateService';
import { useViewerStore } from '@/store/viewerStore';
import { EditorStatus } from '@/components/document/EditorStatus';
import type { WordEditorApi } from '@/components/document/WordEditor';
import { REPORT_FIELDS, fieldToken, type ReportFieldKey } from '@/lib/report/fields';
import { CheckTile, SelectField, StatusField, TextField } from './TemplateFields';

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
type Confirm = 'leave' | 'cancel' | 'delete' | null;

/** A card with a title tab, actions at the right and a collapse button, as in the template screens. */
function Card({
  title,
  actions,
  collapsed,
  onToggle,
  children,
}: {
  title: string;
  actions?: ReactNode;
  collapsed: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className="overflow-hidden rounded-xl border border-line bg-panel">
      <div className="flex min-h-12 items-center gap-2 border-b border-line pr-2">
        <h2 className="self-stretch rounded-br-xl bg-accent px-4 py-3 text-[14px] font-semibold text-accent-ink">{title}</h2>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-1.5 py-1.5">{actions}</div>
        <button
          type="button"
          aria-expanded={!collapsed}
          aria-label={collapsed ? `Show ${title}` : `Hide ${title}`}
          title={collapsed ? 'Show' : 'Hide'}
          onClick={onToggle}
          className="flex size-8 shrink-0 items-center justify-center rounded-md text-fg-muted hover:bg-raised hover:text-fg"
        >
          <ChevronUp aria-hidden className={cn('size-4 transition-transform', collapsed && 'rotate-180')} strokeWidth={2} />
        </button>
      </div>
      <div hidden={collapsed}>{children}</div>
    </section>
  );
}

/**
 * One template: its settings (the Edit Template form) and its document (the
 * Template Content editor). An opened template is read-only until Edit;
 * a new one starts in editing. Leaving with unsaved changes asks first.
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
  const [doc, setDoc] = useState({ content: '', key: 0 });
  const [docDirty, setDocDirty] = useState(false);
  const [masters, setMasters] = useState<TemplateSummary[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [formCollapsed, setFormCollapsed] = useState(false);
  const [contentCollapsed, setContentCollapsed] = useState(false);
  const documentApi = useRef<WordEditorApi | null>(null);

  const isNew = template === null;
  const dirty = editing && (isNew || docDirty || !sameValues(values, baseline));
  const canEdit = isNew || template.canEdit;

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
    setDoc((current) => ({ content: loaded.content, key: current.key + 1 }));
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
    void fetchDoctors().then((result) => {
      if (result.ok) setDoctors(result.value);
    });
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

  /** A new report template starts from its master's document, while its own is untouched. */
  const chooseMaster = async (id: string) => {
    set('masterTemplateId', id || null);
    if (!isNew || docDirty || !id) return;
    const result = await fetchTemplate(id);
    if (!result.ok) return;
    setDoc((current) => ({ content: result.value.content, key: current.key + 1 }));
    setBanner({ tone: 'info', text: `Started from the master template "${result.value.name}".` });
  };

  const discardChanges = () => {
    if (isNew) {
      onBack();
      return;
    }
    showTemplate(template);
    setBanner(null);
  };

  const save = async () => {
    const fieldErrors = validateTemplateForm(values);
    if (Object.keys(fieldErrors).length > 0) {
      setErrors(fieldErrors);
      setFormCollapsed(false);
      setBanner({ tone: 'error', text: 'Please check the highlighted fields.' });
      return;
    }
    const content = documentApi.current?.serialize() ?? doc.content;
    setSaving(true);
    const input = toTemplateInput(values, content);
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
    // The editor already shows this document; keep it without reloading.
    setDoc((current) => ({ content: saved.content, key: current.key }));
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
    const content = documentApi.current?.serialize() ?? template.content;
    setTemplate(null);
    setValues(copyValues(template));
    setBaseline(NEW_TEMPLATE_VALUES);
    setDoc((current) => ({ content, key: current.key + 1 }));
    setDocDirty(false);
    setEditing(true);
    setBanner({ tone: 'info', text: 'A copy: change what you need, then save it as your own template.' });
  };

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
  const doctorOptions = doctors.map((d) => ({ value: d.id, label: d.name }));
  if (values.doctorId && !doctorOptions.some((o) => o.value === values.doctorId)) {
    doctorOptions.push({ value: values.doctorId, label: template?.doctorName ?? 'Unknown doctor' });
  }

  const formTitle = isNew ? 'New Template' : editing ? 'Edit Template' : 'Template';
  const formActions = editing ? (
    <>
      <Button onClick={() => (dirty ? setConfirm('cancel') : discardChanges())} disabled={saving}>
        Cancel
      </Button>
      <Button variant="primary" icon={saving ? LoaderCircle : Save} onClick={() => void save()} disabled={saving}>
        {saving ? 'Saving…' : 'Save'}
      </Button>
    </>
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

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-line bg-panel px-3">
        <Button variant="ghost" icon={ArrowLeft} onClick={() => (dirty ? setConfirm('leave') : onBack())}>
          All templates
        </Button>
        <span aria-hidden className="h-5 w-px bg-line" />
        <h1 className="min-w-0 truncate text-[13px] font-semibold">{isNew ? 'New template' : template.name}</h1>
        {!isNew && !template.canEdit && (
          <span className="shrink-0 rounded-full border border-line px-2 py-0.5 text-[11px] text-fg-muted">
            Read only: shared with you
          </span>
        )}
        {dirty && <span className="shrink-0 text-xs text-warn">Unsaved changes</span>}
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 max-sm:p-2">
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

        <Card title={formTitle} actions={formActions} collapsed={formCollapsed} onToggle={() => setFormCollapsed((c) => !c)}>
          <form
            className="grid gap-x-4 gap-y-4 p-4 sm:grid-cols-2 xl:grid-cols-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (editing) void save();
            }}
          >
            <SelectField
              label="Template Type"
              icon={FileStack}
              required
              value={values.type}
              onValue={(value) => set('type', value as TemplateType)}
              options={TYPE_OPTIONS}
              disabled={disabled}
              error={errors.type}
            />
            <SelectField
              label="Doctor Name"
              icon={Stethoscope}
              value={values.doctorId ?? ''}
              onValue={(value) => set('doctorId', value || null)}
              options={doctorOptions}
              placeholder="Select Doctor Name"
              disabled={disabled}
              error={errors.doctorId}
            />
            <SelectField
              label="Modality"
              icon={ScanLine}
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
              icon={UserRound}
              required
              value={values.bodyPart}
              onValue={(value) => set('bodyPart', value)}
              placeholder="e.g. abdomen"
              maxLength={TEMPLATE_LIMITS.bodyPart}
              disabled={disabled}
              error={errors.bodyPart}
            />
            {values.type === 'Report' ? (
              <SelectField
                label="Master Template"
                icon={BookOpen}
                required
                value={values.masterTemplateId ?? ''}
                onValue={(value) => void chooseMaster(value)}
                options={masterOptions}
                placeholder={masterOptions.length > 0 ? 'Select Master Template' : 'No master templates yet'}
                disabled={disabled}
                error={errors.masterTemplateId}
              />
            ) : (
              <div className="min-w-0">
                <span className="mb-1.5 block text-xs font-medium text-fg-muted">Master Template</span>
                <p className="flex h-10 items-center rounded-lg border border-dashed border-line px-3 text-xs text-fg-faint">
                  A master is the base other templates use.
                </p>
              </div>
            )}
            <TextField
              label="Template Name"
              icon={FileText}
              required
              value={values.name}
              onValue={(value) => set('name', value)}
              placeholder="Enter Template Name"
              maxLength={TEMPLATE_LIMITS.name}
              disabled={disabled}
              error={errors.name}
            />
            <TextField
              label="Template Title"
              icon={Heading}
              value={values.title}
              onValue={(value) => set('title', value)}
              placeholder="Enter Template Title"
              maxLength={TEMPLATE_LIMITS.title}
              disabled={disabled}
              error={errors.title}
            />
            <TextField
              label="Template Summary"
              icon={ClipboardList}
              value={values.summary}
              onValue={(value) => set('summary', value)}
              placeholder="Enter Template Summary"
              maxLength={TEMPLATE_LIMITS.summary}
              disabled={disabled}
              error={errors.summary}
            />
            <TextField
              label="Template Subject"
              icon={Mail}
              value={values.subject}
              onValue={(value) => set('subject', value)}
              placeholder="Enter Template Subject"
              maxLength={TEMPLATE_LIMITS.subject}
              disabled={disabled}
              error={errors.subject}
            />
            <StatusField value={values.active} onValue={(active) => set('active', active)} disabled={disabled} />
            <div className="flex min-w-0 items-end gap-3 sm:col-span-2">
              <CheckTile
                label="Is_Generic"
                hint="Generic: every signed-in user can see and use this template (only you and its doctor can change it)."
                icon={Globe}
                checked={values.isGeneric}
                onChecked={(checked) => set('isGeneric', checked)}
                disabled={disabled}
              />
              <CheckTile
                label="Is_Institute"
                hint="Institute template. Saved with the template; it has no effect until institutes are set up."
                icon={Building2}
                checked={values.isInstitute}
                onChecked={(checked) => set('isInstitute', checked)}
                disabled={disabled}
              />
            </div>
            {/* Enter in a field saves, as the Save button does. */}
            <button type="submit" hidden tabIndex={-1} aria-hidden />
          </form>
          {errors.content && <p className="px-4 pb-3 text-xs text-danger">{errors.content}</p>}
        </Card>

        <Card
          title="Template Content"
          actions={
            editing ? (
              <label className="flex items-center gap-2 text-xs text-fg-muted">
                <Braces aria-hidden className="size-3.5" />
                <span className="max-sm:sr-only">Insert field</span>
                <select
                  aria-label="Insert field"
                  title="Fields are filled with the study's details when a report starts from this template"
                  value=""
                  onChange={(event) => {
                    const key = event.target.value as ReportFieldKey;
                    if (key) documentApi.current?.insertText(fieldToken(key));
                  }}
                  className="h-8 rounded-md border border-line-strong bg-sunken px-2 text-xs text-fg focus:border-accent focus:outline-none"
                >
                  <option value="">Choose…</option>
                  {REPORT_FIELDS.map((field) => (
                    <option key={field.key} value={field.key}>
                      {field.label}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <span className="flex items-center gap-1.5 text-xs text-fg-faint">
                <Tag aria-hidden className="size-3.5" />
                {canEdit ? 'Read only. Choose Edit to change it.' : 'Read only.'}
              </span>
            )
          }
          collapsed={contentCollapsed}
          onToggle={() => setContentCollapsed((c) => !c)}
        >
          <div className="h-[max(36rem,calc(100dvh-9rem))]">
            <WordEditor
              document={doc}
              readOnly={!editing}
              documentName={values.name}
              apiRef={documentApi}
              onChange={() => setDocDirty(true)}
              status={
                <EditorStatus
                  state={saving ? 'saving' : isNew ? 'new' : dirty ? 'unsaved' : 'saved'}
                  onSave={() => void save()}
                  saveLabel="Save template"
                  canSave={editing && dirty && !saving}
                />
              }
            />
          </div>
        </Card>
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
