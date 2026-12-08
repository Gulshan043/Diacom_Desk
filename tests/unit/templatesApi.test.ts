import type { MongoClient } from 'mongodb';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { NextRequest } from 'next/server';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GET as listDoctorsRoute } from '@/app/api/doctors/route';
import { DELETE, GET as getRoute, PUT } from '@/app/api/templates/[id]/route';
import { GET as listRoute, POST } from '@/app/api/templates/route';
import type { ReportTemplate, TemplateSummary } from '@/lib/templates/template';
import { createSession, createUser } from '@/server/accounts';

/**
 * The template API end to end: route handlers, sessions and MongoDB (a
 * throwaway in-memory server, never the real database).
 */

let mongo: MongoMemoryServer;
const tokens: Record<'ada' | 'ben' | 'cy', string> = { ada: '', ben: '', cy: '' };
const ids: Record<'ada' | 'ben' | 'cy', string> = { ada: '', ben: '', cy: '' };

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongo.getUri();
  process.env.MONGODB_DB = 'medlens-templates-test';
  for (const [key, name] of [['ada', 'Dr Ada'], ['ben', 'Dr Ben'], ['cy', 'Dr Cy']] as const) {
    const user = await createUser(name, `${key}@example.com`, 'long enough');
    ids[key] = user.id;
    tokens[key] = (await createSession(user.id)).token;
  }
}, 120_000);

afterAll(async () => {
  const holder = globalThis as unknown as { __medlensMongo?: Promise<MongoClient> };
  await (await holder.__medlensMongo)?.close();
  await mongo?.stop();
});

type Who = keyof typeof tokens | null;

function request(who: Who, path: string, init: { method?: string; body?: unknown } = {}): NextRequest {
  const headers = new Headers({ 'content-type': 'application/json' });
  if (who) headers.set('cookie', `medlens_session=${tokens[who]}`);
  return new NextRequest(`http://localhost${path}`, {
    method: init.method ?? 'GET',
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
}

const params = (id: string) => ({ params: Promise.resolve({ id }) });
const SFDT = '{"sections":[{"blocks":[{"inlines":[{"text":"MRI REPORT"}]}]}]}';
const HEADER = '{"sections":[{"blocks":[{"inlines":[{"text":"CITY IMAGING"}]}]}]}';
const FOOTER = '{"sections":[{"blocks":[{"inlines":[{"text":"Page footer"}]}]}]}';

async function create(who: Who, body: Record<string, unknown>) {
  const response = await POST(request(who, '/api/templates', { method: 'POST', body }));
  return { status: response.status, body: (await response.json()) as { template: ReportTemplate; fields?: object } };
}

async function list(who: Who, query = '') {
  const response = await listRoute(request(who, `/api/templates${query}`));
  return { status: response.status, templates: ((await response.json()) as { templates: TemplateSummary[] }).templates };
}

const master = (overrides: Record<string, unknown> = {}) => ({
  type: 'Master',
  // Ignored for a master: it is for every modality and body part.
  modality: 'MR',
  bodyPart: 'all',
  name: 'RadPICSAI Master Template',
  isGeneric: true,
  header: HEADER,
  footer: FOOTER,
  ...overrides,
});

async function get(who: Who, id: string) {
  const response = await getRoute(request(who, `/api/templates/${id}`), params(id));
  return ((await response.json()) as { template: ReportTemplate }).template;
}

describe('template API', () => {
  it('needs a signed-in user', async () => {
    expect((await list(null)).status).toBe(401);
    expect((await create(null, master())).status).toBe(401);
    expect((await listDoctorsRoute(request(null, '/api/doctors'))).status).toBe(401);
  });

  it('creates a master and a report template on it, and returns the content only for one template', async () => {
    const created = await create('ada', master());
    expect(created.status).toBe(201);
    const masterId = created.body.template.id;
    expect(created.body.template).toMatchObject({
      type: 'Master',
      modality: null,
      bodyPart: '',
      masterTemplateId: null,
      content: '',
      header: HEADER,
      footer: FOOTER,
      letterhead: null,
      version: 1,
      canEdit: true,
    });

    const report = await create('ada', {
      type: 'Report',
      modality: 'MR',
      bodyPart: 'abdomen',
      masterTemplateId: masterId,
      doctorId: ids.ada,
      name: 'MRI Abdomen & Pelvis with MRCP',
      title: 'MRI REPORT - ABDOMEN & PELVIS WITH MRCP',
      content: SFDT,
    });
    expect(report.status).toBe(201);
    expect(report.body.template).toMatchObject({
      masterTemplateName: 'RadPICSAI Master Template',
      doctorName: 'Dr Ada',
      active: true,
    });

    const listed = await list('ada', '?type=Report');
    expect(listed.templates.map((t) => t.name)).toEqual(['MRI Abdomen & Pelvis with MRCP']);
    expect(listed.templates[0]).not.toHaveProperty('content');
    expect(listed.templates[0]).not.toHaveProperty('header');

    // A report template comes with its master's header and footer, for the reports started from it.
    expect(await get('ada', report.body.template.id)).toMatchObject({
      content: SFDT,
      header: '',
      footer: '',
      letterhead: { header: HEADER, footer: FOOTER },
    });
  });

  it('shows a master saved with one document as its header', async () => {
    const holder = globalThis as unknown as { __medlensMongo?: Promise<MongoClient> };
    const db = (await holder.__medlensMongo!).db(process.env.MONGODB_DB);
    const created = await create('ada', master({ name: 'Old letterhead', isGeneric: false }));
    const id = created.body.template.id;
    // As masters were stored before they had a header and footer.
    await db.collection('templates').updateOne(
      { name: 'Old letterhead' },
      { $set: { content: HEADER, modality: 'CT', bodyPart: 'all' }, $unset: { header: '', footer: '' } },
    );
    expect(await get('ada', id)).toMatchObject({ modality: null, bodyPart: '', content: '', header: HEADER, footer: '' });
    expect((await DELETE(request('ada', '/', { method: 'DELETE' }), params(id))).status).toBe(200);
  });

  it('checks the fields and what they refer to', async () => {
    const missing = await create('ada', { type: 'Report', modality: 'MR', bodyPart: '', name: '' });
    expect(missing.status).toBe(400);
    expect(missing.body.fields).toEqual({
      bodyPart: 'Enter the body part.',
      name: 'Enter the template name.',
      masterTemplateId: 'Choose the master template.',
    });

    // A well-formed id that is no master, and a doctor who does not exist.
    const report = (await list('ada', '?type=Report')).templates[0]!;
    const wrong = await create('ada', {
      type: 'Report',
      modality: 'MR',
      bodyPart: 'abdomen',
      name: 'x',
      masterTemplateId: report.id,
      doctorId: 'ffffffffffffffffffffffff',
    });
    expect(wrong.body.fields).toEqual({
      masterTemplateId: 'Choose one of the master templates.',
      doctorId: 'Choose one of the doctors.',
    });
  });

  it('shows each user their own report templates, and every master', async () => {
    const masterId = (await list('ada', '?type=Master')).templates[0]!.id;
    const base = { type: 'Report', modality: 'CT', masterTemplateId: masterId, content: SFDT };
    await create('ada', { ...base, bodyPart: 'Chest', name: 'Ada chest' });
    // Neither its doctor nor Is_Generic shares a report template.
    await create('ada', { ...base, bodyPart: 'chest', name: 'Ada chest for Ben', doctorId: ids.ben });
    await create('ada', { ...base, bodyPart: 'brain', name: 'Ada generic brain', isGeneric: true, active: false });

    const names = async (who: Who, query = '') => (await list(who, query)).templates.map((t) => t.name);
    expect(await names('ben', '?type=Report')).toEqual([]);
    // Ada's master, which only she may change.
    const [shared] = (await list('cy')).templates;
    expect((await list('cy')).templates).toHaveLength(1);
    expect(shared).toMatchObject({ name: 'RadPICSAI Master Template', canEdit: false, canDelete: false });

    // Ben builds a report template on it, with its letterhead; Ada does not see it.
    const bens = await create('ben', { ...base, bodyPart: 'chest', name: 'Ben chest' });
    expect(bens.status).toBe(201);
    expect(bens.body.template.letterhead).toEqual({ header: HEADER, footer: FOOTER });
    expect(await names('ben', '?type=Report')).toEqual(['Ben chest']);
    // Filters: modality and body part (any case), status.
    expect(await names('ada', '?modality=CT&bodyPart=CHEST')).toEqual(['Ada chest', 'Ada chest for Ben']);
    expect(await names('ada', '?modality=CT&active=false')).toEqual(['Ada generic brain']);

    // Someone else's report template is "not found", not "forbidden", to its doctor too.
    const hidden = (await list('ada', '?bodyPart=chest')).templates.find((t) => t.name === 'Ada chest for Ben')!;
    expect((await getRoute(request('ben', '/'), params(hidden.id))).status).toBe(404);
    expect((await getRoute(request('ada', '/'), params(bens.body.template.id))).status).toBe(404);
    expect((await getRoute(request('cy', '/'), params('not-an-id'))).status).toBe(404);
  });

  it('lets only the creator save, and refuses a save over a newer version', async () => {
    const mine = (await list('ada', '?bodyPart=brain')).templates[0]!;
    expect(mine).toMatchObject({ name: 'Ada generic brain', canEdit: true, canDelete: true });
    const save = (who: Who, body: Record<string, unknown>) =>
      PUT(request(who, '/', { method: 'PUT', body: { ...mine, content: SFDT, ...body } }), params(mine.id));

    const saved = await save('ada', { title: 'CT BRAIN', version: 1 });
    expect(saved.status).toBe(200);
    expect(((await saved.json()) as { template: ReportTemplate }).template).toMatchObject({ title: 'CT BRAIN', version: 2 });

    // A save over version 1, opened before that save.
    expect((await save('ada', { title: 'Older edit', version: 1 })).status).toBe(409);
    expect(await save('ada', { title: 'CT BRAIN', version: 'x' })).toHaveProperty('status', 400);
    expect((await save('ben', { version: 2 })).status).toBe(404);

    // Cy sees Ada's master but may not change it.
    const master = (await list('cy', '?type=Master')).templates[0]!;
    const refused = await PUT(
      request('cy', '/', { method: 'PUT', body: { ...master, header: HEADER, footer: FOOTER } }),
      params(master.id),
    );
    expect(refused.status).toBe(403);
  });

  it('deletes for the creator only, and keeps a master while report templates use it', async () => {
    const masterId = (await list('ada', '?type=Master')).templates[0]!.id;
    const remove = (who: Who, id: string) => DELETE(request(who, '/', { method: 'DELETE' }), params(id));
    const error = async (response: Response) => ((await response.json()) as { error: string }).error;

    // Ada's own report templates use it: she can move them to another master.
    const inUse = await remove('ada', masterId);
    expect(inUse.status).toBe(409);
    expect(await error(inUse)).toMatch(/^4 report templates use this master/);
    expect((await remove('cy', masterId)).status).toBe(403);
    const bens = (await list('ben', '?type=Report')).templates[0]!;
    expect((await remove('ada', bens.id)).status).toBe(404);

    // Then only Ben's, which she cannot see.
    for (const { id } of (await list('ada', '?type=Report')).templates) expect((await remove('ada', id)).status).toBe(200);
    const usedByBen = await remove('ada', masterId);
    expect(usedByBen.status).toBe(409);
    expect(await error(usedByBen)).toBe("Other users' report templates use this master, so you cannot delete it.");
    expect((await remove('ben', bens.id)).status).toBe(200);
  });

  it('lists doctors by name, without their email addresses', async () => {
    const response = await listDoctorsRoute(request('cy', '/api/doctors'));
    const { doctors } = (await response.json()) as { doctors: object[] };
    expect(doctors).toEqual([
      { id: ids.ada, name: 'Dr Ada' },
      { id: ids.ben, name: 'Dr Ben' },
      { id: ids.cy, name: 'Dr Cy' },
    ]);
  });
});
