import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AppWindow, ChevronRight, MessagesSquare, Monitor, Plus, RefreshCw, SlidersHorizontal, SquareTerminal, Users, X } from 'lucide-react';
import type { SshComputer } from '../../lib/ssh-computers';
import type { OtherSpace } from '../../../shared/types';
import { useRemoteStudio, type RemotePick } from '../../stores/remote-studio-store';
import { useDestinationStore } from '../../stores/destination-store';
import { useOpenWorkspacesStore } from '../../stores/open-workspaces-store';
import { useSpaceStageStore } from '../../stores/space-stage-store';
import { heardSpaces, lookForOtherSpaces, movedTo, notStarted, spaceTitle, startsSpacesThere, useOtherSpaces } from '../../lib/other-spaces';
import { newSpaceOn } from '../../lib/space-on-computer';
import { reachOf, remoteChatHost } from '../../lib/remote-chat-host';
import { SpaleChatPanel } from '../panels/SpaleChatPanel';
import { terminalClosePrompt } from '../layout/close-view';
import { KindMark } from '../layout/home-marks';
import { ComputerMark } from '../layout/SidebarComputers';
import { RemotePrograms, RemoteScreen } from './RemoteDesk';
import { RemoteGrid, reason, showScreen, type Call, type ScreenEvent, type ThereSession } from './RemoteTiles';
import { RemoteSpaceEditor, canEditFully } from './RemoteSpaceEditor';
import { RemoteSpaceStart } from './RemoteSpaceStart';
import { SwarmsThere } from './SwarmsThere';
import './remote-studio.css';

export { useRemoteStudio };

interface SpaceRow { id: string; name: string; sessionIds: string[]; setup?: boolean }

/** The page of another computer, over the SpaleSpace that is open here, as Dashboard and Chat are. */
export const RemoteStudio: React.FC = () => {
  const computer = useRemoteStudio((state) => state.computer);
  const close = useRemoteStudio((state) => state.close);
  const shown = !!computer;
  // Going anywhere else here leaves it: to a page, to a SpaleSpace, or into setting one up.
  useEffect(() => {
    if (!shown) return undefined;
    const off = [
      useDestinationStore.subscribe((s) => { if (s.open) close(); }),
      useOpenWorkspacesStore.subscribe((s, was) => { if (s.activeKey !== was.activeKey) close(); }),
      useSpaceStageStore.subscribe((s, was) => { if (s.stage && !was.stage) close(); }),
    ];
    return () => off.forEach((end) => end());
  }, [shown, close]);
  if (!computer) return null;
  const host = document.querySelector('.app-main');
  const page = <RemoteStudioPage key={computer.id} computer={computer} floating={!host} />;
  return host ? createPortal(page, host) : page;
};

const VIEWS: Array<{ id: string; label: string; icon: React.ReactNode; pick: RemotePick; on: (pick: RemotePick) => boolean }> = [
  { id: 'terminals', label: 'Terminals', icon: <SquareTerminal size={14} />, pick: { kind: 'terminals' }, on: (p) => p.kind === 'terminals' },
  { id: 'swarms', label: 'Swarms', icon: <Users size={14} />, pick: { kind: 'swarm' }, on: (p) => p.kind === 'swarm' || (p.kind === 'new' && p.what === 'swarm') },
  { id: 'chats', label: 'Chats', icon: <MessagesSquare size={14} />, pick: { kind: 'chat' }, on: (p) => p.kind === 'chat' || (p.kind === 'new' && p.what === 'chat') },
  { id: 'programs', label: 'Programs', icon: <AppWindow size={14} />, pick: { kind: 'desk', what: 'programs' }, on: (p) => p.kind === 'desk' && p.what === 'programs' },
  { id: 'screen', label: 'Screen', icon: <Monitor size={14} />, pick: { kind: 'desk', what: 'screen' }, on: (p) => p.kind === 'desk' && p.what === 'screen' },
];

const READ_AGAIN_MS = 300;
const WATCH_RENEW_MS = 20_000;
const FIRST_TERMINAL_MS = 30_000;

/** The chats of that computer, in SpaleChat itself. It reaches that computer on its own, so it is shown at once. */
const ChatsThere: React.FC<{ computer: SshComputer; pick: RemotePick }> = ({ computer, pick }) => {
  const host = remoteChatHost(computer);
  useEffect(() => host.use(), [host]);
  const id = pick.kind === 'chat' ? pick.id : undefined;
  const fresh = pick.kind === 'new';
  useEffect(() => {
    if (fresh) void host.startNew();
    else if (id && host.store.getState().selectedId !== id) host.store.getState().select(id);
  }, [host, fresh, id]);
  return <div className="rst-chat"><SpaleChatPanel host={host} /></div>;
};

/** Open once the link to that computer is there; what is asked before then waits for it instead of failing. */
interface Linked { wait: Promise<void>; open: () => void; fail: (why: unknown) => void; settled: boolean }
function linking(): Linked {
  const gate = { settled: false } as Linked;
  gate.wait = new Promise<void>((open, fail) => {
    gate.open = () => { gate.settled = true; open(); };
    gate.fail = (why) => { gate.settled = true; fail(why); };
  });
  gate.wait.catch(() => undefined);
  return gate;
}

const RemoteStudioPage: React.FC<{ computer: SshComputer; floating: boolean }> = ({ computer, floating }) => {
  const { space, pick, open, go, close, everySpace } = useRemoteStudio();
  const told = useOtherSpaces((s) => s.computers.find((one) => one.id === computer.id));
  const [phase, setPhase] = useState<'connecting' | 'ready' | 'failed'>('connecting');
  const [error, setError] = useState('');
  const [tries, setTries] = useState(0);
  const [spaces, setSpaces] = useState<SpaceRow[] | null>(null);
  const [sessions, setSessions] = useState<ThereSession[] | null>(null);
  const [editing, setEditing] = useState(false);
  const [big, setBig] = useState(false);
  const linked = useRef<Linked | null>(null);
  const lastSpaces = useRef<SpaceRow[] | null>(null);
  linked.current ??= linking();
  const call: Call = useCallback(async (method, params = {}) => {
    if (!window.spalestudio.remoteCall) throw new Error('This build cannot reach another SpaleStudio yet.');
    await linked.current?.wait;
    return window.spalestudio.remoteCall(computer.name, method, params);
  }, [computer.name]);

  // What that computer last said, to the sidebar or to this page before, is shown at once; it is read again behind it.
  useEffect(() => {
    let live = true;
    void Promise.resolve(window.spalestudio.remoteSeen?.(computer.name)).then((seen) => {
      if (!live || !seen) return;
      const there = seen['sessions.list']?.sessions;
      const open = seen['workspaces.list']?.workspaces;
      if (Array.isArray(there) && Array.isArray(open)) { setSessions((now) => now ?? there); setSpaces((now) => now ?? open); lastSpaces.current ??= open; }
    }).catch(() => undefined);
    return () => { live = false; };
  }, [computer.name]);

  const readTerminals = useCallback(async () => {
    try {
      const [listed, open] = await Promise.all([call('sessions.list') as Promise<{ sessions: ThereSession[] }>, call('workspaces.list') as Promise<{ workspaces: SpaceRow[] }>]);
      setSessions(listed.sessions);
      const { space: looked, follow } = useRemoteStudio.getState();
      const moved = looked && movedTo(looked, lastSpaces.current, open.workspaces);
      lastSpaces.current = open.workspaces;
      if (moved) follow(looked.id, { ...looked, id: moved.id, name: moved.name, terminals: moved.sessionIds, setup: undefined });
      setSpaces(open.workspaces);
      heardSpaces(computer.id, open.workspaces, listed.sessions);
    } catch (failure) { setError(reason(failure)); }
  }, [call, computer.id]);
  useEffect(() => {
    let live = true;
    let renew: ReturnType<typeof setInterval> | null = null;
    if (!linked.current || linked.current.settled) linked.current = linking();
    const gate = linked.current;
    setPhase('connecting'); setError('');
    void (async () => {
      try {
        if (!window.spalestudio.remoteConnect) throw new Error('This build cannot reach another SpaleStudio yet.');
        await window.spalestudio.remoteConnect(reachOf(computer), computer.name);
        gate.open();
        if (!live) return;
        // A link that was given up on the way, for the one that answered now, said it ended: it did not.
        setPhase('ready'); setError('');
        // That computer stops telling a watcher that did not come back within 45 s: the page comes back every 20.
        void call('sessions.watch').catch(() => undefined);
        renew = setInterval(() => { void call('sessions.watch').catch(() => undefined); }, WATCH_RENEW_MS);
        await readTerminals();
      } catch (failure) { gate.fail(failure); if (live) { setPhase('failed'); setError(reason(failure)); } }
    })();
    return () => {
      live = false;
      if (renew) clearInterval(renew);
      void Promise.resolve().then(() => call('sessions.unwatch')).catch(() => undefined);
    };
  }, [computer, tries]);

  useEffect(() => {
    if (!window.spalestudio.onRemoteEvent) return undefined;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const off = window.spalestudio.onRemoteEvent((message) => {
      if (message?.computer !== computer.name) return;
      const event = message.event as { kind: string; sessionId?: string };
      if (event?.kind === 'terminal' || event?.kind === 'terminal-data') { if (event.sessionId) showScreen(computer.name, event as ScreenEvent); return; }
      if (event?.kind === 'closed') { setPhase('failed'); setError(`The connection to ${computer.name} ended.`); return; }
      if (timer || !/^(session|session-closed|spaces)$/.test(event?.kind ?? '')) return;
      timer = setTimeout(() => { timer = null; void readTerminals(); }, READ_AGAIN_MS);
    });
    return () => { off?.(); if (timer) clearTimeout(timer); };
  }, [computer.name, readTerminals]);

  useEffect(() => { setError(''); if (pick.kind !== 'desk') setBig(false); }, [pick.kind]);
  useEffect(() => { setEditing(false); }, [space?.id]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || editing) return;
      if ((e.target as HTMLElement | null)?.closest?.('.rst-term, .rst-screen, input, textarea, select')) return;
      close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close, editing]);

  const here = space && spaces ? spaces.find((one) => one.id === space.id) : undefined;
  const gone = !!space && !!spaces && !here;
  const shown = useMemo(() => (!sessions ? null : !space ? sessions : sessions.filter((one) => (here?.sessionIds ?? space.terminals).includes(one.id))), [sessions, space, here]);
  const focusedId = pick.kind === 'terminals' ? (shown?.find((one) => one.id === pick.id) ?? shown?.[0])?.id ?? null : null;
  const [starting, setStarting] = useState<string | null>(null);
  useEffect(() => {
    if (!starting) return undefined;
    if (shown?.length || starting !== space?.id) { setStarting(null); return undefined; }
    const timer = setTimeout(() => setStarting(null), FIRST_TERMINAL_MS);
    return () => clearTimeout(timer);
  }, [starting, shown?.length, space?.id]);
  const fresh = !!space && !space.swarm && !gone && !!shown && notStarted(here ?? space, shown.length, told?.version);
  const title = space ? spaceTitle({ ...space, ...here, name: here?.name || space.name }, shown?.length ?? space.terminals.length, told?.version) : computer.name;
  const started = useCallback((id: string, name: string) => {
    setStarting(id);
    open(computer, { id, name, terminals: [], shells: [], swarm: null });
    void readTerminals();
    void lookForOtherSpaces(true);
  }, [computer, open, readTerminals]);
  const closeTerminal = async (session: ThereSession) => {
    const ask = terminalClosePrompt(session.name, session.state === 'working' ? true : session.state === 'ended' ? false : null);
    if (ask && !(await window.spalestudio.showConfirmDialog(ask.title, ask.body, ask.confirmLabel))) return;
    try { await call('session.close', { sessionId: session.id }); await readTerminals(); void lookForOtherSpaces(true); } catch (failure) { setError(reason(failure)); }
  };
  const makeSpace = () => { close(); newSpaceOn(computer.id); };
  /** Its chats are SpaleChat itself, so they have no head of their own: the sidebar and Escape lead away. */
  const chatting = pick.kind === 'chat' || (pick.kind === 'new' && pick.what === 'chat');
  const swarming = pick.kind === 'swarm' || (pick.kind === 'new' && pick.what === 'swarm');
  const swarmsOpened = useRef(false);
  if (swarming) swarmsOpened.current = true;
  const onSwarm = useCallback((next: RemotePick) => {
    const now = useRemoteStudio.getState().pick;
    if (now.kind !== 'swarm' && !(now.kind === 'new' && now.what === 'swarm')) return;
    go(next);
    if (next.kind === 'swarm' && next.id) void lookForOtherSpaces(true);
  }, [go]);

  return (
    <div className={`rst${floating ? ' is-floating' : ''}${big && pick.kind === 'desk' && pick.what === 'screen' ? ' is-big' : ''}`} role="region" aria-label={`SpaleStudio on ${computer.name}`}>
      {!chatting && <header className="rst-hd">
        <ComputerMark state={phase === 'ready' ? 'on' : phase === 'connecting' ? 'asking' : 'off'} />
        <div className="rst-title">
          {space && pick.kind === 'terminals' ? (
            <span className="rst-crumbs">
              <button type="button" onClick={everySpace} title={`Everything on ${computer.name}`}>{computer.name}</button>
              <ChevronRight size={13} aria-hidden="true" />
              <b title={title}>{title}</b>
            </span>
          ) : <b>{computer.name}</b>}
          <span className={`rst-phase is-${phase}`}>{phase === 'connecting' ? 'Connecting… (it opens there if it is closed)' : phase === 'ready' ? (told?.version ? `Connected · SpaleStudio ${told.version}` : 'Connected') : 'Not connected'}</span>
        </div>
        <div className="rst-views" role="tablist" aria-label={`What to show of ${computer.name}`}>
          {VIEWS.map((view) => (
            <button key={view.id} type="button" role="tab" aria-selected={view.on(pick)} className={view.on(pick) ? 'is-on' : ''} title={view.label} aria-label={view.label} onClick={() => go(view.pick)}>{view.icon}<span>{view.label}</span></button>
          ))}
        </div>
        <div className="rst-acts">
          {space && pick.kind === 'terminals' && !(fresh && startsSpacesThere(told?.version)) && (
            <button type="button" className="rst-btn" disabled={phase !== 'ready' || !shown || gone} onClick={() => setEditing(true)} title="Name, shells and agents of this SpaleSpace"><SlidersHorizontal size={13} /><span>Edit SpaleSpace</span></button>
          )}
          {!space && pick.kind === 'terminals' && (
            <button type="button" className="rst-btn" onClick={makeSpace}><Plus size={13} /><span>New SpaleSpace</span></button>
          )}
          <button type="button" className="rst-icon" onClick={() => { void readTerminals(); }} disabled={phase !== 'ready'} title="Read again" aria-label="Read again"><RefreshCw size={14} /></button>
          <button type="button" className="rst-icon" onClick={close} title="Back to this computer" aria-label="Close"><X size={15} /></button>
        </div>
      </header>}
      {error && <p className="rst-error" role="alert"><span>{error}</span>{phase === 'failed' && <button type="button" className="rst-btn" onClick={() => setTries((n) => n + 1)}>Try again</button>}</p>}
      <div className="rst-body">
        {pick.kind === 'terminals' && (
          !shown ? phase !== 'failed' && <div className="rst-wait"><RefreshCw size={16} className="rst-spin" /><span>{phase === 'connecting' ? `Reaching ${computer.name}…` : `Reading the terminals on ${computer.name}…`}</span></div>
          : shown.length === 0 && space && starting === space.id && !gone ? <div className="rst-wait" role="status"><RefreshCw size={16} className="rst-spin" /><span>{`Starting it on ${computer.name}…`}</span></div>
          : fresh && space ? <RemoteSpaceStart key={space.id} computer={computer} spaceId={space.id} version={told?.version} ready={phase === 'ready'} call={call} onStarted={started} />
          : shown.length === 0 ? (
            <div className="rst-none">
              <span className="rst-none-mark" aria-hidden="true"><KindMark kind="space" size={22} /></span>
              <b>{gone ? `${space?.name ?? 'This SpaleSpace'} is closed on ${computer.name}` : space ? 'Nothing is open in it' : `No terminal is open on ${computer.name}`}</b>
              <span>{space && !gone ? 'Edit it to open terminals and agents there.' : `Open a SpaleSpace whose terminals run on ${computer.name}.`}</span>
              {space && !gone
                ? <button type="button" className="rst-btn is-primary" onClick={() => setEditing(true)}><SlidersHorizontal size={13} />Edit SpaleSpace</button>
                : <button type="button" className="rst-btn is-primary" onClick={makeSpace}><Plus size={13} />New SpaleSpace on {computer.name}</button>}
            </div>
          ) : <RemoteGrid computer={computer.name} sessions={shown} focusedId={focusedId} call={call} onFocus={(id) => { if (id !== focusedId || pick.kind !== 'terminals' || pick.id !== id) go({ kind: 'terminals', id }); }} onClose={(one) => void closeTerminal(one)} />
        )}
        {chatting && <ChatsThere computer={computer} pick={pick} />}
        {(swarming || swarmsOpened.current) && <SwarmsThere computer={computer} pick={pick} ready={phase === 'ready'} call={call} onShown={onSwarm} />}
        {pick.kind === 'desk' && phase !== 'failed' && (
          <section className="rst-main">
            {pick.what === 'programs' ? <RemotePrograms computer={computer.name} call={call} /> : <RemoteScreen computer={computer.name} host={computer.host} call={call} big={big} onBig={setBig} />}
          </section>
        )}
      </div>
      {editing && space && shown && (
        <RemoteSpaceEditor computer={computer} space={{ id: space.id, name: title }} sessions={shown} full={canEditFully(told?.version)} call={call}
          onCancel={() => { setEditing(false); void readTerminals(); }}
          onDone={() => { setEditing(false); void readTerminals(); void lookForOtherSpaces(true); }} />
      )}
    </div>
  );
};
