import { describe, expect, it } from 'vitest';
import { detectExpression } from './detect';
import { AUDIO_MAX_FREQUENCY, AUDIO_MIN_FREQUENCY, buildAudioTone, frequencyForValue } from './audio';

const viewport = { xMin: -10, xMax: 10, yMin: -6, yMax: 6 };

describe('function audio', () => {
  it('maps values logarithmically across the frequency range', () => {
    expect(frequencyForValue(-1, -1, 1)).toBeCloseTo(AUDIO_MIN_FREQUENCY, 6);
    expect(frequencyForValue(0, -1, 1)).toBeCloseTo(440, 6);
    expect(frequencyForValue(1, -1, 1)).toBeCloseTo(AUDIO_MAX_FREQUENCY, 6);
    expect(frequencyForValue(10, -1, 1)).toBeCloseTo(AUDIO_MAX_FREQUENCY, 6);
    expect(frequencyForValue(3, 3, 3)).toBeCloseTo(440, 6);
  });

  it('samples sin(x) into a tonal schedule with fades', () => {
    const tone = buildAudioTone(
      detectExpression('y = sin(x)'),
      viewport,
      {},
      {
        duration: 2,
        sampleCount: 16,
      },
    );
    expect(tone.validSamples).toBe(16);
    expect(tone.samples).toHaveLength(16);
    expect(tone.samples[0]!.time).toBe(0);
    expect(tone.samples[15]!.time).toBe(2);
    expect(tone.samples[0]!.gain).toBe(0);
    expect(tone.samples[15]!.gain).toBe(0);
    expect(tone.samples[7]!.gain).toBeGreaterThan(0);
    for (const sample of tone.samples) {
      expect(sample.frequency).not.toBeNull();
      expect(sample.frequency!).toBeGreaterThanOrEqual(AUDIO_MIN_FREQUENCY);
      expect(sample.frequency!).toBeLessThanOrEqual(AUDIO_MAX_FREQUENCY);
    }
    expect(tone.minY).toBeCloseTo(-1, 1);
    expect(tone.maxY).toBeCloseTo(1, 1);
  });

  it('uses the midpoint frequency for a constant function', () => {
    const tone = buildAudioTone(
      detectExpression('y = 3'),
      viewport,
      {},
      {
        sampleCount: 32,
      },
    );
    expect(tone.validSamples).toBe(32);
    expect(tone.samples.every((sample) => Math.abs(sample.frequency! - 440) < 1e-6)).toBe(true);
  });

  it('turns undefined samples and domain gaps into silence', () => {
    const tone = buildAudioTone(
      detectExpression('sqrt(x) {x >= 0}'),
      viewport,
      {},
      {
        sampleCount: 101,
      },
    );
    expect(tone.validSamples).toBeGreaterThan(0);
    expect(tone.validSamples).toBeLessThan(101);
    expect(tone.samples.some((sample) => sample.frequency === null && sample.gain === 0)).toBe(true);
  });

  it('returns an empty tone for unsupported expressions', () => {
    const tone = buildAudioTone(detectExpression('x^2 + y^2 = 4'), viewport);
    expect(tone.validSamples).toBe(0);
    expect(tone.samples).toEqual([]);
  });
});
