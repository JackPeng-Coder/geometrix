import { describe, expect, it } from 'vitest';
import { runUnitCommand } from './index';

describe('unit conversion', () => {
  it('converts length, mass, time, and volume units', () => {
    expect(runUnitCommand('convert(5, m, cm)')?.output).toBe('500 cm');
    expect(runUnitCommand('convert(5 m, km)')?.output).toBe('0.005 km');
    expect(runUnitCommand('5 ft to in')?.output).toBe('60 in');
    expect(runUnitCommand('convert(2, h, min)')?.output).toBe('120 min');
    expect(runUnitCommand('convert(1.5, kg, g)')?.output).toBe('1500 g');
    expect(runUnitCommand('convert(2, L, mL)')?.output).toBe('2000 mL');
  });

  it('converts temperatures affinely', () => {
    expect(runUnitCommand('convert(100, C, F)')?.output).toBe('212 °F');
    expect(runUnitCommand('convert(32 F, C)')?.output).toBe('0 °C');
    expect(runUnitCommand('convert(0, C, K)')?.output).toBe('273.15 K');
  });

  it('rejects incompatible categories and malformed input', () => {
    expect(runUnitCommand('convert(5, m, kg)')).toBeNull();
    expect(runUnitCommand('convert(5, m, C)')).toBeNull();
    expect(runUnitCommand('convert(5, xyz, cm)')).toBeNull();
    expect(runUnitCommand('x^2 + 1')).toBeNull();
  });
});
