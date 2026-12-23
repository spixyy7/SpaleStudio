import { create } from 'zustand';
import type { TerminalSession } from '../../shared/types';
import { showScreen, type ScreenEvent } from '../components/workspace/RemoteTiles';
import { useAgentLaunchStore } from '../lib/agent-launch';
import { useAgentScreenStore, type AgentScreen } from '../lib/agent-screen';
import {
  SWARM_EVENT, SWARM_LIVE, SWARM_TOAST, applySwarm, type SwarmLive, type SwarmRuntime, type SwarmTurn,
} from '../lib/remote-swarm-model';
import { emitSwarmEvent, type SwarmEvent } from '../lib/swarm/swarm-events';
import type { SwarmPlanEvent, SwarmRecord } from '../lib/swarm/types';
import { followTileConversation, observeTileTurnState, tileTurnRunning, watchTileConversations } from '../lib/tile-conversation';
import { useNotificationStore } from '../stores/notification-store';
import { useSubagentStore } from '../stores/subagent-store';
import { useSwarmStore } from '../stores/swarm-store';
import { useTerminalStore } from '../stores/terminal-store';
import { emit, project } from './bridge';
import { UNKNOWN, ask, doThere, hear, host, onThere, own, said } from './link';
import { openOlder, readOlder } from './older';

const RENEW_MS = 20_000;
const WHOLE_MS = 40_000;

interface ThereState { link: number; older: boolean; runtime: Record<string, SwarmRuntime> }
export const useThere = create<ThereState>(() => ({ link: 0, older: false, runtime: {} }));

let watched: string | null = null;
let n = -1;
let asking = false;
let turns: SwarmTurn[] = [];
let ahead = Infinity;
let telling = false;
const follows = new Map<string, number>();
const views = new Map<string, SwarmRecord['agentView']>();
const viewsThere = new Map<string, SwarmRecord['agentView']>();
const chatsThere = new Map<string, boolean>();

const withView = (record: SwarmRecord): SwarmRecord => {
  const view = views.has(record.workspaceId) ? views.get(record.workspaceId) : record.agentView;
  return view === record.agentView ? record : { ...record, agentView: view };
};

export function noteView(id: string, view: SwarmRecord['agentView']): void {
  if (viewsThere.has(id) && viewsThere.get(id) !== view) views.delete(id);
  viewsThere.set(id, view);
}

export function asThere(id: string): void {
  if (useThere.getState().older) return;
  views.delete(id);
  const swarm = useSwarmStore.getState().swarms[id];
  if (swarm && swarm.agentView !== viewsThere.get(id)) showSwarms({ ...useSwarmStore.getState().swarms, [id]: { ...swarm, agentView: viewsThere.get(id) } });
  useTerminalStore.setState((state) => ({
    sessions: state.sessions.map((session) => (session.workspaceId === id && !!session.guiMode !== !!chatsThere.get(session.id) ? { ...session, guiMode: chatsThere.get(session.id) } : session)),
  }));
}

export function showSwarms(swarms: Record<string, SwarmRecord>, ready = true): void {
  useSwarmStore.setState((state) => ({
    swarms: Object.fromEntries(Object.entries(swarms).map(([id, record]) => [id, withView(record)])), rev: state.rev + 1, hydrated: state.hydrated || ready,
    hydratedFor: Object.values(swarms)[0]?.projectId ?? null,
  }));
}

export function showSessions(sessions: TerminalSession[]): void {
  useTerminalStore.setState((state) => ({
    sessions: sessions.map((session) => {
      const kept = chatsThere.get(session.id) === !!session.guiMode ? state.sessions.find((one) => one.id === session.id) : undefined;
      chatsThere.set(session.id, !!session.guiMode);
      return kept ? { ...session, guiMode: kept.guiMode } : session;
    }),
  }));
}

function followTurns(): void {
  const now = Date.now();
  for (const { sessionId, archive, cli, conversation, state } of turns) {
    if (conversation) followTileConversation(sessionId, archive, cli, conversation);
    if (state || tileTurnRunning(sessionId, archive, cli)) observeTileTurnState(sessionId, archive, cli, state ?? 'idle', now, now);
  }
}

function showScreens(screens: Record<string, AgentScreen>): void {
  const here = <T extends number | undefined>(at: T) => (at === undefined ? at : at + ahead) as T;
  useAgentScreenStore.setState({
    byId: Object.fromEntries(Object.entries(screens).map(([id, { work, modelAt, turnAt, at, ...rest }]) => [id, {
      ...rest, at: here(at), ...(modelAt === undefined ? {} : { modelAt: here(modelAt) }), ...(turnAt === undefined ? {} : { turnAt: here(turnAt) }),
      ...(work ? { work: { ...work, ...(work.since === undefined ? {} : { since: here(work.since) }) } } : {}),
    }])),
  });
}

function tellFollows(): void {
  if (telling || !started || useThere.getState().older) return;
  telling = true;
  queueMicrotask(() => { telling = false; void watch().catch(() => undefined); });
}

export function followThere(id: string): () => void {
  follows.set(id, (follows.get(id) ?? 0) + 1);
  tellFollows();
  return () => {
    const left = (follows.get(id) ?? 1) - 1;
    if (left > 0) follows.set(id, left); else follows.delete(id);
    tellFollows();
  };
}

function take(live: SwarmLive): void {
  if (!live.full && live.n !== n + 1) { void watch(true).catch(() => undefined); return; }
  n = live.n;
  if (live.full) ahead = Infinity;
  if (live.now !== undefined) ahead = Math.min(ahead, Date.now() - live.now);
  if (live.swarms || live.gone || live.full || live.runtime || live.ready !== undefined) {
    const runtime = live.runtime ?? useThere.getState().runtime;
    const before = useSwarmStore.getState().swarms;
    const next = live.full ? {} : { ...before };
    for (const change of live.swarms ?? []) {
      const record = applySwarm(next[change.id], change);
      if (!record) { void watch(true).catch(() => undefined); return; }
      next[change.id] = record;
      if (change.whole || (change.set && 'agentView' in change.set) || change.unset?.includes('agentView')) noteView(change.id, record.agentView);
    }
    for (const id of live.gone ?? []) delete next[id];
    if (live.runtime) {
      const was = useThere.getState().runtime;
      for (const [id, record] of Object.entries(next)) if (JSON.stringify(was[id]) !== JSON.stringify(runtime[id])) next[id] = { ...record, agents: [...record.agents] };
      useThere.setState({ runtime });
    }
    showSwarms(next, live.ready === true);
  }
  if (live.sessions) showSessions(live.sessions);
  if (live.choices) useSwarmStore.setState({ choices: live.choices });
  if (live.asks) useNotificationStore.setState({ history: live.asks });
  if (live.subs) useSubagentStore.setState({ byParent: live.subs });
  if (live.screens) showScreens(live.screens);
  if (live.launches) useAgentLaunchStore.setState({ here: live.launches as ReturnType<typeof useAgentLaunchStore.getState>['here'] });
  for (const [name, args] of live.events ?? []) {
    if (name === SWARM_EVENT) emitSwarmEvent(args[0] as SwarmEvent);
    else if (name === SWARM_TOAST) host.toast(args[0] as 'info', String(args[1]));
    else emit(name, args);
  }
  if (live.turns) { turns = live.turns; followTurns(); }
}

export async function watch(fresh = false): Promise<void> {
  if (useThere.getState().older) { await readOlder(); return; }
  if (fresh) {
    if (asking) return;
    asking = true;
    n = -1;
  }
  try { await ask('swarm.watch', { id: watched, follow: [...follows.keys()], ...(fresh ? { fresh: true } : {}) }); } finally { if (fresh) asking = false; }
}

export async function look(id: string | null): Promise<void> {
  if (watched === id) return;
  watched = id;
  if (useThere.getState().older) { await openOlder(id); return; }
  await watch();
}

const until = <T>(read: () => T | null | undefined | false, most: number): Promise<T | null> => new Promise((resolve) => {
  const now = read();
  if (now) { resolve(now); return; }
  const end = (value: T | null) => { clearTimeout(timer); off(); resolve(value); };
  const timer = setTimeout(() => end(null), most);
  const off = useSwarmStore.subscribe(() => { const value = read(); if (value) end(value); });
});

async function whole(id: string): Promise<boolean> {
  const record = () => useSwarmStore.getState().swarms[id];
  if (!record()) return false;
  try {
    await look(id);
    if (await until(() => { const now = record(); return now && !now.historyCold; }, WHOLE_MS)) return true;
    throw new Error(`${host.name} did not send this Swarm.`);
  } catch (failure) {
    host.toast('error', said(failure));
    return false;
  }
}

export function showCreated(id: string): () => void {
  void look(id).catch(() => undefined);
  const open = () => {
    if (!useSwarmStore.getState().swarms[id]) return;
    off();
    useSwarmStore.setState({ view: 'swarm', openedWorkspaceId: id });
  };
  const off = useSwarmStore.subscribe(open);
  open();
  return off;
}

let started: Promise<void> | null = null;
export const isStarted = (): boolean => !!started;
export function start(): Promise<void> {
  started ??= (async () => {
    try { await watch(true); } catch (failure) {
      if (!UNKNOWN.test(said(failure))) throw failure;
      useThere.setState({ older: true });
      await readOlder();
      return;
    }
    if (!await until(() => useSwarmStore.getState().hydrated, WHOLE_MS)) throw new Error(`SpaleSwarm is not ready on ${host.name} yet.`);
  })().catch((failure) => { started = null; throw failure; });
  return started;
}

export async function linkedAgain(): Promise<void> {
  if (!started) return;
  await watch(true);
  useThere.setState((state) => ({ link: state.link + 1 }));
}

export function wire(): void {
  const forward = (work: Promise<unknown>) => { void work.catch((failure) => host.toast('error', said(failure))); };
  const real = useSwarmStore.getState();
  useSwarmStore.setState({
    hydrated: false,
    hydrate: () => undefined,
    rehydrate: () => undefined,
    applyResourceBudget: async () => undefined,
    releaseInactiveHistory: async () => undefined,
    ensureHistoryLoaded: whole,
    setSwarmGoal: (id, goal) => forward(doThere('setSwarmGoal', id, goal)),
    markMessagesRead: (id, ids) => { real.markMessagesRead(id, ids); if (ids.length) forward(doThere('markMessagesRead', id, ids)); },
    applyPlanEvents: (id: string, events: SwarmPlanEvent[]) => { forward(doThere('applyPlanEvents', id, events)); return real.applyPlanEvents(id, events); },
    patchSwarm: (id, patch) => { if ('agentView' in patch) { views.set(id, patch.agentView); showSwarms(useSwarmStore.getState().swarms); } },
  });
  project.root = () => { const { openedWorkspaceId, swarms } = useSwarmStore.getState(); return (openedWorkspaceId && swarms[openedWorkspaceId]?.rootPath) || ''; };
  watchTileConversations();
  onThere((event) => {
    if (event.kind === SWARM_LIVE) take(own(event) as unknown as SwarmLive);
    else if (event.kind === 'terminal' || event.kind === 'terminal-data') showScreen(host.name, event as unknown as ScreenEvent);
    else if (event.kind === 'closed') n = -1;
    else if (useThere.getState().older && /^(swarm|session|session-closed)$/.test(event.kind)) void readOlder().catch(() => undefined);
  });
  const off = host.listen(hear);
  const renew = setInterval(() => {
    if (!started) return;
    followTurns();
    void watch(n < 0).catch(() => undefined);
  }, RENEW_MS);
  window.addEventListener('pagehide', () => {
    clearInterval(renew);
    off();
    if (!useThere.getState().older) void host.call('swarm.unwatch').catch(() => undefined);
  });
}
