const TAU = 2 * Math.PI;

class BilateralBeats extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'bpm', defaultValue: 68, minValue: 30, maxValue: 180 },
      { name: 'pitchHz', defaultValue: 68, minValue: 45, maxValue: 160 },
      { name: 'lengthMs', defaultValue: 180, minValue: 70, maxValue: 300 },
      { name: 'kick', defaultValue: 0.32, minValue: 0, maxValue: 1 },
      { name: 'width', defaultValue: 1, minValue: 0, maxValue: 1 },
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
    this.age = Infinity;
    this.phase = 0;
    this.side = 'L';
    this.duration = 1;
  }

  process(_inputs, outputs, params) {
    if (params.retire[0] >= 1) return false;
    const [left, right] = outputs[0];
    if (!left || !right) return true;
    const advance = params.bpm[0] / (60 * sampleRate);
    const pitch = params.pitchHz[0];
    const kick = params.kick[0];
    const width = params.width[0];
    const pan = (1 - width) * Math.PI / 4;
    const near = Math.cos(pan);
    const far = Math.sin(pan);
    const patternIndex = Math.round(params.pattern[0]);
    const sequence = this.patterns[patternIndex];
    const secondsPerSample = 1 / sampleRate;
    for (let frame = 0; frame < left.length; frame++) {
      if (this.clock >= 1) {
        this.clock -= 1;
        if (patternIndex !== this.activePattern) {
          this.activePattern = patternIndex;
          this.step = 0;
        }
        const side = sequence[this.step++ % sequence.length];
        if (side !== '–') {
          this.age = 0;
          this.phase = 0;
          this.side = side;
          this.duration = params.lengthMs[0] * 0.001;
        }
      }
      this.clock += advance;
      if (this.age >= this.duration) continue;
      const attack = Math.min(this.age / 0.016, 1);
      const envelope = (0.5 - 0.5 * Math.cos(Math.PI * attack)) * (1 - this.age / this.duration) ** 2;
      const glide = 1 + kick * 1.15 * Math.exp(-this.age / 0.034);
      this.phase += TAU * pitch * glide * secondsPerSample;
      const sample = envelope * (Math.sin(this.phase) + kick * 0.11 * Math.sin(this.phase * 2));
      const isLeft = this.side === 'L';
      left[frame] = sample * (isLeft ? near : far);
      right[frame] = sample * (isLeft ? far : near);
      this.age += secondsPerSample;
    }
    return true;
  }
}

registerProcessor('bilateral-beats', BilateralBeats);
