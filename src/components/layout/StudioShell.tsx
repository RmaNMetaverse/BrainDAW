import { useEffect, useRef } from 'react';
import { Power } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { audioEngine } from '../../audio/AudioEngineManager';
import { useAudioStore } from '../../store/useAudioStore';
import { BrainwavePanel } from '../channels/BrainwavePanel';
import { BilateralPanel } from '../channels/BilateralPanel';
import { channels, setChannelVolume, toggleChannel } from '../channels/ChannelPanel';
import { NaturePanel } from '../channels/NaturePanel';
import { SynthPadPanel } from '../channels/SynthPadPanel';
import { Fader } from '../controls/Fader';
import { MasterTransport } from './MasterTransport';

function MiniMixer() {
  const state = useAudioStore(useShallow((s) => ({
    brainwave: s.brainwave, nature: s.nature, synthPad: s.synthPad, bilateral: s.bilateral, activeMobileTab: s.activeMobileTab,
  })));
  return <div className="mini-mixer" aria-label="Channel balance">
    {channels.map(({ id, name, tab }) => <div className={'mini-channel ' + id} key={id}>
      <div><button type="button" className="mini-power icon-button" aria-label={name + ' power'} aria-pressed={state[id].enabled}
        onClick={() => toggleChannel(id)}><Power size={14} aria-hidden /></button>
        <button type="button" className="tab" aria-label={name} aria-pressed={state.activeMobileTab === id}
          onClick={() => useAudioStore.setState({ activeMobileTab: id })}>{tab}</button></div>
      <Fader label={name + ' balance'} value={state[id].volume} onChange={(volume) => setChannelVolume(id, volume)} />
    </div>)}
  </div>;
}

export function StudioShell() {
  const error = useAudioStore((state) => state.error);
  const pointerStart = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || document.querySelector('dialog[open]') ||
          (event.target as HTMLElement | null)?.closest('input,button,select,textarea,[role="slider"],[contenteditable]')) return;
      if (event.code === 'Space') {
        event.preventDefault();
        void audioEngine.togglePlay();
      }
      if (event.key.toLowerCase() === 'm') useAudioStore.getState().toggleMute();
      if (['1', '2', '3', '4'].includes(event.key)) toggleChannel(channels[Number(event.key) - 1].id);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);
  return <main className="studio">
    <div className="pinned"><MasterTransport /><MiniMixer /></div>
    {error && <p className="error" role="alert">{error}</p>}
    <div className="console" onTouchStart={(event) => {
      if ((event.target as HTMLElement).closest('button,input,select,[role="slider"],.xy-pad')) return;
      pointerStart.current = { x: event.touches[0].clientX, y: event.touches[0].clientY };
    }} onTouchCancel={() => { pointerStart.current = null; }} onTouchEnd={(event) => {
      const start = pointerStart.current;
      pointerStart.current = null;
      if (!start || !window.matchMedia('(max-width: 767px)').matches) return;
      const delta = event.changedTouches[0].clientX - start.x;
      if (Math.abs(delta) < 65 || Math.abs(delta) < Math.abs(event.changedTouches[0].clientY - start.y) * 1.5) return;
      const index = channels.findIndex(({ id }) => id === useAudioStore.getState().activeMobileTab);
      const next = (index + (delta < 0 ? 1 : channels.length - 1)) % channels.length;
      useAudioStore.setState({ activeMobileTab: channels[next].id });
    }}>
      <BrainwavePanel /><NaturePanel /><SynthPadPanel /><BilateralPanel />
    </div>
    <footer className="studio-footer"><a href={import.meta.env.BASE_URL + 'biomes/credits.md'} target="_blank" rel="noreferrer">Field recording credits</a><span>Space to play · M to mute · 1–4 to toggle engines</span></footer>
  </main>;
}
