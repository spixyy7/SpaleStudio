import React, { useEffect, useMemo, useRef } from 'react';
import type { SshComputer } from '../../lib/ssh-computers';
import { openUrl } from '../../lib/browser/open-url';
import { foldersOn } from '../../lib/space-on-computer';
import type { SwarmPick, ThereEvent, ThereFrame, ThereHost } from '../../lib/there-host';
import type { RemotePick } from '../../stores/remote-studio-store';
import { useSettingsStore } from '../../stores/settings-store';
import { useToastStore } from '../../stores/toast-store';
import type { Call } from './RemoteTiles';

const swarmIn = (pick: RemotePick): SwarmPick | undefined =>
  (pick.kind === 'swarm' ? (pick.id ? { id: pick.id } : null) : pick.kind === 'new' && pick.what === 'swarm' ? 'new' : undefined);

export const SwarmsThere: React.FC<{ computer: SshComputer; pick: RemotePick; ready: boolean; call: Call; onShown: (pick: RemotePick) => void }> = ({ computer, pick, ready, call, onShown }) => {
  const wanted = swarmIn(pick);
  const kept = useRef<SwarmPick>(wanted ?? null);
  if (wanted !== undefined) kept.current = wanted;
  const shown = useRef(onShown);
  shown.current = onShown;
  const host = useMemo<ThereHost>(() => ({
    id: computer.id,
    name: computer.name,
    pick: () => kept.current,
    call,
    listen: (heard) => window.spalestudio.onRemoteEvent?.((message) => { if (message?.computer === computer.name) heard(message.event as ThereEvent); }) ?? (() => undefined),
    folders: foldersOn(computer),
    app: window.spalestudio,
    settings: () => useSettingsStore.getState().settings,
    onSettings: (changed) => useSettingsStore.subscribe((state, before) => { if (state.settings !== before.settings) changed(state.settings); }),
    saveSettings: (partial) => useSettingsStore.getState().updateSettings(partial),
    openUrl: (url) => openUrl(url),
    toast: (type, message, duration) => useToastStore.getState().addToast(type, message, duration),
    shown: (next) => shown.current(next === 'new' ? { kind: 'new', what: 'swarm' } : next ? { kind: 'swarm', id: next.id } : { kind: 'swarm' }),
  }), [computer, call]);

  const key = wanted === undefined ? undefined : JSON.stringify(wanted);
  useEffect(() => { if (key !== undefined) host.page?.show(JSON.parse(key) as SwarmPick); }, [host, key]);
  const wasReady = useRef(ready);
  useEffect(() => {
    if (ready && !wasReady.current) host.page?.linked();
    wasReady.current = ready;
  }, [host, ready]);

  return (
    <iframe key={computer.id} className="rst-swarm" hidden={wanted === undefined} title={`SpaleSwarm on ${computer.name}`} src="./there.html"
      ref={(frame) => { if (frame) (frame as ThereFrame).spaleThere = host; }} />
  );
};
