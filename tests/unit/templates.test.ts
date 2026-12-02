import { describe, expect, it } from 'vitest';
import {
  TEMPLATE_LIMITS,
  isSfdt,
  modalityLabel,
  readTemplateInput,
  validateTemplate,
  type TemplateInput,
  type TemplateSummary,
} from '@/lib/templates/template';
import {
  NEW_TEMPLATE_VALUES,
  copyValues,
  formValues,
  sameValues,
  toTemplateInput,
  validateTemplateForm,
} from '@/lib/templates/templateForm';
import { NO_TEMPLATE_FILTERS, filterTemplates, type TemplateFilters } from '@/lib/templates/templateList';

const MASTER_ID = '0123456789abcdef01234567';
const SFDT_DOC = '{"sections":[]}';

const valid = (overrides: Partial<TemplateInput> = {}): TemplateInput => ({
  type: 'Report',
  doctorId: null,
  modality: 'MR',
  bodyPart: 'abdomen',
  masterTemplateId: MASTER_ID,
  name: 'abdomen',
  title: '',
  summary: '',
  subject: '',
  active: true,
  isGeneric: false,
  isInstitute: false,
  content: '{"sections":[]}',
  header: '',
  footer: '',
  ...overrides,
});

describe('template input', () => {
  it('reads trimmed text, ids and flags from a request body, with defaults', () => {
    expect(
      readTemplateInput({
        type: 'Report',
        modality: 'MR',
        bodyPart: '  abdomen ',
        masterTemplateId: ` ${MASTER_ID} `,
        doctorId: '',
        name: 'Abdomen MRCP',
        isGeneric: true,
        active: 'yes',
        content: ' {"a":1} ',
      }),
    ).toEqual({
      type: 'Report',
      doctorId: null,
      modality: 'MR',
      bodyPart: 'abdomen',
      masterTemplateId: MASTER_ID,
      name: 'Abdomen MRCP',
      title: '',
      summary: '',
      subject: '',
      // Not a boolean: the default.
      active: true,
      isGeneric: true,
      isInstitute: false,
      // The document is kept as sent.
      content: ' {"a":1} ',
      // A report template has no header or footer of its own.
      header: '',
      footer: '',
    });
    expect(readTemplateInput(null).name).toBe('');
  });

  it('reads a master as a header and footer, for every modality and body part, on no master', () => {
    expect(
      readTemplateInput({
        type: 'Master',
        modality: 'MR',
        bodyPart: 'abdomen',
        masterTemplateId: MASTER_ID,
        name: 'Letterhead',
        content: SFDT_DOC,
        header: '{"h":1}',
        footer: '{"f":1}',
      }),
    ).toMatchObject({ modality: null, bodyPart: '', masterTemplateId: null, content: '', header: '{"h":1}', footer: '{"f":1}' });
  });

  it('accepts a complete report template and a master without a master', () => {
    expect(validateTemplate(valid())).toEqual({});
    expect(validateTemplate(valid({ type: 'Master', masterTemplateId: null }))).toEqual({});
    expect(validateTemplate(valid({ content: '' }))).toEqual({});
    // A master needs no modality or body part.
    expect(
      validateTemplate(valid({ type: 'Master', modality: null, bodyPart: '', masterTemplateId: null, content: '', header: SFDT_DOC })),
    ).toEqual({});
  });

  it('reports each required field', () => {
    expect(
      validateTemplate(
        valid({ type: '' as never, modality: 'XX' as never, bodyPart: '', name: '', masterTemplateId: null }),
      ),
    ).toEqual({
      type: 'Choose the template type.',
      modality: 'Choose the modality.',
      bodyPart: 'Enter the body part.',
      name: 'Enter the template name.',
    });
    // A report template needs its master.
    expect(validateTemplate(valid({ masterTemplateId: null }))).toEqual({
      masterTemplateId: 'Choose the master template.',
    });
  });

  it('rejects malformed ids, long text, non-SFDT content and oversized documents', () => {
    expect(validateTemplate(valid({ masterTemplateId: 'abc', doctorId: 'nope' }))).toEqual({
      masterTemplateId: 'Choose the master template.',
      doctorId: 'Choose the doctor.',
    });
    expect(validateTemplate(valid({ name: 'x'.repeat(TEMPLATE_LIMITS.name + 1) })).name).toBe(
      'Use at most 120 characters.',
    );
    expect(validateTemplate(valid({ content: '<p>html</p>' })).content).toMatch(/not a Document Editor document/);
    expect(validateTemplate(valid({ footer: '<p>html</p>' })).content).toMatch(/not a Document Editor document/);
    const huge = `{"t":"${'x'.repeat(TEMPLATE_LIMITS.contentBytes)}"}`;
    expect(validateTemplate(valid({ content: huge })).content).toMatch(/too large/);
    // The limit is for the documents together.
    const half = `{"t":"${'x'.repeat(TEMPLATE_LIMITS.contentBytes / 2)}"}`;
    expect(validateTemplate(valid({ header: half, footer: half })).content).toMatch(/too large/);
  });

  it('recognises SFDT as a JSON object, and labels modalities', () => {
    expect(isSfdt('{"sections":[]}')).toBe(true);
    expect(isSfdt('[]')).toBe(false);
    expect(isSfdt('not json')).toBe(false);
    expect(modalityLabel('MR')).toBe('MR - Magnetic Resonance');
  });
});

describe('template form values', () => {
  const summary = (overrides: Partial<TemplateSummary> = {}): TemplateSummary => ({
    id: 'a'.repeat(24),
    type: 'Report',
    doctorId: null,
    doctorName: null,
    modality: 'MR',
    bodyPart: 'abdomen',
    masterTemplateId: MASTER_ID,
    masterTemplateName: 'RadPICSAI Master Template',
    name: 'abdomen',
    title: 'MRI REPORT - ABDOMEN & PELVIS WITH MRCP',
    summary: '',
    subject: '',
    active: true,
    isGeneric: true,
    isInstitute: false,
    createdBy: 'b'.repeat(24),
    canEdit: true,
    canDelete: true,
    version: 3,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  });

  it('starts a new template as an active report template with nothing chosen', () => {
    expect(NEW_TEMPLATE_VALUES).toMatchObject({ type: 'Report', modality: '', masterTemplateId: null, active: true });
    expect(validateTemplateForm(NEW_TEMPLATE_VALUES)).toEqual({
      modality: 'Choose the modality.',
      bodyPart: 'Enter the body part.',
      name: 'Enter the template name.',
      masterTemplateId: 'Choose the master template.',
    });
  });

  it('turns form values into the API input: trimmed; a master has a header and footer, and no modality, body part or master', () => {
    const values = { ...formValues(summary()), name: '  abdomen  ', bodyPart: ' abdomen ' };
    const documents = { content: SFDT_DOC, header: '{"h":1}', footer: '{"f":1}' };
    expect(toTemplateInput(values, documents)).toMatchObject({
      name: 'abdomen',
      bodyPart: 'abdomen',
      content: SFDT_DOC,
      header: '',
      footer: '',
    });
    expect(toTemplateInput({ ...values, type: 'Master' }, documents)).toMatchObject({
      modality: null,
      bodyPart: '',
      masterTemplateId: null,
      content: '',
      header: '{"h":1}',
      footer: '{"f":1}',
    });
    expect(validateTemplateForm(formValues(summary()))).toEqual({});
    expect(validateTemplateForm({ ...NEW_TEMPLATE_VALUES, type: 'Master', name: 'Letterhead' })).toEqual({});
    // A master listed without a modality shows none in the form.
    expect(formValues(summary({ type: 'Master', modality: null })).modality).toBe('');
  });

  it('compares values, and copies a template as a private one with a new name', () => {
    const values = formValues(summary());
    expect(sameValues(values, { ...values })).toBe(true);
    expect(sameValues(values, { ...values, title: 'Other' })).toBe(false);
    expect(copyValues(summary())).toMatchObject({ name: 'abdomen (copy)', isGeneric: false, masterTemplateId: MASTER_ID });
    expect(copyValues(summary({ name: 'x'.repeat(120) })).name).toHaveLength(120);
  });

  it('filters the list by type, modality, status and every search word', () => {
    const list = [
      summary({ id: '1', name: 'MRI Abdomen', bodyPart: 'abdomen' }),
      summary({ id: '2', name: 'CT Chest', modality: 'CT', bodyPart: 'chest', title: 'CT THORAX', active: false }),
      summary({ id: '3', name: 'Letterhead', type: 'Master', masterTemplateId: null, masterTemplateName: null }),
    ];
    const ids = (filters: Partial<TemplateFilters>) =>
      filterTemplates(list, { ...NO_TEMPLATE_FILTERS, ...filters }).map((t) => t.id);
    expect(ids({})).toEqual(['1', '2', '3']);
    expect(ids({ type: 'Master' })).toEqual(['3']);
    expect(ids({ modality: 'CT' })).toEqual(['2']);
    expect(ids({ status: 'inactive' })).toEqual(['2']);
    // Words in any order and case, across name, body part, title and master.
    expect(ids({ search: 'thorax ct' })).toEqual(['2']);
    expect(ids({ search: 'radpicsai ABDOMEN' })).toEqual(['1']);
    expect(ids({ search: 'knee' })).toEqual([]);
  });
});
