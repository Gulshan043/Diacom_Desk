import type {
  ReportTemplate,
  TemplateFieldErrors,
  TemplateInput,
  TemplateSummary,
  TemplateType,
} from '@/lib/templates/template';

/**
 * The report templates API (/api/templates, /api/doctors, /api/documents/import) for the browser.
 * Every call returns a result rather than throwing, with the server's
 * message (and field errors) when it refuses.
 */

export type TemplateResult<T> =
  | { ok: true; value: T }
  | {
      ok: false;
      message: string;
      /** HTTP status; 0 when the server could not be reached. */
      status: number;
      fields?: TemplateFieldErrors;
    };

export interface Doctor {
  id: string;
  name: string;
}

const OFFLINE = { ok: false, status: 0, message: 'The server could not be reached. Check your connection.' } as const;

/** `body`: sent as JSON, or as it is when it is a form (a file upload). */
async function request<T>(path: string, init: { method?: string; body?: unknown }, pick: (body: unknown) => T): Promise<TemplateResult<T>> {
  const form = init.body instanceof FormData ? init.body : null;
  let response: Response;
  try {
    response = await fetch(path, {
      method: init.method ?? 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: init.body === undefined || form ? undefined : { 'Content-Type': 'application/json' },
      body: form ?? (init.body === undefined ? undefined : JSON.stringify(init.body)),
    });
  } catch {
    return OFFLINE;
  }
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    // An empty or non-JSON body; handled below.
  }
  if (!response.ok) {
    const error = (body ?? {}) as { error?: string; fields?: TemplateFieldErrors };
    return {
      ok: false,
      status: response.status,
      message: error.error ?? 'Something went wrong. Please try again.',
      fields: error.fields,
    };
  }
  return { ok: true, value: pick(body) };
}

export interface TemplateListFilters {
  type?: TemplateType;
  modality?: string;
  bodyPart?: string;
  active?: boolean;
}

export function fetchTemplates(filters: TemplateListFilters = {}): Promise<TemplateResult<TemplateSummary[]>> {
  const params = new URLSearchParams();
  if (filters.type) params.set('type', filters.type);
  if (filters.modality) params.set('modality', filters.modality);
  if (filters.bodyPart) params.set('bodyPart', filters.bodyPart);
  if (filters.active !== undefined) params.set('active', String(filters.active));
  const query = params.size > 0 ? `?${params}` : '';
  return request(`/api/templates${query}`, {}, (body) => (body as { templates: TemplateSummary[] }).templates);
}

export function fetchTemplate(id: string): Promise<TemplateResult<ReportTemplate>> {
  return request(`/api/templates/${encodeURIComponent(id)}`, {}, (body) => (body as { template: ReportTemplate }).template);
}

export function createTemplate(input: TemplateInput): Promise<TemplateResult<ReportTemplate>> {
  return request('/api/templates', { method: 'POST', body: input }, (body) => (body as { template: ReportTemplate }).template);
}

/** Saves over `version`, the version the template was opened at (409 when someone saved since). */
export function saveTemplate(id: string, input: TemplateInput, version: number): Promise<TemplateResult<ReportTemplate>> {
  return request(
    `/api/templates/${encodeURIComponent(id)}`,
    { method: 'PUT', body: { ...input, version } },
    (body) => (body as { template: ReportTemplate }).template,
  );
}

export function deleteTemplate(id: string): Promise<TemplateResult<null>> {
  return request(`/api/templates/${encodeURIComponent(id)}`, { method: 'DELETE' }, () => null);
}

export function fetchDoctors(): Promise<TemplateResult<Doctor[]>> {
  return request('/api/doctors', {}, (body) => (body as { doctors: Doctor[] }).doctors);
}

/** A Word file (.doc, .docx) converted to SFDT on the server, for Import. */
export function importWordFile(file: File): Promise<TemplateResult<string>> {
  const form = new FormData();
  form.append('file', file, file.name);
  return request('/api/documents/import', { method: 'POST', body: form }, (body) => (body as { sfdt: string }).sfdt);
}
