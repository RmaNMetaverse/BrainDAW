import { Headphones } from 'lucide-react';
import { defaultBilateralShape, effectiveBilateralLength, fitBilateralShape, readBilateralShape } from '../../audio/bilateralShape';
import { useAudioStore } from '../../store/useAudioStore';
import { bilateralLength, bilateralPatterns, bilateralWaveforms, defaultBilateral, type BilateralParams, type BilateralShape } from '../../types/audio';
import { BilateralEnvelope } from '../controls/BilateralEnvelope';
import { Fader } from '../controls/Fader';
import { ChannelPanel } from './ChannelPanel';

export function BilateralPanel() {
  const params = useAudioStore((state) => state.bilateral);
  const set = useAudioStore((state) => state.setBilateralParam);
  const { label, steps } = bilateralPatterns[params.pattern];
  const patternLabel = steps.map((step) => step === '–' ? 'rest' : step === 'L' ? 'left' : 'right').join(', ');
  const shape = readBilateralShape(params);
  const length = effectiveBilateralLength(params.lengthMs, params.bpm, shape.overlap);
  const defaults = defaultBilateralShape(params.lengthMs, params.kick);
  const editShape = (edit: Partial<BilateralShape>) => set('shape', { ...(params.shape ?? defaults), ...edit });

  return <ChannelPanel channel="bilateral">
    <div className="bilateral-score" role="img" aria-label={label + ' sequence: ' + patternLabel}>
      <div className="bilateral-score-label"><strong>{label}</strong><output>{params.bpm} BPM</output></div>
      <div className="bilateral-steps" aria-hidden="true">
        {steps.map((step, index) => <span className={step === '–' ? 'rest' : step === 'L' ? 'left' : 'right'} key={index}>{step}</span>)}
      </div>
    </div>
    <label className="field"><span>Pulse pattern</span>
      <select value={params.pattern} onChange={(event) => set('pattern', event.target.value as BilateralParams['pattern'])}>
        {Object.entries(bilateralPatterns).map(([id, { label }]) => <option key={id} value={id}>{label}</option>)}
      </select>
    </label>
    <div className="controls-grid">
      <Fader label="Tempo" unit="BPM" value={params.bpm} min={30} max={180} step={1} reset={defaultBilateral.bpm}
        onChange={(value) => set('bpm', value)} />
      <Fader label="Pulse length" unit="ms" value={params.lengthMs} min={bilateralLength.min} max={bilateralLength.max} step={1} reset={defaultBilateral.lengthMs}
        onChange={(value) => set('lengthMs', value)} />
    </div>
    <label className="bilateral-overlap"><input type="checkbox" checked={shape.overlap}
      onChange={(event) => editShape({ overlap: event.currentTarget.checked })} /> Let tails overlap</label>
    {!shape.overlap && length < params.lengthMs &&
      <p className="hint bilateral-fit">Fitted to one beat · {Math.round(length)} ms at {params.bpm} BPM</p>}
    <BilateralEnvelope shape={shape} lengthMs={params.lengthMs} kick={params.kick}
      onChange={(edit) => set('shape', fitBilateralShape({ ...shape, ...edit }, params.lengthMs))} />
    <section className="bilateral-tone" aria-label="Kick sound">
      <h3>Kick sound</h3>
      <label className="field"><span>Body waveform</span>
        <select value={shape.waveform} onChange={(event) => editShape({ waveform: event.target.value as BilateralShape['waveform'] })}>
          {Object.entries(bilateralWaveforms).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
      <div className="controls-grid">
        <Fader label="Bass pitch" unit="Hz" value={params.pitchHz} min={45} max={160} step={1} reset={defaultBilateral.pitchHz}
          onChange={(value) => set('pitchHz', value)} />
        <Fader label="Pitch drop" unit="st" value={shape.pitchDrop} min={0} max={48} step={0.1} reset={defaults.pitchDrop}
          onChange={(value) => editShape({ pitchDrop: value })} />
        <Fader label="Pitch decay" unit="ms" value={shape.pitchDecayMs} min={5} max={350} step={1} reset={defaults.pitchDecayMs}
          onChange={(value) => editShape({ pitchDecayMs: value })} />
        <Fader label="Kick harmonics" value={params.kick} reset={defaultBilateral.kick} onChange={(value) => set('kick', value)} />
        <Fader label="Transient" value={shape.transient} reset={0} onChange={(value) => editShape({ transient: value })} />
        <Fader label="Drive" value={shape.drive} reset={0} onChange={(value) => editShape({ drive: value })} />
        <Fader label="Stereo width" value={params.width} reset={defaultBilateral.width} onChange={(value) => set('width', value)} />
      </div>
    </section>
    <p className="hint bilateral-listening"><Headphones size={16} aria-hidden /> Use stereo headphones to hear the sides clearly.</p>
    <p className="hint bilateral-note">These patterns are for listening. EMDR therapy is delivered by a trained clinician.</p>
  </ChannelPanel>;
}
