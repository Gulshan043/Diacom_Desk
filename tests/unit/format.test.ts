import { describe, expect, it } from 'vitest';
import {
  formatBytes,
  formatDicomDate,
  formatDicomTime,
  formatDicomTimeShort,
  formatNumber,
  formatNumberList,
  formatDicomDateShort,
  formatPatientAge,
  formatPatientSex,
  formatPersonName,
} from '@/lib/dicom/format';

describe('formatPersonName', () => {
  it.each([
    ['Doe^Jane', 'Doe, Jane'],
    ['Doe^Jane^Q', 'Doe, Jane Q'],
    ['Doe^Jane^^Dr^PhD', 'Doe, Dr Jane PhD'],
    ['ANONYMOUS', 'ANONYMOUS'],
    ['^Jane', 'Jane'],
    ['Yamada^Tarou=山田^太郎=やまだ^たろう', 'Yamada, Tarou (山田, 太郎 / やまだ, たろう)'],
    ['=山田^太郎', '山田, 太郎'],
  ])('formats %j as %j', (input, expected) => {
    expect(formatPersonName(input)).toBe(expected);
  });

  it('returns null for empty names', () => {
    expect(formatPersonName(null)).toBeNull();
    expect(formatPersonName('')).toBeNull();
    expect(formatPersonName('^^^')).toBeNull();
  });
});

describe('formatDicomDate', () => {
  it('formats DA and legacy dotted dates', () => {
    expect(formatDicomDate('20240315')).toBe('2024-03-15');
    expect(formatDicomDate('2024.03.15')).toBe('2024-03-15');
  });

  it('returns unrecognised values unchanged and empty values as null', () => {
    expect(formatDicomDate('2024')).toBe('2024');
    expect(formatDicomDate('20241399')).toBe('20241399');
    expect(formatDicomDate(null)).toBeNull();
  });
});

describe('formatDicomTime', () => {
  it.each([
    ['142305.123456', '14:23:05'],
    ['142305', '14:23:05'],
    ['1423', '14:23'],
    ['14', '14:00'],
    ['14:23:05', '14:23:05'],
  ])('formats %j as %j', (input, expected) => {
    expect(formatDicomTime(input)).toBe(expected);
  });

  it('drops the seconds in the short form', () => {
    expect(formatDicomTimeShort('154255.123')).toBe('15:42');
    expect(formatDicomTimeShort('1542')).toBe('15:42');
    expect(formatDicomTimeShort('late')).toBe('late');
    expect(formatDicomTimeShort(null)).toBeNull();
  });
});

describe('number and size formatting', () => {
  it('trims float noise', () => {
    expect(formatNumber(0.48828125)).toBe('0.488');
    expect(formatNumber(512)).toBe('512');
    expect(formatNumber(-1024.0)).toBe('-1024');
    expect(formatNumber(null)).toBeNull();
    expect(formatNumber(Number.NaN)).toBeNull();
  });

  it('joins multi-valued numbers with the DICOM separator', () => {
    expect(formatNumberList([40, -600])).toBe('40 \\ -600');
    expect(formatNumberList([])).toBeNull();
  });

  it('formats byte sizes', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB');
    expect(formatBytes(250 * 1024 * 1024)).toBe('250 MB');
  });

  it('formats dates with a month name', () => {
    expect(formatDicomDateShort('20240315')).toBe('15-Mar-2024');
    expect(formatDicomDateShort('2026.11.01')).toBe('01-Nov-2026');
    expect(formatDicomDateShort('20241315')).toBe('20241315');
    expect(formatDicomDateShort(null)).toBeNull();
  });

  it('reads patient age strings', () => {
    expect(formatPatientAge('045Y')).toBe('45 years');
    expect(formatPatientAge('001Y')).toBe('1 year');
    expect(formatPatientAge('006m')).toBe('6 months');
    expect(formatPatientAge('010D')).toBe('10 days');
    expect(formatPatientAge('45')).toBe('45');
    expect(formatPatientAge(null)).toBeNull();
  });

  it('labels patient sex codes', () => {
    expect(formatPatientSex('F')).toBe('Female');
    expect(formatPatientSex('X')).toBe('X');
    expect(formatPatientSex(null)).toBeNull();
  });
});
