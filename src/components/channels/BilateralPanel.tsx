import { Headphones } from 'lucide-react';
import { useAudioStore } from '../../store/useAudioStore';
import { bilateralPatterns, defaultBilateral, type BilateralParams } from '../../types/audio';
import { Fader } from '../controls/Fader';
import { ChannelPanel } from './ChannelPanel';

export function BilateralPanel() {
  const params = useAudioStore((state) => state.bilateral);
  const set = useAudioStore((state) => state.setBilateralParam);
  const { label, steps } = bilateralPatterns[params.pattern];
  const patternLabel = steps.map((step) => step === '–' ? 'rest' : step === 'L' ? 'left' : 'right').join(', ');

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
    <Fader label="Tempo" unit="BPM" value={params.bpm} min={30} max={180} step={1} reset={defaultBilateral.bpm}
      onChange={(value) => set('bpm', value)} />
    <div className="controls-grid">
      <Fader label="Bass pitch" unit="Hz" value={params.pitchHz} min={45} max={160} step={1} reset={defaultBilateral.pitchHz}
        onChange={(value) => set('pitchHz', value)} />
      <Fader label="Pulse length" unit="ms" value={params.lengthMs} min={70} max={300} step={1} reset={defaultBilateral.lengthMs}
        onChange={(value) => set('lengthMs', value)} />
      <Fader label="Kick character" value={params.kick} reset={defaultBilateral.kick} onChange={(value) => set('kick', value)} />
      <Fader label="Stereo width" value={params.width} reset={defaultBilateral.width} onChange={(value) => set('width', value)} />
    </div>
    <p className="hint bilateral-listening"><Headphones size={16} aria-hidden /> Use stereo headphones to hear the sides clearly.</p>
    <p className="hint bilateral-note">These patterns are for listening. EMDR therapy is delivered by a trained clinician.</p>
  </ChannelPanel>;
}
