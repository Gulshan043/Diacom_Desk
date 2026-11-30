import { describe, expect, it } from 'vitest';
import {
  TEMPLATE_LIMITS,
  isSfdt,
  modalityLabel,
  readTemplateInput,
  validateTemplate,
  type TemplateInput,
} from '@/lib/templates/template';

const MASTER_ID = '0123456789abcdef01234567';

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
    });
    expect(readTemplateInput(null).name).toBe('');
  });

  it('accepts a complete report template and a master without a master', () => {
    expect(validateTemplate(valid())).toEqual({});
    expect(validateTemplate(valid({ type: 'Master', masterTemplateId: null }))).toEqual({});
    expect(validateTemplate(valid({ content: '' }))).toEqual({});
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
    const huge = `{"t":"${'x'.repeat(TEMPLATE_LIMITS.contentBytes)}"}`;
    expect(validateTemplate(valid({ content: huge })).content).toMatch(/too large/);
  });

  it('recognises SFDT as a JSON object, and labels modalities', () => {
    expect(isSfdt('{"sections":[]}')).toBe(true);
    expect(isSfdt('[]')).toBe(false);
    expect(isSfdt('not json')).toBe(false);
    expect(modalityLabel('MR')).toBe('MR - Magnetic Resonance');
  });
});
