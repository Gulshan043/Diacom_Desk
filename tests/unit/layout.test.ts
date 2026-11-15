import { describe, expect, it } from 'vitest';
import { PANE_COLORS, assignSeriesToPanes, clampLayout, layoutLabel, paneColor, paneCount } from '@/lib/layout';

describe('layouts', () => {
  it('counts panes and labels layouts', () => {
    expect(paneCount({ rows: 2, cols: 3 })).toBe(6);
    expect(layoutLabel({ rows: 1, cols: 2 })).toBe('1×2');
  });

  it('keeps layouts within the supported grid', () => {
    expect(clampLayout({ rows: 0, cols: 9 })).toEqual({ rows: 1, cols: 4 });
    expect(clampLayout({ rows: 2.4, cols: Number.NaN })).toEqual({ rows: 2, cols: 1 });
  });

  it('cycles pane colours', () => {
    expect(paneColor(0)).toBe(PANE_COLORS[0]);
    expect(paneColor(PANE_COLORS.length + 1)).toBe(PANE_COLORS[1]);
  });
});

describe('assignSeriesToPanes', () => {
  const study = ['A', 'B', 'C', 'D'];

  it('fills new panes with series not on screen, in study order', () => {
    expect(assignSeriesToPanes(['B'], study, 3)).toEqual(['B', 'A', 'C']);
  });

  it('keeps the series of remaining panes when shrinking', () => {
    expect(assignSeriesToPanes(['C', 'A', 'B'], study, 2)).toEqual(['C', 'A']);
  });

  it('leaves panes empty once the study runs out of series', () => {
    expect(assignSeriesToPanes(['A'], ['A', 'B'], 4)).toEqual(['A', 'B', null, null]);
  });

  it('keeps an empty pane empty rather than reshuffling', () => {
    expect(assignSeriesToPanes([null, 'A'], study, 3)).toEqual([null, 'A', 'B']);
  });
});
