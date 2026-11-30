const TAU = 2 * Math.PI;
const TRANSIENT_DECAY = Math.exp(-1 / (sampleRate * 0.009));
const VOICE_FADE = Math.max(1, Math.round(sampleRate * 0.004));

function soften(sample) {
  const level = Math.abs(sample);
  if (level <= 0.8) return sample;
  const excess = level - 0.8;
  return Math.sign(sample) * (0.8 + excess / (1 + excess * 5));
}

function envelope(voice) {
  const { age, attack, decay, releaseFrom, duration, sustain } = voice;
  if (age < attack) {
    const phase = age / attack;
    return phase * phase * (3 - 2 * phase);
  }
  if (age < attack + decay) return sustain + (1 - sustain) * (1 - (age - attack) / decay) ** 2;
  if (age < releaseFrom) return sustain;
  return sustain * ((duration - age) / (duration - releaseFrom)) ** 2;
}

class BilateralBeats extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'bpm', defaultValue: 68, minValue: 30, maxValue: 180 },
      { name: 'pitchHz', defaultValue: 68, minValue: 45, maxValue: 160 },
      { name: 'lengthMs', defaultValue: 180, minValue: 20, maxValue: 2400 },
      { name: 'kick', defaultValue: 0.32, minValue: 0, maxValue: 1 },
      { name: 'width', defaultValue: 1, minValue: 0, maxValue: 1 },
      { name: 'attack', defaultValue: 0.086, minValue: 0, maxValue: 1 },
      { name: 'decay', defaultValue: 0.38, minValue: 0, maxValue: 1 },
      { name: 'sustain', defaultValue: 0.42, minValue: 0, maxValue: 1 },
      { name: 'release', defaultValue: 0.49, minValue: 0, maxValue: 1 },
      { name: 'pitchDrop', defaultValue: 5.42, minValue: 0, maxValue: 48 },
      { name: 'pitchDecayMs', defaultValue: 34, minValue: 5, maxValue: 350 },
      { name: 'transient', defaultValue: 0, minValue: 0, maxValue: 1 },
      { name: 'drive', defaultValue: 0, minValue: 0, maxValue: 1 },
      { name: 'waveform', defaultValue: 0, minValue: 0, maxValue: 2 },
      { name: 'overlap', defaultValue: 0, minValue: 0, maxValue: 1 },
      { name: 'pattern', defaultValue: 0, minValue: 0, maxValue: 3 },
      { name: 'retire', defaultValue: 0, minValue: 0, maxValue: 1 },
    ].map(parameter => ({ ...parameter, automationRate: 'k-rate' }));
  }

  constructor({ processorOptions }) {
    super();
    this.patterns = processorOptions.patterns;
    this.clock = 1;
    this.step = 0;
    this.activePattern = -1;
    this.overlap = false;
    // At most eight hits can overlap at 180 BPM with a 2.4 second envelope.
    this.voices = Array.from({ length: 8 }, () => ({ active: false }));
  }

  trigger(side, params, advance, overlap) {
    const voice = this.voices.find(candidate => !candidate.active);
    if (!voice) return;
    const requested = params.lengthMs[0] * sampleRate / 1000;
    const duration = overlap ? requested : Math.min(requested, 1 / advance);
    const attack = Math.min(duration - 2, Math.max(1, params.attack[0] * duration));
    const decay = Math.min(duration - attack - 1, Math.max(1, params.decay[0] * duration));
    voice.active = true;
    voice.age = 0;
    voice.attack = attack;
    voice.decay = decay;
    voice.sustain = params.sustain[0];
    voice.releaseFrom = Math.min(duration - 1, Math.max(attack + decay, duration * (1 - params.release[0])));
    voice.duration = duration;
    voice.isLeft = side === 'L';
    voice.phase = 0;
    voice.sweep = 2 ** (params.pitchDrop[0] / 12) - 1;
    voice.sweepDecay = Math.exp(-1000 / (sampleRate * params.pitchDecayMs[0]));
    voice.noise = 0;
    voice.transient = params.transient[0];
    voice.fadeAt = Infinity;
    voice.waveform = Math.round(params.waveform[0]);
  }

  process(_inputs, outputs, params) {
    if (params.retire[0] >= 1) return false;
    const [left, right] = outputs[0];
    if (!left || !right) return true;
    const advance = params.bpm[0] / (60 * sampleRate);
    const phaseStep = params.pitchHz[0] * TAU / sampleRate;
    const kick = params.kick[0] * 0.21;
    const drive = params.drive[0] * 5;
    const overlap = params.overlap[0] >= 0.5;
    const pan = (1 - params.width[0]) * Math.PI / 4;
    const near = Math.cos(pan);
    const far = Math.sin(pan);
    const patternIndex = Math.round(params.pattern[0]);
    const sequence = this.patterns[patternIndex];
    if (this.overlap && !overlap) {
      for (const voice of this.voices) if (voice.active) voice.fadeAt = voice.age;
    }
    this.overlap = overlap;

    for (let frame = 0; frame < left.length; frame++) {
      if (this.clock >= 1) {
        this.clock -= 1;
        if (patternIndex !== this.activePattern) {
          this.activePattern = patternIndex;
          this.step = 0;
        }
        if (!overlap) for (const voice of this.voices) voice.active = false;
        const side = sequence[this.step++ % sequence.length];
        if (side !== '–') this.trigger(side, params, advance, overlap);
      }
      let leftSample = 0;
      let rightSample = 0;
      const beatFade = overlap ? 1 : Math.min(1, (1 - this.clock) / (advance * VOICE_FADE));
      this.clock += advance;
      for (const voice of this.voices) {
        if (!voice.active) continue;
        const fade = Math.min(1, 1 - (voice.age - voice.fadeAt) / VOICE_FADE);
        if (voice.age >= voice.duration || fade <= 0) {
          voice.active = false;
          continue;
        }
        voice.phase += phaseStep * (1 + voice.sweep);
        if (voice.phase >= TAU) voice.phase -= TAU;
        voice.sweep *= voice.sweepDecay;
        let body = Math.sin(voice.phase);
        const second = kick || voice.waveform === 2 ? Math.sin(voice.phase * 2) : 0;
        if (voice.waveform === 1) body = (body - 0.13 * Math.sin(voice.phase * 3)) / 1.13;
        if (voice.waveform === 2) body = (body + 0.24 * second + 0.08 * Math.sin(voice.phase * 3)) / 1.32;
        body = (body + kick * second) / (1 + kick);
        if (voice.transient > 0.002) {
          voice.noise += 0.24 * (Math.random() * 2 - 1 - voice.noise);
          body += voice.noise * voice.transient * 0.45;
          voice.transient *= TRANSIENT_DECAY;
        }
        const shaped = body * (1 + drive) / (1 + drive * Math.abs(body));
        const sample = shaped * envelope(voice) * fade * beatFade;
        leftSample += sample * (voice.isLeft ? near : far);
        rightSample += sample * (voice.isLeft ? far : near);
        voice.age++;
      }
      left[frame] = soften(leftSample);
      right[frame] = soften(rightSample);
    }
    return true;
  }
}

registerProcessor('bilateral-beats', BilateralBeats);
