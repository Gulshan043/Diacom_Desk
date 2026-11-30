import { describe, expect, it } from 'vitest';
import { MAX_ANNOTATION_LENGTH, answerAnnotationText, requestAnnotationText } from '@/services/annotationTextService';

describe('annotation text requests', () => {
  it('resolves with the trimmed text', async () => {
    const text = requestAnnotationText({ kind: 'arrow', editing: false, initial: '' });
    answerAnnotationText('  Fracture line  ');
    await expect(text).resolves.toBe('Fracture line');
  });

  it('resolves with null for Cancel or an empty answer', async () => {
    const cancelled = requestAnnotationText({ kind: 'arrow', editing: false, initial: '' });
    answerAnnotationText(null);
    await expect(cancelled).resolves.toBeNull();

    const empty = requestAnnotationText({ kind: 'arrow', editing: true, initial: 'Old' });
    answerAnnotationText('   ');
    await expect(empty).resolves.toBeNull();
  });

  it('cancels a request still open when a newer one arrives', async () => {
    const first = requestAnnotationText({ kind: 'arrow', editing: false, initial: '' });
    const second = requestAnnotationText({ kind: 'arrow', editing: true, initial: 'Cyst' });
    await expect(first).resolves.toBeNull();
    answerAnnotationText('Cyst, 2 cm');
    await expect(second).resolves.toBe('Cyst, 2 cm');
  });

  it('ignores an answer when nothing is asked, and caps the length', async () => {
    expect(() => answerAnnotationText('stray')).not.toThrow();
    const long = requestAnnotationText({ kind: 'arrow', editing: false, initial: '' });
    answerAnnotationText('x'.repeat(MAX_ANNOTATION_LENGTH + 50));
    await expect(long).resolves.toHaveLength(MAX_ANNOTATION_LENGTH);
  });
});
