import type { NextRequest } from 'next/server';
import { TEMPLATE_LIMITS } from '@/lib/templates/template';
import { importKind } from '@/lib/templates/importDocument';
import { errorResponse, failure, isSameOrigin, json, signedInUser } from '@/server/http';
import { signInRequired } from '@/server/templateResponses';
import { WordFileUnreadableError, WordServerUnavailableError, importWordDocument } from '@/server/wordServer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const TOO_LARGE = 'The file is too large (10 MB at most).';

/**
 * A Word file (.doc, .docx) as SFDT, for a template's Import: sent as the
 * form field `file`, converted by the Word Processor server (wordServer.ts).
 */
export async function POST(request: NextRequest) {
  try {
    if (!isSameOrigin(request)) return errorResponse(403, 'This request is not allowed.');
    if (!(await signedInUser(request))) return signInRequired();
    // The file plus the form's own few hundred bytes.
    const length = Number(request.headers.get('content-length'));
    if (Number.isFinite(length) && length > TEMPLATE_LIMITS.contentBytes + 64 * 1024) return errorResponse(413, TOO_LARGE);

    let file: FormDataEntryValue | null;
    try {
      file = (await request.formData()).get('file');
    } catch {
      return errorResponse(400, 'Choose a Word file to import.');
    }
    if (!(file instanceof File)) return errorResponse(400, 'Choose a Word file to import.');
    if (importKind(file.name) !== 'word') return errorResponse(400, `${file.name} is not a Word file (.doc or .docx).`);
    if (file.size > TEMPLATE_LIMITS.contentBytes) return errorResponse(413, TOO_LARGE);

    return json({ sfdt: await importWordDocument(file, file.name) });
  } catch (error) {
    if (error instanceof WordServerUnavailableError) {
      console.error('[DICOM Desk] Word Processor server unavailable', error.cause ?? '(WORD_SERVER_URL is not set)');
      return errorResponse(503, error.message);
    }
    if (error instanceof WordFileUnreadableError) return errorResponse(422, error.message);
    // The accounts database (for the session) is down, or something unexpected.
    return failure(error, 'Templates');
  }
}
