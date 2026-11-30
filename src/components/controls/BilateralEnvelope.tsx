import { RotateCcw } from 'lucide-react';
import { useEffect, useRef, type CSSProperties, type PointerEvent } from 'react';
import { defaultBilateralShape, minimumEnvelope } from '../../audio/bilateralShape';
import { clamp } from '../../audio/utils/smoothing';
import type { BilateralShape } from '../../types/audio';
import { Fader, keyboardValue } from './Fader';

type EnvelopeKey = 'attackMs' | 'decayMs' | 'sustain' | 'releaseMs';
type EnvelopeHandle = 'attack' | 'decay' | 'release';

export function BilateralEnvelope({ shape, lengthMs, kick, onChange }: {
  shape: BilateralShape;
  lengthMs: number;
  kick: number;
  onChange: (edit: Partial<BilateralShape>) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const plot = useRef<HTMLDivElement>(null);
  const { attackMs, decayMs, sustain, releaseMs } = shape;
  const decayEnd = attackMs + decayMs;
  const releaseStart = lengthMs - releaseMs;
  const { attackMs: minAttack, decayMs: minDecay, releaseMs: minRelease } = minimumEnvelope;
  const defaults = defaultBilateralShape(lengthMs, kick);

  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext('2d');
    if (!element || !context) return;
    const paint = () => {
      const { width, height } = element.getBoundingClientRect();
      if (!width || !height) return;
      const ratio = Math.min(2, devicePixelRatio);
      element.width = Math.round(width * ratio);
      element.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      const x = (ms: number) => ms / lengthMs * width;
      const y = (level: number) => (1 - level) * height;
      context.beginPath();
      context.moveTo(0, height);
      context.bezierCurveTo(x(attackMs / 3), height, x(attackMs * 2 / 3), 0, x(attackMs), 0);
      context.quadraticCurveTo(x(attackMs + decayMs / 2), y(sustain), x(decayEnd), y(sustain));
      context.lineTo(x(releaseStart), y(sustain));
      context.quadraticCurveTo(x(releaseStart + releaseMs / 2), height, width, height);
      const fill = context.createLinearGradient(0, 0, 0, height);
      fill.addColorStop(0, '#f6b96f4c');
      fill.addColorStop(1, '#f6b96f06');
      context.fillStyle = fill;
      context.fill();
      context.strokeStyle = '#ffc783';
      context.lineWidth = 2;
      context.stroke();
    };
    const resize = new ResizeObserver(paint);
    resize.observe(element);
    paint();
    return () => resize.disconnect();
  }, [attackMs, decayMs, decayEnd, lengthMs, releaseMs, releaseStart, sustain]);

  const handles = [
    { id: 'attack', name: 'Attack peak', time: attackMs, level: 1, min: minAttack, max: decayEnd - minDecay },
    { id: 'decay', name: 'Decay end and sustain', time: decayEnd, level: sustain, min: attackMs + minDecay, max: releaseStart },
    { id: 'release', name: 'Release start', time: releaseStart, level: sustain, min: decayEnd, max: lengthMs - minRelease },
  ] as const;

  function move(handle: EnvelopeHandle, time: number, level = sustain) {
    if (handle === 'attack') onChange({ attackMs: time, decayMs: decayEnd - time });
    else if (handle === 'decay') onChange({ decayMs: time - attackMs, sustain: level });
    else onChange({ releaseMs: lengthMs - time });
  }

  function drag(event: PointerEvent<HTMLDivElement>, handle: typeof handles[number]) {
    const bounds = plot.current?.getBoundingClientRect();
    if (!bounds?.width || !bounds.height) return;
    const time = clamp(Math.round((event.clientX - bounds.left) / bounds.width * lengthMs), handle.min, handle.max);
    const level = Math.round(clamp(1 - (event.clientY - bounds.top) / bounds.height) * 100) / 100;
    move(handle.id, time, handle.id === 'decay' ? level : sustain);
  }

  const stages: { key: EnvelopeKey; title: string; min: number; max: number; unit?: string }[] = [
    { key: 'attackMs', title: 'Attack', min: minAttack, max: lengthMs - minDecay - minRelease, unit: 'ms' },
    { key: 'decayMs', title: 'Decay', min: minDecay, max: lengthMs - minAttack - minRelease, unit: 'ms' },
    { key: 'sustain', title: 'Sustain', min: 0, max: 1 },
    { key: 'releaseMs', title: 'Release', min: minRelease, max: lengthMs - minAttack - minDecay, unit: 'ms' },
  ];

  return <section className="bilateral-envelope" aria-label="Amplitude envelope">
    <header className="envelope-title">
      <h3>Amp envelope <small>ADSR</small></h3>
      <button type="button" className="icon-button" aria-label="Reset envelope" onClick={() => {
        onChange({ attackMs: defaults.attackMs, decayMs: defaults.decayMs, sustain: defaults.sustain, releaseMs: defaults.releaseMs });
      }}><RotateCcw size={15} aria-hidden /></button>
    </header>
    <div className="envelope-chart">
      <div className="envelope-plot" ref={plot}>
        <canvas ref={canvas} aria-hidden="true" />
        {handles.map((handle) => <div key={handle.id} tabIndex={0} role="slider" className={`envelope-handle ${handle.id}`}
          aria-label={handle.name} aria-valuemin={handle.min} aria-valuemax={handle.max} aria-valuenow={handle.time}
          aria-valuetext={Math.round(handle.time) + ' ms, ' + Math.round(handle.level * 100) + '%'}
          style={{ '--envelope-x': `${handle.time / lengthMs * 100}%`, '--envelope-y': `${(1 - handle.level) * 100}%` } as CSSProperties}
          onPointerDown={(event) => {
            if (!event.isPrimary || event.button !== 0) return;
            event.currentTarget.focus();
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            if (event.currentTarget.hasPointerCapture(event.pointerId)) drag(event, handle);
          }}
          onKeyDown={(event) => {
            if (handle.id === 'decay' && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
              event.preventDefault();
              const level = Math.round(clamp(sustain + (event.key === 'ArrowUp' ? 0.01 : -0.01)) * 100) / 100;
              move(handle.id, handle.time, level);
              return;
            }
            const time = keyboardValue(event, handle.time, handle.min, handle.max, 1);
            if (time === undefined) return;
            event.preventDefault();
            move(handle.id, time);
          }}><span aria-hidden="true">{handle.id === 'attack' ? 'A' : handle.id === 'decay' ? 'D/S' : 'R'}</span></div>)}
      </div>
      <div className="envelope-scale" aria-hidden="true"><span>0</span><span>{Math.round(lengthMs / 2)}</span><span>{lengthMs} ms</span></div>
    </div>
    <div className="controls-grid">
      {stages.map(({ key, title, min, max, unit }) => <Fader key={key} label={title} value={shape[key]} min={min} max={max}
        unit={unit} step={unit ? 1 : 0.01} reset={defaults[key]}
        onChange={(value) => onChange({ [key]: value })} />)}
    </div>
  </section>;
}
