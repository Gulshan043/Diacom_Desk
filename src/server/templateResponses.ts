import type { NextRequest, NextResponse } from 'next/server';
import { TEMPLATE_LIMITS } from '@/lib/templates/template';
import { errorResponse, failure } from './http';
import {
  TemplateConflictError,
  TemplateForbiddenError,
  TemplateNotFoundError,
  TemplateValidationError,
} from './templates';

/** Responses shared by the template API routes. */

export const signInRequired = () => errorResponse(401, 'Sign in to use report templates.');

/** The largest request body accepted: the content limit plus room for the other fields and JSON escaping. */
const MAX_BODY_BYTES = TEMPLATE_LIMITS.contentBytes * 1.25;

/** True when the request says its body is larger than a template can be. */
export function isTooLarge(request: NextRequest): boolean {
  const length = Number(request.headers.get('content-length'));
  return Number.isFinite(length) && length > MAX_BODY_BYTES;
}

export const tooLarge = () => errorResponse(413, 'The template is too large (10 MB at most). Use smaller images.');

/** Maps the template errors to their status codes; anything else is an unexpected failure. */
export function templateFailure(error: unknown): NextResponse {
  if (error instanceof TemplateValidationError) return errorResponse(400, error.message, error.fields);
  if (error instanceof TemplateNotFoundError) return errorResponse(404, error.message);
  if (error instanceof TemplateForbiddenError) return errorResponse(403, error.message);
  if (error instanceof TemplateConflictError) return errorResponse(409, error.message);
  return failure(error, 'Templates');
}
