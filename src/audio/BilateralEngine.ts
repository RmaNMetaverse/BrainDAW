import { bilateralPatterns, type BilateralParams } from '../types/audio';
import { afterAudioTime, fadeOut, gain, retireWorklet } from './utils/audioGraph';
import { smoothParam } from './utils/smoothing';

const patterns = Object.keys(bilateralPatterns);

export class BilateralEngine {
  readonly output;
  private readonly voice;

  constructor(private readonly context: AudioContext, params: BilateralParams) {
    this.output = gain(context, 0);
    this.voice = new AudioWorkletNode(context, 'bilateral-beats', {
      numberOfInputs: 0, outputChannelCount: [2],
      processorOptions: { patterns: Object.values(bilateralPatterns).map(({ steps }) => steps) },
      parameterData: { bpm: params.bpm, pitchHz: params.pitchHz, lengthMs: params.lengthMs,
        kick: params.kick, width: params.width, pattern: patterns.indexOf(params.pattern) },
    });
    this.voice.connect(this.output);
  }

  update(params: BilateralParams) {
    const now = this.context.currentTime;
    smoothParam(this.output.gain, params.volume * 0.38, now);
    for (const key of ['bpm', 'pitchHz', 'lengthMs', 'kick', 'width'] as const) {
      const parameter = this.voice.parameters.get(key);
      if (parameter) smoothParam(parameter, params[key], now);
    }
    this.voice.parameters.get('pattern')?.setValueAtTime(patterns.indexOf(params.pattern), now);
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
