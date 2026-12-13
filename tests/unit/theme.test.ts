import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { THEME_SCRIPT, THEME_STORAGE_KEY } from '@/lib/theme';

/** Runs the head script against a stand-in for the page, as the browser would before drawing it. */
function runThemeScript(storage: { getItem(key: string): string | null }) {
  const documentElement = { dataset: {} as Record<string, string> };
  new Function('localStorage', 'document', THEME_SCRIPT)(storage, { documentElement });
  return documentElement.dataset.theme;
}

describe('THEME_SCRIPT', () => {
  it('applies a kept light theme', () => {
    expect(runThemeScript({ getItem: (key) => (key === THEME_STORAGE_KEY ? 'light' : null) })).toBe('light');
  });

  it('leaves the page dark when nothing, or something else, is kept', () => {
    expect(runThemeScript({ getItem: () => null })).toBeUndefined();
    expect(runThemeScript({ getItem: () => 'dark' })).toBeUndefined();
  });

  it('leaves the page dark when storage refuses to be read', () => {
    const refusing = {
      getItem(): string | null {
        throw new DOMException('denied', 'SecurityError');
      },
    };
    expect(() => runThemeScript(refusing)).not.toThrow();
    expect(runThemeScript(refusing)).toBeUndefined();
  });
});

/** The --color-* tokens one block of globals.css declares, by name. */
function tokens(css: string, opening: string): Record<string, string> {
  const start = css.indexOf(opening);
  expect(start, `${opening} in globals.css`).toBeGreaterThanOrEqual(0);
  const block = css.slice(start, css.indexOf('}', start));
  return Object.fromEntries([...block.matchAll(/(--color-[\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [name, value]));
}

describe('globals.css', () => {
  it('gives the product pictures (.theme-dark) the same dark values as the app', () => {
    const css = readFileSync('src/app/globals.css', 'utf8');
    const dark = tokens(css, '@theme {');
    expect(Object.keys(dark).length).toBeGreaterThan(10);
    expect(tokens(css, '.theme-dark {')).toEqual(dark);
  });
});
