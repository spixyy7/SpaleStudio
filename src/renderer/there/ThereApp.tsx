import React, { useEffect, useMemo, useState } from 'react';
import { SwarmPanel } from '../components/panels/SwarmPanel';
import { RightPanel } from '../components/right-panel/RightPanel';
import type { SwarmPick } from '../lib/there-host';
import { SWARM_SETUP_STEPS } from '../lib/workspace-wizard-steps';
import { useOpenWorkspacesStore } from '../stores/open-workspaces-store';
import { useSettingsStore } from '../stores/settings-store';
import { stepStage, useStageStore } from '../stores/stage-store';
import { useSwarmStore } from '../stores/swarm-store';
import { useThemeStore } from '../stores/theme-store';
import { host, own } from './link';
import { asThere, isStarted, linkedAgain, look, useThere, wire } from './live';
import './there.css';

const sameLook = () => {
  const [from, to] = [window.parent.document.documentElement, document.documentElement];
  for (const { name, value } of [...from.attributes]) if (to.getAttribute(name) !== value) to.setAttribute(name, value);
  for (const { name } of [...to.attributes]) if (!from.hasAttribute(name)) to.removeAttribute(name);
};

function wireLook(): void {
  const follow = () => {
    sameLook();
    const theme = window.parent.document.documentElement.getAttribute('data-theme');
    if (theme && theme !== useThemeStore.getState().mode) useThemeStore.getState().adopt(theme as ReturnType<typeof useThemeStore.getState>['mode']);
  };
  follow();
  const seen = new MutationObserver(follow);
  seen.observe(window.parent.document.documentElement, { attributes: true });
  const settings = (next: ReturnType<typeof host.settings>) => useSettingsStore.setState({ settings: own(next), loaded: true });
  settings(host.settings());
  const off = host.onSettings(settings);
  window.addEventListener('pagehide', () => { seen.disconnect(); off(); });
}

const SIDE = ['editor', 'git'] as const;

function wireKeys(): void {
  window.addEventListener('keydown', (event) => {
    const { key, code, ctrlKey, metaKey, altKey, shiftKey, repeat } = event;
    if (event.defaultPrevented || !(ctrlKey || metaKey || altKey || /^F\d+$/.test(key)) || /^(Control|Alt|Shift|Meta|AltGraph)$/.test(key)) return;
    const Key = (window.parent as unknown as { KeyboardEvent: typeof KeyboardEvent }).KeyboardEvent;
    const told = new Key('keydown', { key, code, ctrlKey, metaKey, altKey, shiftKey, repeat, bubbles: true, cancelable: true });
    if (!window.parent.document.body.dispatchEvent(told)) event.preventDefault();
  });
  document.addEventListener('contextmenu', (event) => {
    const target = event.target as HTMLElement | null;
    const copyable = target?.closest?.('[data-copy-menu]');
    const chosen = copyable && window.getSelection();
    const selected = chosen && !chosen.isCollapsed && copyable.contains(chosen.anchorNode) && String(chosen).trim();
    if (!target?.closest?.('input, textarea, [contenteditable="true"]') && !selected) event.preventDefault();
  });
}

const scopeNow = () => {
  const { entries, activeKey } = useOpenWorkspacesStore.getState();
  return entries.find((row) => row.key === activeKey)?.swarmWorkspaceId ?? null;
};

function pickNow(): SwarmPick {
  const scope = scopeNow();
  const { view, openedWorkspaceId } = useSwarmStore.getState();
  if (view === 'swarm' && scope && openedWorkspaceId === scope) return { id: scope };
  return view === 'wizard' ? 'new' : null;
}
const nameOf = (pick: SwarmPick): string => (pick === null ? '' : pick === 'new' ? 'new' : `id:${pick.id}`);

let going: string | null = null;
function show(pick: SwarmPick): void {
  if (pick && pick !== 'new') asThere(pick.id);
  if (nameOf(pickNow()) === nameOf(pick) && useOpenWorkspacesStore.getState().entries.length === 1) return;
  going = nameOf(pick);
  const scope = pick && pick !== 'new' ? pick.id : `swarm-${crypto.randomUUID()}`;
  if (pick === 'new') useStageStore.getState().setSwarmStage(null, scope, { view: 'wizard', label: stepStage('Start', 1, SWARM_SETUP_STEPS.length), fromChooser: true });
  useSwarmStore.setState({ view: null, openedWorkspaceId: null });
  useOpenWorkspacesStore.setState({ entries: [{ key: `there:${scope}`, kind: 'swarm', name: 'SpaleSwarm', contents: ['swarm'], renamed: false, swarmWorkspaceId: scope }], activeKey: `there:${scope}` });
  if (!pick || pick === 'new') void look(null).catch(() => undefined);
}

export function prepare(): void {
  wireLook();
  wireKeys();
  wire();
  show(host.pick());
  let last = nameOf(host.pick());
  const tell = () => {
    const pick = pickNow();
    const name = nameOf(pick);
    if (going !== null) { if (name !== going) return; going = null; }
    if (name === last || useSwarmStore.getState().view === null) return;
    last = name;
    host.shown(pick);
  };
  useSwarmStore.subscribe(tell);
  useOpenWorkspacesStore.subscribe(tell);
  host.page = { show: (pick) => { last = nameOf(pick); show(own(pick)); }, linked: () => { void linkedAgain().catch(() => undefined); } };
}

export const ThereApp: React.FC = () => {
  const older = useThere((state) => state.older);
  const [tries, setTries] = useState(0);
  const row = useOpenWorkspacesStore((state) => state.entries.find((one) => one.key === state.activeKey));
  const popout = useMemo(() => (row ? { rowKey: row.key, scope: row.swarmWorkspaceId ?? null, elsewhere: true } : undefined), [row?.key, row?.swarmWorkspaceId]);
  useEffect(() => {
    const page = host.page;
    if (!page) return undefined;
    const { linked } = page;
    page.linked = () => { if (isStarted()) linked(); else setTries((count) => count + 1); };
    return () => { page.linked = linked; };
  }, []);
  return (
    <div className="there-app">
      {older && <p className="there-older" role="status">{`The SpaleStudio on ${host.name} is an older version. Update it there for everything a Swarm can do.`}</p>}
      <div className="there-row">
        <div className="there-main"><SwarmPanel key={tries} popout={popout} /></div>
        <RightPanel only={SIDE} />
      </div>
    </div>
  );
};
