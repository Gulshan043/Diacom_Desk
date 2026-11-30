import type { NextRequest } from 'next/server';
import { readTemplateInput } from '@/lib/templates/template';
import { errorResponse, isSameOrigin, json, readJson, signedInUser } from '@/server/http';
import { isTooLarge, signInRequired, templateFailure, tooLarge } from '@/server/templateResponses';
import { TemplateNotFoundError, deleteTemplate, getTemplate, updateTemplate } from '@/server/templates';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface Context {
  params: Promise<{ id: string }>;
}

/** One template with its content. */
export async function GET(request: NextRequest, { params }: Context) {
  try {
    const user = await signedInUser(request);
    if (!user) return signInRequired();
    const template = await getTemplate(user.id, (await params).id);
    if (!template) throw new TemplateNotFoundError();
    return json({ template });
  } catch (error) {
    return templateFailure(error);
  }
}

/**
 * Saves a template. The body is the whole template plus `version`, the
 * version it was opened at; 409 when it was saved by someone else meanwhile.
 */
export async function PUT(request: NextRequest, { params }: Context) {
  if (!isSameOrigin(request)) return errorResponse(403, 'This request is not allowed.');
  if (isTooLarge(request)) return tooLarge();
  try {
    const user = await signedInUser(request);
    if (!user) return signInRequired();
    const body = await readJson(request);
    const version = (body as { version?: unknown } | null)?.version;
    if (typeof version !== 'number' || !Number.isInteger(version)) {
      return errorResponse(400, 'The template version is missing. Reopen the template and try again.');
    }
    const template = await updateTemplate(user.id, (await params).id, readTemplateInput(body), version);
    return json({ template });
  } catch (error) {
    return templateFailure(error);
  }
}

export async function DELETE(request: NextRequest, { params }: Context) {
  if (!isSameOrigin(request)) return errorResponse(403, 'This request is not allowed.');
  try {
    const user = await signedInUser(request);
    if (!user) return signInRequired();
    await deleteTemplate(user.id, (await params).id);
    return json({ deleted: true });
  } catch (error) {
    return templateFailure(error);
  }
}
