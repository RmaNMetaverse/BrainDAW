import { AudioLines, Headphones, Leaf, Waves } from 'lucide-react';
import type { ReactNode } from 'react';
import { hapticTick } from '../../platform/platformBridge';
import { useAudioStore } from '../../store/useAudioStore';
import type { Channel } from '../../types/audio';
import { Fader } from '../controls/Fader';

export const channels = [
  { id: 'brainwave', name: 'Brainwave', tab: 'Brainwave', sub: 'Entrainment', Icon: AudioLines },
  { id: 'nature', name: 'Nature', tab: 'Nature', sub: 'Soundscape', Icon: Leaf },
  { id: 'synthPad', name: 'Synth Pad', tab: 'Synth Pad', sub: 'Generative harmony', Icon: Waves },
  { id: 'bilateral', name: 'Bilateral Beats', tab: 'Bilateral', sub: 'EMDR-inspired audio', Icon: Headphones },
] as const;

export function toggleChannel(channel: Channel) {
  hapticTick();
  useAudioStore.setState((state) => ({ [channel]: { ...state[channel], enabled: !state[channel].enabled } }));
}

export function setChannelVolume(channel: Channel, volume: number) {
  useAudioStore.setState((state) => ({ [channel]: { ...state[channel], volume } }));
}

export function ChannelPanel({ channel, children }: { channel: Channel; children: ReactNode }) {
  const { name, sub, Icon } = channels.find(({ id }) => id === channel)!;
  const active = useAudioStore((state) => state.activeMobileTab === channel);
  const { enabled, volume } = useAudioStore((state) => state[channel]);
  return <section className={'channel ' + channel} data-active={active} data-powered={enabled} aria-label={name + ' channel'}>
    <header className="channel-header">
      <span className="channel-icon"><Icon size={22} aria-hidden /></span>
      <div><h2>{name}</h2><p>{sub}</p></div>
      <button className="channel-toggle" aria-label={'Enable ' + name} aria-pressed={enabled} onClick={() => toggleChannel(channel)}><i />{enabled ? 'On' : 'Off'}</button>
    </header>
    <Fader label={name + ' level'} value={volume} onChange={(value) => setChannelVolume(channel, value)} />
    {children}
  </section>;
}
