/** "study/series/IM001" -> "study/series"; null when there is no folder. */
export function parentFolder(relativePath: string | null): string | null {
  if (!relativePath) return null;
  const index = relativePath.lastIndexOf('/');
  return index > 0 ? relativePath.slice(0, index) : null;
}

export function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return `${new Intl.NumberFormat('en-US').format(count)} ${count === 1 ? singular : pluralForm}`;
}
