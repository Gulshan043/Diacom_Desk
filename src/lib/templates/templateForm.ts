import {
  validateTemplate,
  type TemplateFieldErrors,
  type TemplateInput,
  type TemplateModality,
  type TemplateSummary,
} from './template';

/**
 * The template form's values (everything but the documents), and how they
 * become the API's input. Pure, so the form's rules can be tested without a
 * browser.
 */

/** As the form holds them: no modality until one is chosen. */
export type TemplateFormValues = Omit<TemplateInput, TemplateDocuments | 'modality'> & { modality: TemplateModality | '' };

type TemplateDocuments = 'content' | 'header' | 'footer';

/** The documents a template is saved with: a report template's content, a master's header and footer. */
export type TemplateDocumentValues = Partial<Pick<TemplateInput, TemplateDocuments>>;

export const NEW_TEMPLATE_VALUES: TemplateFormValues = {
  type: 'Report',
  doctorId: null,
  modality: '',
  bodyPart: '',
  masterTemplateId: null,
  name: '',
  title: '',
  summary: '',
  subject: '',
  active: true,
  isGeneric: false,
  isInstitute: false,
};

export function formValues(template: TemplateSummary): TemplateFormValues {
  return {
    type: template.type,
    doctorId: template.doctorId,
    modality: template.modality ?? '',
    bodyPart: template.bodyPart,
    masterTemplateId: template.masterTemplateId,
    name: template.name,
    title: template.title,
    summary: template.summary,
    subject: template.subject,
    active: template.active,
    isGeneric: template.isGeneric,
    isInstitute: template.isInstitute,
  };
}

/**
 * The values with surrounding spaces removed, as the API stores them. A
 * master has no modality, body part or master, and a header and footer
 * rather than content.
 */
export function toTemplateInput(values: TemplateFormValues, documents: TemplateDocumentValues = {}): TemplateInput {
  const master = values.type === 'Master';
  return {
    ...values,
    modality: master ? null : values.modality || null,
    bodyPart: master ? '' : values.bodyPart.trim(),
    masterTemplateId: master ? null : values.masterTemplateId,
    name: values.name.trim(),
    title: values.title.trim(),
    summary: values.summary.trim(),
    subject: values.subject.trim(),
    content: master ? '' : (documents.content ?? ''),
    header: master ? (documents.header ?? '') : '',
    footer: master ? (documents.footer ?? '') : '',
  };
}

/** The form's field errors, as the API would report them (the document is checked when saved). */
export function validateTemplateForm(values: TemplateFormValues): TemplateFieldErrors {
  const errors = validateTemplate(toTemplateInput(values));
  delete errors.content;
  return errors;
}

export function sameValues(a: TemplateFormValues, b: TemplateFormValues): boolean {
  return (Object.keys(a) as (keyof TemplateFormValues)[]).every((key) => a[key] === b[key]);
}

/** Values for a copy of a template: the same settings, a new name, and owned by whoever saves it. */
export function copyValues(template: TemplateSummary): TemplateFormValues {
  return { ...formValues(template), name: `${template.name} (copy)`.slice(0, 120), isGeneric: false };
}
