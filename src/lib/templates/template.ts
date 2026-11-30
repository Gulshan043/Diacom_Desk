/**
 * Report templates: the shape the API and the browser share, and the rules
 * for their fields, used by both the template form and the API so they give
 * the same answer. Pure: no server or browser APIs.
 *
 * A template is a Master (the letterhead and layout every report starts from)
 * or a Report template (the text for one kind of exam), which names the
 * master it is built on. The content is a Syncfusion Document Editor
 * document (SFDT, a JSON string).
 */

export const TEMPLATE_TYPES = ['Report', 'Master'] as const;
export type TemplateType = (typeof TEMPLATE_TYPES)[number];

/** DICOM modality codes a template can be for, with the names the form shows. */
export const TEMPLATE_MODALITIES = {
  CR: 'Computed Radiography',
  CT: 'Computed Tomography',
  DX: 'Digital Radiography',
  MG: 'Mammography',
  MR: 'Magnetic Resonance',
  NM: 'Nuclear Medicine',
  PT: 'Positron Emission Tomography',
  RF: 'Radio Fluoroscopy',
  US: 'Ultrasound',
  XA: 'X-Ray Angiography',
  OT: 'Other',
} as const satisfies Record<string, string>;
export type TemplateModality = keyof typeof TEMPLATE_MODALITIES;

export const isTemplateModality = (value: string): value is TemplateModality =>
  Object.hasOwn(TEMPLATE_MODALITIES, value);

/** "MR - Magnetic Resonance", as the form lists modalities. */
export const modalityLabel = (code: TemplateModality) => `${code} - ${TEMPLATE_MODALITIES[code]}`;

export const TEMPLATE_LIMITS = {
  name: 120,
  bodyPart: 64,
  title: 200,
  subject: 200,
  summary: 1000,
  /** The document, images included. MongoDB caps a document at 16 MB. */
  contentBytes: 10 * 1024 * 1024,
} as const;

/** The fields a user sets, as the form sends them. */
export interface TemplateInput {
  type: TemplateType;
  /** The registered user the template is for; null for none. */
  doctorId: string | null;
  modality: TemplateModality;
  bodyPart: string;
  /** Required for Report templates, null for masters. */
  masterTemplateId: string | null;
  name: string;
  title: string;
  summary: string;
  subject: string;
  active: boolean;
  /** Visible to every signed-in user (read-only unless theirs). */
  isGeneric: boolean;
  /** Kept for institute templates; no effect until institutes exist. */
  isInstitute: boolean;
  /** SFDT document; empty for a template without content yet. */
  content: string;
}

/** A template as listed: everything but its content. */
export interface TemplateSummary extends Omit<TemplateInput, 'content'> {
  id: string;
  doctorName: string | null;
  masterTemplateName: string | null;
  createdBy: string;
  /** Whether the signed-in user may change it (its creator or its doctor). */
  canEdit: boolean;
  /** Whether the signed-in user may delete it (its creator). */
  canDelete: boolean;
  /** Increases with every save; a save must name the version it started from. */
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface ReportTemplate extends TemplateSummary {
  content: string;
}

export type TemplateFieldErrors = Partial<Record<keyof TemplateInput, string>>;

/** Trimmed strings and plain values from an untrusted request body, with type checks only. */
export function readTemplateInput(body: unknown): TemplateInput {
  const source = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
  const text = (key: string) => (typeof source[key] === 'string' ? source[key].trim() : '');
  const flag = (key: string, fallback: boolean) => (typeof source[key] === 'boolean' ? source[key] : fallback);
  const optionalId = (key: string) => text(key) || null;
  return {
    type: text('type') as TemplateType,
    doctorId: optionalId('doctorId'),
    modality: text('modality') as TemplateModality,
    bodyPart: text('bodyPart'),
    masterTemplateId: optionalId('masterTemplateId'),
    name: text('name'),
    title: text('title'),
    summary: text('summary'),
    subject: text('subject'),
    active: flag('active', true),
    isGeneric: flag('isGeneric', false),
    isInstitute: flag('isInstitute', false),
    // Not trimmed: it is a document.
    content: typeof source.content === 'string' ? source.content : '',
  };
}

const OBJECT_ID = /^[0-9a-f]{24}$/i;
export const isObjectIdString = (value: string) => OBJECT_ID.test(value);

/** Field errors for a template; an empty object when it is valid. */
export function validateTemplate(input: TemplateInput): TemplateFieldErrors {
  const errors: TemplateFieldErrors = {};
  const tooLong = (key: 'name' | 'bodyPart' | 'title' | 'subject' | 'summary') => {
    if (input[key].length > TEMPLATE_LIMITS[key]) errors[key] = `Use at most ${TEMPLATE_LIMITS[key]} characters.`;
  };

  if (!(TEMPLATE_TYPES as readonly string[]).includes(input.type)) errors.type = 'Choose the template type.';
  if (!isTemplateModality(input.modality)) errors.modality = 'Choose the modality.';
  if (!input.bodyPart) errors.bodyPart = 'Enter the body part.';
  if (!input.name) errors.name = 'Enter the template name.';
  for (const key of ['name', 'bodyPart', 'title', 'subject', 'summary'] as const) if (!errors[key]) tooLong(key);

  if (input.type === 'Report' && !input.masterTemplateId) errors.masterTemplateId = 'Choose the master template.';
  else if (input.masterTemplateId && !isObjectIdString(input.masterTemplateId)) {
    errors.masterTemplateId = 'Choose the master template.';
  }
  if (input.doctorId && !isObjectIdString(input.doctorId)) errors.doctorId = 'Choose the doctor.';

  if (new TextEncoder().encode(input.content).length > TEMPLATE_LIMITS.contentBytes) {
    errors.content = 'The template is too large (10 MB at most). Use smaller images.';
  } else if (input.content && !isSfdt(input.content)) {
    errors.content = 'The template content is not a Document Editor document.';
  }
  return errors;
}

/** Whether `content` looks like an SFDT document: a JSON object. Not a full check of its structure. */
export function isSfdt(content: string): boolean {
  try {
    const parsed: unknown = JSON.parse(content);
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed);
  } catch {
    return false;
  }
}
