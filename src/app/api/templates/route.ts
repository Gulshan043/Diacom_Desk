import type { NextRequest } from 'next/server';
import { TEMPLATE_TYPES, isTemplateModality, readTemplateInput, type TemplateType } from '@/lib/templates/template';
import { errorResponse, isSameOrigin, json, readJson, signedInUser } from '@/server/http';
import { isTooLarge, signInRequired, templateFailure, tooLarge } from '@/server/templateResponses';
import { createTemplate, listTemplates, type TemplateFilters } from '@/server/templates';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * The templates the signed-in user may see, without their content. Optional
 * filters: ?type=Report|Master, ?modality=MR, ?bodyPart=abdomen (any case),
 * ?active=true|false.
 */
export async function GET(request: NextRequest) {
  try {
    const user = await signedInUser(request);
    if (!user) return signInRequired();
    const params = request.nextUrl.searchParams;
    const filters: TemplateFilters = {};
    const type = params.get('type');
    if (type && (TEMPLATE_TYPES as readonly string[]).includes(type)) filters.type = type as TemplateType;
    const modality = params.get('modality');
    if (modality && isTemplateModality(modality)) filters.modality = modality;
    const bodyPart = params.get('bodyPart')?.trim();
    if (bodyPart) filters.bodyPart = bodyPart;
    const active = params.get('active');
    if (active === 'true' || active === 'false') filters.active = active === 'true';
    return json({ templates: await listTemplates(user.id, filters) });
  } catch (error) {
    return templateFailure(error);
  }
}

/** Creates a template owned by the signed-in user. */
export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return errorResponse(403, 'This request is not allowed.');
  if (isTooLarge(request)) return tooLarge();
  try {
    const user = await signedInUser(request);
    if (!user) return signInRequired();
    const template = await createTemplate(user.id, readTemplateInput(await readJson(request)));
    return json({ template }, 201);
  } catch (error) {
    return templateFailure(error);
  }
}
