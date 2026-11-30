import { bilateralPatterns, bilateralWaveforms, type BilateralParams } from '../types/audio';
import { readBilateralShape } from './bilateralShape';
import { afterAudioTime, fadeOut, gain, retireWorklet } from './utils/audioGraph';
import { smoothParam } from './utils/smoothing';

const patterns = Object.keys(bilateralPatterns);
const waveforms = Object.keys(bilateralWaveforms);

function synthesisParams(params: BilateralParams) {
  const shape = readBilateralShape(params);
  return {
    bpm: params.bpm, pitchHz: params.pitchHz, lengthMs: params.lengthMs, kick: params.kick, width: params.width,
    attack: shape.attackMs / params.lengthMs, decay: shape.decayMs / params.lengthMs,
    sustain: shape.sustain, release: shape.releaseMs / params.lengthMs,
    pitchDrop: shape.pitchDrop, pitchDecayMs: shape.pitchDecayMs, transient: shape.transient, drive: shape.drive,
  };
}

export class BilateralEngine {
  readonly output;
  private readonly voice;

  constructor(private readonly context: AudioContext, params: BilateralParams) {
    this.output = gain(context, 0);
    this.voice = new AudioWorkletNode(context, 'bilateral-beats', {
      numberOfInputs: 0, outputChannelCount: [2],
      processorOptions: { patterns: Object.values(bilateralPatterns).map(({ steps }) => steps) },
      parameterData: { ...synthesisParams(params), ...this.options(params) },
    });
    this.voice.connect(this.output);
  }

  update(params: BilateralParams) {
    const now = this.context.currentTime;
    smoothParam(this.output.gain, params.volume * 0.9, now);
    for (const [key, value] of Object.entries(synthesisParams(params))) {
      const parameter = this.voice.parameters.get(key);
      if (parameter) smoothParam(parameter, value, now);
    }
    for (const [key, value] of Object.entries(this.options(params))) {
      this.voice.parameters.get(key)?.setValueAtTime(value, now);
    }
  }

  private options(params: BilateralParams) {
    return { pattern: patterns.indexOf(params.pattern), waveform: waveforms.indexOf(params.shape?.waveform ?? 'sine'),
      overlap: Number(params.shape?.overlap ?? false) };
  }

  dispose() {
    const end = fadeOut(this.context, this.output);
    retireWorklet(this.voice, end);
    afterAudioTime(this.context, end, () => {
      this.voice.disconnect();
      this.output.disconnect();
    });
  }
}
