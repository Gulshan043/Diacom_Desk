import type { TemplateModality, TemplateSummary } from './template';

/** The templates list's filters, applied in the browser to the templates the user may see. */
export interface TemplateFilters {
  search: string;
  type: '' | 'Report' | 'Master';
  modality: '' | TemplateModality;
  status: '' | 'active' | 'inactive';
}

export const NO_TEMPLATE_FILTERS: TemplateFilters = { search: '', type: '', modality: '', status: '' };

/**
 * Templates matching the filters. The search matches every word, in any
 * order and case, against the name, body part, title, master and doctor.
 */
export function filterTemplates(templates: readonly TemplateSummary[], filters: TemplateFilters): TemplateSummary[] {
  const words = filters.search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return templates.filter((t) => {
    if (filters.type && t.type !== filters.type) return false;
    if (filters.modality && t.modality !== filters.modality) return false;
    if (filters.status && t.active !== (filters.status === 'active')) return false;
    const text = [t.name, t.bodyPart, t.title, t.masterTemplateName ?? '', t.doctorName ?? ''].join(' ').toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

/**
 * Report templates for a study, best first: those for one of its modalities
 * (suggested), the ones for its body part first among them; then the rest.
 * Body parts compare without case. The order within each group is kept.
 */
export function rankTemplates(
  templates: readonly TemplateSummary[],
  modalities: readonly string[],
  bodyPart: string | null,
): { suggested: TemplateSummary[]; others: TemplateSummary[] } {
  const part = bodyPart?.trim().toLowerCase() ?? '';
  const partMatches = (t: TemplateSummary) => part !== '' && t.bodyPart.trim().toLowerCase() === part;
  const forStudy = (t: TemplateSummary) => t.modality !== null && modalities.includes(t.modality);
  const suggested = templates.filter(forStudy).sort((a, b) => Number(partMatches(b)) - Number(partMatches(a)));
  return { suggested, others: templates.filter((t) => !forStudy(t)) };
}
