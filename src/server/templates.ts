import { ObjectId, type Filter } from 'mongodb';
import {
  validateTemplate,
  type Letterhead,
  type ReportTemplate,
  type TemplateFieldErrors,
  type TemplateInput,
  type TemplateModality,
  type TemplateSummary,
  type TemplateType,
} from '@/lib/templates/template';
import { getDb } from './mongo';

/**
 * Report templates in MongoDB. They hold no patient data: only the text and
 * layout reports start from.
 *
 * Who sees what: a user sees the report templates they created, and every
 * master (a letterhead any report template may be built on). Only its creator
 * may change or delete a template; a template's doctor and Is_Generic are kept
 * with it and share it with no one. Templates a user may not see are reported
 * as not found, so their existence is not revealed.
 */

interface TemplateDoc {
  _id: ObjectId;
  type: TemplateType;
  doctorId: ObjectId | null;
  modality: TemplateModality | null;
  bodyPart: string;
  masterTemplateId: ObjectId | null;
  name: string;
  title: string;
  summary: string;
  subject: string;
  active: boolean;
  isGeneric: boolean;
  isInstitute: boolean;
  content: string;
  /** A master's header and footer. Masters saved before they had these keep their one document in `content`. */
  header?: string;
  footer?: string;
  createdBy: ObjectId;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

interface UserNameDoc {
  _id: ObjectId;
  name: string;
}

export class TemplateNotFoundError extends Error {
  constructor() {
    super('This template does not exist, or it is not shared with you.');
    this.name = 'TemplateNotFoundError';
  }
}

export class TemplateForbiddenError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TemplateForbiddenError';
  }
}

/** The template changed since it was opened, or it cannot be changed this way while others depend on it. */
export class TemplateConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TemplateConflictError';
  }
}

export class TemplateValidationError extends Error {
  constructor(readonly fields: TemplateFieldErrors) {
    super('Please check the highlighted fields.');
    this.name = 'TemplateValidationError';
  }
}

const templates = async () => (await getDb()).collection<TemplateDoc>('templates');
const users = async () => (await getDb()).collection<UserNameDoc>('users');

/** Everything but the documents, for lists and checks. */
const NO_DOCUMENTS = { content: 0, header: 0, footer: 0 } as const;

const toObjectId = (id: string) => (ObjectId.isValid(id) && /^[0-9a-f]{24}$/i.test(id) ? new ObjectId(id) : null);

/** The templates `userId` may see: their own, and every master. */
const visibleTo = (userId: ObjectId): Filter<TemplateDoc> => ({
  $or: [{ createdBy: userId }, { type: 'Master' }],
});

const canEdit = (doc: Pick<TemplateDoc, 'createdBy'>, userId: ObjectId) => doc.createdBy.equals(userId);

/** Case-insensitive comparison, for body parts and names typed by hand. */
const CASE_INSENSITIVE = { locale: 'en', strength: 2 } as const;

export interface TemplateFilters {
  type?: TemplateType;
  modality?: TemplateModality;
  bodyPart?: string;
  /** Only active (true) or in-active (false) templates. */
  active?: boolean;
}

/** The templates `userId` may see, without their content, by name. */
export async function listTemplates(userId: string, filters: TemplateFilters = {}): Promise<TemplateSummary[]> {
  const user = toObjectId(userId);
  if (!user) return [];
  const query: Filter<TemplateDoc> = { ...visibleTo(user) };
  if (filters.type) query.type = filters.type;
  if (filters.modality) query.modality = filters.modality;
  if (filters.bodyPart) query.bodyPart = filters.bodyPart;
  if (filters.active !== undefined) query.active = filters.active;
  const docs = await (await templates())
    .find(query, { projection: NO_DOCUMENTS, collation: CASE_INSENSITIVE })
    .sort({ name: 1 })
    .toArray();
  const names = await namesFor(docs);
  return docs.map((doc) => summarize(doc, user, names));
}

/** A template with its content, or null when it does not exist or `userId` may not see it. */
export async function getTemplate(userId: string, id: string): Promise<ReportTemplate | null> {
  const [user, templateId] = [toObjectId(userId), toObjectId(id)];
  if (!user || !templateId) return null;
  const doc = await (await templates()).findOne({ _id: templateId, ...visibleTo(user) });
  if (!doc) return null;
  return withDocuments(doc, user);
}

export async function createTemplate(userId: string, input: TemplateInput): Promise<ReportTemplate> {
  const user = toObjectId(userId);
  if (!user) throw new TemplateForbiddenError('Sign in to create templates.');
  const fields = await checkInput(input, user, null);
  const now = new Date();
  const doc: TemplateDoc = { _id: new ObjectId(), ...fields, createdBy: user, version: 1, createdAt: now, updatedAt: now };
  await (await templates()).insertOne(doc);
  return withDocuments(doc, user);
}

/**
 * Saves a template over the version `version` the user opened. A save over a
 * newer version (someone else saved meanwhile) is refused, so no change is
 * lost unseen.
 */
export async function updateTemplate(
  userId: string,
  id: string,
  input: TemplateInput,
  version: number,
): Promise<ReportTemplate> {
  const [user, templateId] = [toObjectId(userId), toObjectId(id)];
  if (!user || !templateId) throw new TemplateNotFoundError();
  const collection = await templates();
  const current = await collection.findOne({ _id: templateId, ...visibleTo(user) }, { projection: NO_DOCUMENTS });
  if (!current) throw new TemplateNotFoundError();
  if (!canEdit(current, user)) {
    throw new TemplateForbiddenError('Only its creator can change this template. Save a copy instead.');
  }
  if (current.type === 'Master' && input.type !== 'Master') await refuseIfMasterInUse(templateId, user, 'change its type');
  const fields = await checkInput(input, user, templateId);

  const updated = await collection.findOneAndUpdate(
    { _id: templateId, version },
    { $set: { ...fields, updatedAt: new Date() }, $inc: { version: 1 } },
    { returnDocument: 'after' },
  );
  if (!updated) {
    throw new TemplateConflictError('Someone saved this template after you opened it. Reopen it to see their changes.');
  }
  return withDocuments(updated, user);
}

/** Deletes a template its creator no longer wants. A master still used by report templates is kept. */
export async function deleteTemplate(userId: string, id: string): Promise<void> {
  const [user, templateId] = [toObjectId(userId), toObjectId(id)];
  if (!user || !templateId) throw new TemplateNotFoundError();
  const collection = await templates();
  const current = await collection.findOne({ _id: templateId, ...visibleTo(user) }, { projection: NO_DOCUMENTS });
  if (!current) throw new TemplateNotFoundError();
  if (!current.createdBy.equals(user)) throw new TemplateForbiddenError('Only its creator can delete this template.');
  if (current.type === 'Master') await refuseIfMasterInUse(templateId, user, 'delete it');
  await collection.deleteOne({ _id: templateId });
}

/** Registered users, for the form's Doctor Name list: ids and names only. */
export async function listDoctors(): Promise<{ id: string; name: string }[]> {
  const docs = await (await users())
    .find({}, { projection: { name: 1 }, collation: CASE_INSENSITIVE })
    .sort({ name: 1 })
    .toArray();
  return docs.map((doc) => ({ id: doc._id.toHexString(), name: doc.name }));
}

/**
 * Validates the input and checks what it refers to: the master must be a
 * master template the user may see (and not the template itself), the doctor
 * a registered user. Returns the fields to store.
 */
async function checkInput(
  input: TemplateInput,
  user: ObjectId,
  self: ObjectId | null,
): Promise<Omit<TemplateDoc, '_id' | 'createdBy' | 'version' | 'createdAt' | 'updatedAt'>> {
  const errors = validateTemplate(input);
  // A master is built on no other template.
  const masterId = input.type !== 'Master' && input.masterTemplateId ? toObjectId(input.masterTemplateId) : null;
  const doctorId = input.doctorId ? toObjectId(input.doctorId) : null;

  if (masterId && !errors.masterTemplateId) {
    const master = await (await templates()).findOne(
      { _id: masterId, type: 'Master', ...visibleTo(user) },
      { projection: { _id: 1 } },
    );
    if (!master || (self && masterId.equals(self))) errors.masterTemplateId = 'Choose one of the master templates.';
  }
  if (doctorId && !errors.doctorId) {
    const doctor = await (await users()).findOne({ _id: doctorId }, { projection: { _id: 1 } });
    if (!doctor) errors.doctorId = 'Choose one of the doctors.';
  }
  if (Object.keys(errors).length > 0) throw new TemplateValidationError(errors);

  return {
    type: input.type,
    doctorId,
    modality: input.modality,
    bodyPart: input.bodyPart,
    masterTemplateId: masterId,
    name: input.name,
    title: input.title,
    summary: input.summary,
    subject: input.subject,
    active: input.active,
    isGeneric: input.isGeneric,
    isInstitute: input.isInstitute,
    content: input.content,
    header: input.header,
    footer: input.footer,
  };
}

/**
 * A template with its documents. A master saved before masters had a header
 * and a footer shows its one document as the header. A report template comes
 * with its master's letterhead, which travels with it: whoever may use the
 * report template gets it, even without access to the master itself.
 */
async function withDocuments(doc: TemplateDoc, user: ObjectId): Promise<ReportTemplate> {
  const summary = summarize(doc, user, await namesFor([doc]));
  if (doc.type === 'Master') {
    return { ...summary, content: '', header: doc.header ?? doc.content, footer: doc.footer ?? '', letterhead: null };
  }
  let letterhead: Letterhead | null = null;
  if (doc.masterTemplateId) {
    const master = await (await templates()).findOne(
      { _id: doc.masterTemplateId, type: 'Master' },
      { projection: { content: 1, header: 1, footer: 1 } },
    );
    if (master) letterhead = { header: master.header ?? master.content, footer: master.footer ?? '' };
  }
  return { ...summary, content: doc.content, header: '', footer: '', letterhead };
}

/**
 * Refuses to take away a master that report templates are built on: the user's own, which they can move to
 * another master, or other users', which they cannot see.
 */
async function refuseIfMasterInUse(masterId: ObjectId, user: ObjectId, action: string): Promise<void> {
  const collection = await templates();
  const [own, others] = await Promise.all([
    collection.countDocuments({ masterTemplateId: masterId, createdBy: user }),
    collection.countDocuments({ masterTemplateId: masterId, createdBy: { $ne: user } }),
  ]);
  if (own > 0) {
    throw new TemplateConflictError(
      `${own} report ${own === 1 ? 'template uses' : 'templates use'} this master. Choose another master for ${own === 1 ? 'it' : 'them'} before you ${action}.`,
    );
  }
  if (others > 0) {
    throw new TemplateConflictError(`Other users' report templates use this master, so you cannot ${action}.`);
  }
}

interface Names {
  doctors: Map<string, string>;
  masters: Map<string, string>;
}

/** The doctors' and masters' names the summaries show, in two queries. */
async function namesFor(docs: readonly Pick<TemplateDoc, 'doctorId' | 'masterTemplateId'>[]): Promise<Names> {
  const unique = (ids: (ObjectId | null)[]) => [
    ...new Map(ids.filter((id): id is ObjectId => id !== null).map((id) => [id.toHexString(), id])).values(),
  ];
  const doctorIds = unique(docs.map((d) => d.doctorId));
  const masterIds = unique(docs.map((d) => d.masterTemplateId));
  const [doctors, masters] = await Promise.all([
    doctorIds.length > 0
      ? (await users()).find({ _id: { $in: doctorIds } }, { projection: { name: 1 } }).toArray()
      : Promise.resolve([]),
    masterIds.length > 0
      ? (await templates()).find({ _id: { $in: masterIds } }, { projection: { name: 1 } }).toArray()
      : Promise.resolve([]),
  ]);
  return {
    doctors: new Map(doctors.map((d) => [d._id.toHexString(), d.name])),
    masters: new Map(masters.map((m) => [m._id.toHexString(), m.name])),
  };
}

function summarize(doc: Omit<TemplateDoc, 'content'>, user: ObjectId, names: Names): TemplateSummary {
  const doctorId = doc.doctorId?.toHexString() ?? null;
  const masterTemplateId = doc.masterTemplateId?.toHexString() ?? null;
  return {
    id: doc._id.toHexString(),
    type: doc.type,
    doctorId,
    doctorName: (doctorId && names.doctors.get(doctorId)) ?? null,
    // Masters saved before they were for every modality kept one.
    modality: doc.type === 'Master' ? null : doc.modality,
    bodyPart: doc.type === 'Master' ? '' : doc.bodyPart,
    masterTemplateId,
    masterTemplateName: (masterTemplateId && names.masters.get(masterTemplateId)) ?? null,
    name: doc.name,
    title: doc.title,
    summary: doc.summary,
    subject: doc.subject,
    active: doc.active,
    isGeneric: doc.isGeneric,
    isInstitute: doc.isInstitute,
    createdBy: doc.createdBy.toHexString(),
    canEdit: canEdit(doc, user),
    canDelete: doc.createdBy.equals(user),
    version: doc.version,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}
