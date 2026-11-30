import type { NextRequest } from 'next/server';
import { json, signedInUser } from '@/server/http';
import { signInRequired, templateFailure } from '@/server/templateResponses';
import { listDoctors } from '@/server/templates';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Registered users, for the template form's Doctor Name list: ids and names only, never emails. */
export async function GET(request: NextRequest) {
  try {
    if (!(await signedInUser(request))) return signInRequired();
    return json({ doctors: await listDoctors() });
  } catch (error) {
    return templateFailure(error);
  }
}
