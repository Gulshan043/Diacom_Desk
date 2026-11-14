/**
 * Display formatting for DICOM value representations.
 * Each formatter returns null for empty input so the UI can show its own
 * placeholder, and returns the raw value when it does not match the VR format.
 */

/**
 * Person Name (PN): `Family^Given^Middle^Prefix^Suffix`, with optional
 * `=`-separated ideographic and phonetic groups.
 * "Doe^Jane^Q" becomes "Doe, Jane Q".
 */
export function formatPersonName(value: string | null): string | null {
  if (!value) return null;
  const groups = value.split('=').map((group) => {
    const [family = '', given = '', middle = '', prefix = '', suffix = ''] = group
      .split('^')
      .map((part) => part.trim());
    const forenames = [prefix, given, middle].filter(Boolean).join(' ');
    const name = [family, forenames].filter(Boolean).join(', ');
    return suffix ? `${name} ${suffix}` : name;
  });
  const [primary, ...others] = groups.filter(Boolean);
  if (!primary) return null;
  return others.length > 0 ? `${primary} (${others.join(' / ')})` : primary;
}

/** Date (DA) `YYYYMMDD`, or the legacy ACR-NEMA `YYYY.MM.DD`, as `YYYY-MM-DD`. */
export function formatDicomDate(value: string | null): string | null {
  if (!value) return null;
  const match = /^(\d{4})\.?(\d{2})\.?(\d{2})$/.exec(value.trim());
  if (!match) return value;
  const [, year, month, day] = match;
  const m = Number(month);
  const d = Number(day);
  if (m < 1 || m > 12 || d < 1 || d > 31) return value;
  return `${year}-${month}-${day}`;
}

/** Time (TM) `HHMMSS.FFFFFF` (minutes and seconds optional) as `HH:MM[:SS]`. */
export function formatDicomTime(value: string | null): string | null {
  if (!value) return null;
  const match = /^(\d{2}):?(\d{2})?:?(\d{2})?(?:\.\d+)?$/.exec(value.trim());
  if (!match) return value;
  const [, hours, minutes, seconds] = match;
  return [hours, minutes ?? '00', seconds].filter(Boolean).join(':');
}

/** Patient Sex (CS) code to a readable label. */
export function formatPatientSex(value: string | null): string | null {
  if (!value) return null;
  return ({ M: 'Male', F: 'Female', O: 'Other' } as Record<string, string>)[value] ?? value;
}

/** Numbers without trailing float noise: 0.48828125 -> "0.488", 512 -> "512". */
export function formatNumber(value: number | null, maxFractionDigits = 3): string | null {
  if (value === null || !Number.isFinite(value)) return null;
  return Number(value.toFixed(maxFractionDigits)).toString();
}

export function formatNumberList(values: readonly number[], maxFractionDigits = 3): string | null {
  if (values.length === 0) return null;
  return values.map((v) => formatNumber(v, maxFractionDigits)).join(' \\ ');
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value.toFixed(value >= 100 ? 0 : 1)} ${units[unit]}`;
}
