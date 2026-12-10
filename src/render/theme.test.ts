import { describe, expect, it } from 'vitest';
import { renderTheme } from './theme';

describe('renderTheme', () => {
  it('returns the base theme by default', () => {
    expect(renderTheme('light').canvas).toBe('#F6F1E7');
    expect(renderTheme('dark').mode).toBe('dark');
  });

  it('raises contrast for grid, axes, and labels', () => {
    const light = renderTheme('light', { contrast: true });
    expect(light.axis).toBe('#000000');
    expect(light.label).toBe('#000000');
    expect(light.pointStroke).toBe('#ffffff');
    const dark = renderTheme('dark', { contrast: true });
    expect(dark.axis).toBe('#ffffff');
    expect(dark.gridMajor).toContain('0.34');
  });

  it('enlarges canvas label fonts in presenter mode', () => {
    expect(renderTheme('light', { presentation: true }).fontUi).toContain('13px');
    expect(renderTheme('light', { presentation: true }).fontMono).toContain('13px');
  });
});
