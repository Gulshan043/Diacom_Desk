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
