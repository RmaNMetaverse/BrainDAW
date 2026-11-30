import type { BilateralParams, BilateralShape } from '../types/audio';

export const minimumEnvelope = { attackMs: 2, decayMs: 1, releaseMs: 4 };

export function defaultBilateralShape(lengthMs: number, kick: number): BilateralShape {
  return {
    attackMs: Math.min(16, lengthMs * 0.086),
    decayMs: lengthMs * 0.38,
    sustain: 0.42,
    releaseMs: lengthMs * 0.49,
    waveform: 'sine',
    pitchDrop: 12 * Math.log2(1 + kick * 1.15),
    pitchDecayMs: 34,
    transient: 0,
    drive: 0,
    overlap: false,
  };
}

export function fitBilateralShape(shape: BilateralShape, lengthMs: number): BilateralShape {
  const { attackMs, decayMs, releaseMs } = minimumEnvelope;
  const attack = Math.max(0, shape.attackMs - attackMs);
  const decay = Math.max(0, shape.decayMs - decayMs);
  const release = Math.max(0, shape.releaseMs - releaseMs);
  const total = attack + decay + release;
  const scale = total ? Math.min(1, (lengthMs - attackMs - decayMs - releaseMs) / total) : 1;
  return {
    ...shape,
    attackMs: attackMs + attack * scale,
    decayMs: decayMs + decay * scale,
    releaseMs: releaseMs + release * scale,
  };
}

export function readBilateralShape(params: BilateralParams) {
  return fitBilateralShape(params.shape ?? defaultBilateralShape(params.lengthMs, params.kick), params.lengthMs);
}

export function effectiveBilateralLength(lengthMs: number, bpm: number, overlap: boolean) {
  return overlap ? lengthMs : Math.min(lengthMs, 60_000 / bpm);
}
