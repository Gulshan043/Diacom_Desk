import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PRIMARY_TOOL,
  MEASUREMENT_TOOLS,
  MODE_TOOLS,
  PRIMARY_TOOLS,
  isMeasurementTool,
  isPrimaryTool,
  isToolAvailable,
  nextPrimaryTool,
  planToolBindings,
  primaryToolFor,
  type ToolMode,
} from '@/lib/cornerstone/toolPlan';
import { commandForKey } from '@/lib/shortcuts';

describe('planToolBindings', () => {
  it.each(PRIMARY_TOOLS.flatMap((tool) => (['stack', 'mpr'] as ToolMode[]).map((mode) => [tool, mode] as const)))(
    'gives the left button to exactly one tool when %s is chosen in %s mode',
    (primary, mode) => {
      const plan = planToolBindings(primary, mode);
      const holders = MODE_TOOLS[mode].filter((tool) => plan[tool]?.includes('Primary'));
      expect(holders).toEqual([primaryToolFor(primary, mode)]);
    },
  );

  it('registers measurement tools in stack mode only, and Crosshairs in MPR only', () => {
    expect(MODE_TOOLS.stack).toContain('Length');
    expect(MODE_TOOLS.stack).not.toContain('Crosshairs');
    expect(MODE_TOOLS.mpr).toEqual(['WindowLevel', 'Pan', 'StackScroll', 'Zoom', 'Crosshairs']);
    for (const tool of [...MEASUREMENT_TOOLS, 'Eraser' as const]) {
      expect(isToolAvailable(tool, 'mpr')).toBe(false);
      // A measurement tool chosen before MPR hands the left button to Stack Scroll there.
      expect(planToolBindings(tool, 'mpr').StackScroll).toEqual(['Primary', 'Wheel']);
      expect(planToolBindings(tool, 'mpr')[tool]).toBeUndefined();
    }
  });

  it('gives Crosshairs the left button in MPR, keeping wheel, zoom and pan', () => {
    const plan = planToolBindings('Crosshairs', 'mpr');
    expect(plan).toEqual({
      WindowLevel: [],
      Pan: ['Auxiliary', 'ThreeFingers'],
      StackScroll: ['Wheel'],
      Zoom: ['Secondary', 'TwoFingers'],
      Crosshairs: ['Primary'],
    });
    // Not chosen, Crosshairs stays passive: its reference lines are still drawn.
    expect(planToolBindings('StackScroll', 'mpr').Crosshairs).toEqual([]);
    expect(primaryToolFor('Crosshairs', 'stack')).toBe('StackScroll');
  });

  it.each(PRIMARY_TOOLS)('keeps the fixed bindings when %s is selected', (primary) => {
    const plan = planToolBindings(primary);
    // Stack Scroll keeps the wheel, with the left button too when it is chosen or another is unavailable.
    expect(plan.StackScroll).toEqual(primaryToolFor(primary, 'stack') === 'StackScroll' ? ['Primary', 'Wheel'] : ['Wheel']);
    expect(plan.Zoom).toContain('Secondary');
    expect(plan.Pan).toContain('Auxiliary');
    // Touch: two fingers pinch to zoom, three drag to pan, whatever tool is chosen.
    expect(plan.Zoom).toContain('TwoFingers');
    expect(plan.Pan).toContain('ThreeFingers');
  });

  it('binds each input to exactly one tool', () => {
    for (const primary of PRIMARY_TOOLS) {
      const all = Object.values(planToolBindings(primary)).flat();
      expect(new Set(all).size).toBe(all.length);
    }
  });

  it('leaves Window/Level without a binding when another tool is selected', () => {
    expect(planToolBindings('Zoom').WindowLevel).toEqual([]);
  });

  it('gives measurement tools only the left button, and only when selected', () => {
    for (const tool of MEASUREMENT_TOOLS) {
      expect(planToolBindings(tool)[tool]).toEqual(['Primary']);
      expect(planToolBindings('WindowLevel')[tool]).toEqual([]);
    }
  });

  it('keeps zoom and pan on the right and middle buttons while measuring', () => {
    const plan = planToolBindings('Length');
    expect(plan.Zoom).toEqual(['Secondary', 'TwoFingers']);
    expect(plan.Pan).toEqual(['Auxiliary', 'ThreeFingers']);
  });

  it('lets Stack Scroll take the left button and keep the wheel', () => {
    const plan = planToolBindings('StackScroll');
    expect(plan.StackScroll).toEqual(['Primary', 'Wheel']);
    expect(plan.WindowLevel).toEqual([]);
  });

  it('gives the Eraser the left button only', () => {
    const plan = planToolBindings('Eraser');
    expect(plan.Eraser).toEqual(['Primary']);
    expect(plan.WindowLevel).toEqual([]);
    expect(planToolBindings('Length').Eraser).toEqual([]);
    expect(nextPrimaryTool('Eraser', 'Eraser')).toBe('StackScroll');
  });

  it('gives Magnify the left button only, on stack panes only', () => {
    const plan = planToolBindings('Magnify');
    expect(plan.Magnify).toEqual(['Primary']);
    expect(plan.WindowLevel).toEqual([]);
    expect(planToolBindings('WindowLevel').Magnify).toEqual([]);
    expect(nextPrimaryTool('Magnify', 'Magnify')).toBe('StackScroll');
    // Cornerstone's lens cannot render reformatted planes.
    expect(isToolAvailable('Magnify', 'mpr')).toBe(false);
    expect(planToolBindings('Magnify', 'mpr').StackScroll).toEqual(['Primary', 'Wheel']);
    expect(planToolBindings('Magnify', 'mpr').Magnify).toBeUndefined();
  });

  it('starts with Stack Scroll on the left button, the wheel too', () => {
    expect(DEFAULT_PRIMARY_TOOL).toBe('StackScroll');
    expect(planToolBindings(DEFAULT_PRIMARY_TOOL).StackScroll).toEqual(['Primary', 'Wheel']);
    expect(planToolBindings(DEFAULT_PRIMARY_TOOL).WindowLevel).toEqual([]);
  });

  it('toggles a tool off on a second click, back to Stack Scroll', () => {
    expect(nextPrimaryTool('StackScroll', 'Zoom')).toBe('Zoom');
    expect(nextPrimaryTool('Zoom', 'Zoom')).toBe('StackScroll');
    expect(nextPrimaryTool('Zoom', 'Length')).toBe('Length');
    expect(nextPrimaryTool('Probe', 'Probe')).toBe('StackScroll');
    expect(nextPrimaryTool('WindowLevel', 'WindowLevel')).toBe('StackScroll');
    // Stack Scroll itself stays on.
    expect(nextPrimaryTool('StackScroll', 'StackScroll')).toBe('StackScroll');
  });

  it('recognises primary and measurement tools', () => {
    expect(isPrimaryTool('Pan')).toBe(true);
    expect(isPrimaryTool('Length')).toBe(true);
    expect(isPrimaryTool('StackScroll')).toBe(true);
    expect(isPrimaryTool('Probe')).toBe(true);
    expect(isPrimaryTool('Eraser')).toBe(true);
    expect(isMeasurementTool('Eraser')).toBe(false);
    expect(isPrimaryTool('Crosshairs')).toBe(true);
    expect(isPrimaryTool('Magnify')).toBe(true);
    expect(isMeasurementTool('Magnify')).toBe(false);
    expect(isPrimaryTool('AdvancedMagnify')).toBe(false);
    expect(isMeasurementTool('EllipticalROI')).toBe(true);
    for (const tool of ['CobbAngle', 'Bidirectional', 'RectangleROI', 'CircleROI']) {
      expect(isMeasurementTool(tool)).toBe(true);
      expect(isToolAvailable(tool as never, 'mpr')).toBe(false);
    }
    expect(isMeasurementTool('Zoom')).toBe(false);
  });
});

describe('commandForKey', () => {
  it('maps tool, view and navigation keys', () => {
    expect(commandForKey({ key: 'w' })).toEqual({ type: 'tool', tool: 'WindowLevel' });
    expect(commandForKey({ key: 'Z' })).toEqual({ type: 'tool', tool: 'Zoom' });
    expect(commandForKey({ key: 'p' })).toEqual({ type: 'tool', tool: 'Pan' });
    expect(commandForKey({ key: 's' })).toEqual({ type: 'tool', tool: 'StackScroll' });
    expect(commandForKey({ key: 'G' })).toEqual({ type: 'tool', tool: 'Magnify' });
    expect(commandForKey({ key: 'l' })).toEqual({ type: 'tool', tool: 'Length' });
    expect(commandForKey({ key: 'a' })).toEqual({ type: 'tool', tool: 'Angle' });
    expect(commandForKey({ key: 'E' })).toEqual({ type: 'tool', tool: 'EllipticalROI' });
    expect(commandForKey({ key: 'h' })).toEqual({ type: 'tool', tool: 'Probe' });
    expect(commandForKey({ key: 'T' })).toEqual({ type: 'tool', tool: 'ArrowAnnotate' });
    expect(commandForKey({ key: 'x' })).toEqual({ type: 'tool', tool: 'Eraser' });
    expect(commandForKey({ key: 'M' })).toEqual({ type: 'mpr' });
    expect(commandForKey({ key: 'Delete' })).toEqual({ type: 'deleteSelected' });
    expect(commandForKey({ key: 'Backspace' })).toEqual({ type: 'deleteSelected' });
    expect(commandForKey({ key: 'i' })).toEqual({ type: 'invert' });
    expect(commandForKey({ key: 'r' })).toEqual({ type: 'reset' });
    expect(commandForKey({ key: 'ArrowDown' })).toEqual({ type: 'step', delta: 1 });
    expect(commandForKey({ key: 'ArrowUp' })).toEqual({ type: 'step', delta: -1 });
    expect(commandForKey({ key: 'PageDown' })).toEqual({ type: 'step', delta: 10 });
    expect(commandForKey({ key: 'Home' })).toEqual({ type: 'first' });
    expect(commandForKey({ key: 'End' })).toEqual({ type: 'last' });
  });

  it('maps the Measurement menu keys, with C for Cobb Angle on the panes and Crosshairs in MPR', () => {
    expect(commandForKey({ key: 'c' })).toEqual({ type: 'tool', tool: 'CobbAngle' });
    expect(commandForKey({ key: 'C' }, 'stack')).toEqual({ type: 'tool', tool: 'CobbAngle' });
    expect(commandForKey({ key: 'c' }, 'mpr')).toEqual({ type: 'tool', tool: 'Crosshairs' });
    expect(commandForKey({ key: 'u' })).toEqual({ type: 'tool', tool: 'RectangleROI' });
    // Other keys are the same in MPR.
    expect(commandForKey({ key: 'a' }, 'mpr')).toEqual({ type: 'tool', tool: 'Angle' });
    expect(commandForKey({ key: 'z', ctrlKey: true }, 'mpr')).toEqual({ type: 'undo' });
    // Ctrl+C stays the browser's copy.
    expect(commandForKey({ key: 'c', ctrlKey: true })).toBeNull();
  });

  it('maps Ctrl/Cmd+Z to undo, and Ctrl+Y or Ctrl/Cmd+Shift+Z to redo', () => {
    expect(commandForKey({ key: 'z', ctrlKey: true })).toEqual({ type: 'undo' });
    expect(commandForKey({ key: 'z', metaKey: true })).toEqual({ type: 'undo' });
    // Caps Lock on.
    expect(commandForKey({ key: 'Z', ctrlKey: true })).toEqual({ type: 'undo' });
    expect(commandForKey({ key: 'Z', ctrlKey: true, shiftKey: true })).toEqual({ type: 'redo' });
    expect(commandForKey({ key: 'Z', metaKey: true, shiftKey: true })).toEqual({ type: 'redo' });
    expect(commandForKey({ key: 'y', ctrlKey: true })).toEqual({ type: 'redo' });
    // Without Ctrl, Z is still the Zoom tool.
    expect(commandForKey({ key: 'z' })).toEqual({ type: 'tool', tool: 'Zoom' });
    expect(commandForKey({ key: 'z', ctrlKey: true, altKey: true })).toBeNull();
    expect(commandForKey({ key: 'Y', ctrlKey: true, shiftKey: true })).toBeNull();
  });

  it('leaves modified keys and unknown keys to the browser', () => {
    expect(commandForKey({ key: 'r', ctrlKey: true })).toBeNull();
    expect(commandForKey({ key: 'w', metaKey: true })).toBeNull();
    expect(commandForKey({ key: 'i', altKey: true })).toBeNull();
    expect(commandForKey({ key: 'q' })).toBeNull();
    expect(commandForKey({ key: 'Enter' })).toBeNull();
  });
});
