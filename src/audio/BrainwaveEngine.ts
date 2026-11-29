import type { BrainwaveParams, SessionStage } from '../types/audio';
import { afterAudioTime, fadeOut, gain, lowpass, oscillator } from './utils/audioGraph';
import { lerp, smoothParam } from './utils/smoothing';

export function splitFrequencies(carrier: number, beat: number): [number, number] {
  return [carrier - beat / 2, carrier + beat / 2];
}

type Frequencies = Pick<BrainwaveParams, 'carrierHz' | 'beatHz'>;

class BrainwaveVoice {
  readonly output;
  private readonly left;
  private readonly right;
  private readonly carrier;
  private readonly pulse;
  private readonly split;
  private readonly mono;
  private readonly iso;
  private readonly modulation;
  private readonly pulseDepth;
  private readonly filter;
  private readonly breathing;
  private readonly swellDepth;
  private readonly driftAmount;
  private readonly pulseDrift;
  private readonly drift;

  constructor(private readonly context: AudioContext) {
    this.output = gain(context, 0);
    this.left = oscillator(context, 141);
    this.right = oscillator(context, 147);
    this.carrier = oscillator(context, 144);
    this.pulse = oscillator(context, 6);
    this.split = gain(context, 0);
    this.mono = gain(context, 0);
    this.iso = gain(context, 0);
    this.modulation = gain(context, 1);
    this.pulseDepth = gain(context, 0);
    this.filter = lowpass(context, 1600);

    const merged = context.createChannelMerger(2);
    this.left.connect(merged, 0, 0);
    this.right.connect(merged, 0, 1);
    merged.connect(this.split).connect(this.modulation);

    const sum = gain(context, 0.5);
    this.left.connect(sum);
    this.right.connect(sum);
    sum.connect(this.mono).connect(this.modulation);
    this.carrier.connect(this.iso).connect(this.modulation);
    this.pulse.connect(this.pulseDepth).connect(this.modulation.gain);

    const swell = gain(context, 0.65);
    this.breathing = oscillator(context, 0.1);
    this.swellDepth = gain(context, 0);
    this.breathing.connect(this.swellDepth).connect(swell.gain);
    this.modulation.connect(swell).connect(this.filter).connect(this.output);

    const drift = this.drift = oscillator(context, 0.016);
    this.driftAmount = [gain(context, 0), gain(context, 0)];
    drift.connect(this.driftAmount[0]).connect(this.left.frequency);
    drift.connect(this.driftAmount[1]).connect(this.right.frequency);
    this.pulseDrift = gain(context, 0);
    drift.connect(this.pulseDrift).connect(this.pulse.frequency);
  }

  update(params: BrainwaveParams) {
    const now = this.context.currentTime;
    smoothParam(this.output.gain, params.volume * 0.32, now);
    smoothParam(this.split.gain, Number(params.mode === 'binaural' || params.mode === 'hybrid'), now);
    smoothParam(this.mono.gain, Number(params.mode === 'monaural'), now);
    smoothParam(this.iso.gain, Number(params.mode === 'isochronic'), now);
    const depth = params.mode === 'isochronic' ? params.isochronicDepth : params.mode === 'hybrid' ? params.isochronicDepth * 0.5 : 0;
    smoothParam(this.modulation.gain, 1 - depth / 2, now);
    smoothParam(this.pulseDepth.gain, depth / 2, now);
    smoothParam(this.filter.frequency, params.warmthFilterHz, now);
    smoothParam(this.breathing.frequency, params.rhythmModHz, now);
    smoothParam(this.swellDepth.gain, params.rhythmModHz > 0 ? params.rhythmModDepth * 0.35 : 0, now);
    const drift = params.frequencyDriftDepth * 0.45;
    smoothParam(this.driftAmount[0].gain, -drift / 2, now);
    smoothParam(this.driftAmount[1].gain, drift / 2, now);
    smoothParam(this.pulseDrift.gain, drift, now);
  }

  setTimeline(stages: SessionStage[], initial: Frequencies, start: number) {
    const now = this.context.currentTime;
    const parameters = [this.left.frequency, this.right.frequency, this.carrier.frequency, this.pulse.frequency];
    const values = ({ carrierHz, beatHz }: Frequencies) => [...splitFrequencies(carrierHz, beatHz), carrierHz, beatHz];
    const atStart = values(timelinePosition(stages, initial, now - start));
    parameters.forEach((param, index) => smoothParam(param, atStart[index], now, 0.018));
    if (!stages.length) return;
    let end = start;
    const anchor = Math.max(start, now + 0.012);
    const atAnchor = values(timelinePosition(stages, initial, anchor - start));
    parameters.forEach((param, index) => param.setValueAtTime(atAnchor[index], anchor));
    for (const stage of stages) {
      end += stage.durationSec;
      if (end <= anchor) continue;
      const targets = values({ carrierHz: stage.targetCarrierHz, beatHz: stage.targetBeatHz });
      parameters.forEach((param, index) => param.linearRampToValueAtTime(targets[index], end));
    }
  }

  dispose() {
    const end = fadeOut(this.context, this.output);
    const sources = [this.left, this.right, this.carrier, this.pulse, this.breathing, this.drift];
    for (const source of sources) source.stop(end);
    afterAudioTime(this.context, end, () => {
      for (const source of sources) source.disconnect();
      this.output.disconnect();
    });
  }
}

function timelinePosition(stages: SessionStage[], initial: Frequencies, seconds: number) {
  const elapsed = Math.max(0, seconds);
  let remaining = elapsed;
  let { beatHz, carrierHz } = initial;
  for (const stage of stages) {
    if (remaining < stage.durationSec) {
      const progress = remaining / stage.durationSec;
      return { elapsed: Math.floor(elapsed), beatHz: lerp(beatHz, stage.targetBeatHz, progress),
        carrierHz: lerp(carrierHz, stage.targetCarrierHz, progress) };
    }
    remaining -= stage.durationSec;
    beatHz = stage.targetBeatHz;
    carrierHz = stage.targetCarrierHz;
  }
  return { elapsed: Math.floor(elapsed - remaining), beatHz, carrierHz };
}

export class BrainwaveEngine {
  readonly output;
  private voice?: BrainwaveVoice;
  private params?: BrainwaveParams;
  private stages: SessionStage[] = [];
  private start = 0;

  constructor(private readonly context: AudioContext) {
    this.output = gain(context, 1);
  }

  update(params: BrainwaveParams) {
    const changed = params.beatHz !== this.params?.beatHz || params.carrierHz !== this.params?.carrierHz;
    this.params = params;
    if (changed) this.start = this.context.currentTime + 0.2;
    if (!params.enabled) {
      this.voice?.dispose();
      this.voice = undefined;
      return;
    }
    if (!this.voice) {
      this.voice = new BrainwaveVoice(this.context);
      this.voice.output.connect(this.output);
      this.voice.setTimeline(this.stages, params, this.start);
    } else if (changed) this.voice.setTimeline(this.stages, params, this.start);
    this.voice.update(params);
  }

  setTimeline(stages: SessionStage[]) {
    this.stages = stages;
    this.start = this.context.currentTime + 0.2;
    if (this.params) this.voice?.setTimeline(stages, this.params, this.start);
  }

  progress() {
    const { elapsed, beatHz } = timelinePosition(this.stages, this.params ?? { beatHz: 6, carrierHz: 144 },
      this.context.currentTime - this.start);
    return { elapsed, beat: beatHz };
  }
}
