import type { ViewportState } from '../document/types';
import type { DetectedExpression } from './types';
import { evaluateCompiled } from './sample';

export const AUDIO_MIN_FREQUENCY = 220;
export const AUDIO_MAX_FREQUENCY = 880;
export const AUDIO_DURATION = 4;
export const AUDIO_SAMPLE_COUNT = 240;

export interface AudioToneOptions {
  duration?: number;
  sampleCount?: number;
  minFrequency?: number;
  maxFrequency?: number;
}

export interface AudioToneSample {
  time: number;
  frequency: number | null;
  gain: number;
}

export interface AudioTone {
  samples: AudioToneSample[];
  duration: number;
  minFrequency: number;
  maxFrequency: number;
  minY: number;
  maxY: number;
  validSamples: number;
}

export function frequencyForValue(
  value: number,
  minY: number,
  maxY: number,
  minFrequency = AUDIO_MIN_FREQUENCY,
  maxFrequency = AUDIO_MAX_FREQUENCY,
): number {
  if (!Number.isFinite(value)) return minFrequency;
  const span = maxY - minY;
  if (span < 1e-9) return Math.sqrt(minFrequency * maxFrequency);
  const normalized = Math.min(1, Math.max(0, (value - minY) / span));
  return minFrequency * Math.pow(maxFrequency / minFrequency, normalized);
}

function emptyTone(duration: number, minFrequency: number, maxFrequency: number): AudioTone {
  return {
    samples: [],
    duration,
    minFrequency,
    maxFrequency,
    minY: 0,
    maxY: 0,
    validSamples: 0,
  };
}

/** Samples an explicit y = f(x) curve and converts its values into a mono tone schedule. */
export function buildAudioTone(
  detected: DetectedExpression,
  viewport: ViewportState,
  params: Record<string, number> = {},
  options: AudioToneOptions = {},
): AudioTone {
  const duration = Math.max(0.5, Math.min(20, options.duration ?? AUDIO_DURATION));
  const count = Math.max(16, Math.min(1000, Math.round(options.sampleCount ?? AUDIO_SAMPLE_COUNT)));
  const minFrequency = Math.max(20, options.minFrequency ?? AUDIO_MIN_FREQUENCY);
  const maxFrequency = Math.max(minFrequency + 1, options.maxFrequency ?? AUDIO_MAX_FREQUENCY);
  if (detected.kind !== 'explicit' || !detected.compiled) {
    return emptyTone(duration, minFrequency, maxFrequency);
  }
  const values: Array<number | null> = [];
  for (let index = 0; index < count; index += 1) {
    const x = viewport.xMin + ((viewport.xMax - viewport.xMin) * index) / (count - 1);
    const env = { ...params, x };
    const allowed = !detected.domain || evaluateCompiled(detected.domain, env) !== 0;
    const y = evaluateCompiled(detected.compiled, env);
    values.push(allowed && Number.isFinite(y) && Math.abs(y) <= 1e7 ? y : null);
  }
  const valid = values.filter((value): value is number => value !== null);
  if (!valid.length) return emptyTone(duration, minFrequency, maxFrequency);
  const minY = Math.min(...valid);
  const maxY = Math.max(...valid);
  const fade = Math.min(0.05, duration * 0.12);
  const samples = values.map((value, index) => {
    const time = (duration * index) / (count - 1);
    const edge = Math.min(1, time / fade, (duration - time) / fade);
    return {
      time,
      frequency: value === null ? null : frequencyForValue(value, minY, maxY, minFrequency, maxFrequency),
      gain: value === null ? 0 : 0.09 * Math.max(0, edge),
    };
  });
  return {
    samples,
    duration,
    minFrequency,
    maxFrequency,
    minY,
    maxY,
    validSamples: valid.length,
  };
}
