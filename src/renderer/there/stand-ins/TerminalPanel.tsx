import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { Terminal } from '@xterm/xterm';
import { SearchAddon } from '@xterm/addon-search';
import { ArrowDown } from 'lucide-react';
import type { TerminalSession } from '../../../shared/types';
import { RECONNECT } from '../../lib/remote-swarm-model';
import { awaitingPermissionMenu } from '../../lib/agent-gate';
import { editStudioTerminalDraft, studioTerminalDraft, subscribeStudioTerminalDraft, terminalComposerHasDraft } from '../../lib/agent-session-input';
import { unwatchAgentScreen, watchAgentScreen } from '../../lib/agent-screen';
import { isNativeChoiceInput, parseNativeChoiceScreen } from '../../lib/native-choice';
import { permissionScreen } from '../../lib/permission-context';
import {
  holdSwarmTerminalDraft, subscribeSwarmTerminalDraft, swarmTerminalDraft, swarmTerminalReconnectArchive, validSwarmTerminalOperator, type SwarmTerminalOperatorContext,
} from '../../lib/swarm/terminal-operator';
import { registerTileSender } from '../../lib/tile-senders';
import { useNotificationStore } from '../../stores/notification-store';
import { terminalInstances, useTerminalStore } from '../../stores/terminal-store';
import { ContextMenu, type ContextMenuItem } from '../../components/common/ContextMenu';
import { AgentViewSwitch } from '../../components/terminal/AgentViewSwitch';
import { OperatorDraftLine } from '../../components/terminal/OperatorDraftLine';
import { SwarmConversationRecovery } from '../../components/terminal/SwarmConversationRecovery';
import { watchLatestOutput } from '../../components/terminal/latest-output';
import { TerminalSearchBar } from '../../components/terminal/TerminalSearchBar';
import { askedIn } from '../../components/terminal/TileAsk';
import { terminalSearchOptions } from '../../components/terminal/terminal-search';
import { useTurnWaiting } from '../../components/terminal/use-turn-waiting';
import { LiveTerminal } from '../../components/workspace/RemoteTiles';
import { ask, host, said } from '../link';
import { followThere, useThere } from '../live';
import { run } from './controller';

const TileChat = React.lazy(() => import('../../components/terminal/TileChat').then((module) => ({ default: module.TileChat })));
const NO_RESULTS = { resultIndex: -1, resultCount: 0 };
const SWITCH_MS = 200;
const PASTE = ['\u001b[200~', '\u001b[201~'] as const;

interface Props {
  session: TerminalSession;
  visible?: boolean;
  embedded?: boolean;
  swarmOperator?: SwarmTerminalOperatorContext;
  onHistoryState?: (state: 'loading' | 'ready' | 'failed') => void;
  [key: string]: unknown;
}

const savedOf = (archiveId: string) => async () => {
  const kept = await window.spalestudio.terminalArchiveRestore(archiveId);
  return { screen: kept.data, cols: kept.cols, rows: kept.rows };
};

export const TerminalPanel: React.FC<Props> = ({ session, visible: panelVisible = true, swarmOperator, onHistoryState }) => {
  const live = useTerminalStore((state) => state.sessions.find((one) => one.id === session.id)) ?? session;
  const link = useThere((state) => state.link);
  const context = swarmOperator && validSwarmTerminalOperator(swarmOperator) ? swarmOperator : undefined;
  const draft = context ? swarmTerminalDraft(context) : studioTerminalDraft(session.id);
  const reconnect = context && !live.isActive ? swarmTerminalReconnectArchive(context) : undefined;
  const [, draw] = useState(0);
  const redraw = useCallback(() => draw((count) => count + 1), []);
  useEffect(() => {
    const off = [subscribeStudioTerminalDraft(draft, redraw), ...(context ? [subscribeSwarmTerminalDraft(context, redraw)] : [])];
    return () => off.forEach((stop) => stop());
  }, [draft, redraw, context?.workspaceId, context?.agentId]);

  const chat = live.guiMode === true;
  const [chatMounted, setChatMounted] = useState(chat);
  const [leaving, setLeaving] = useState(false);
  const wasChat = useRef(chat);
  useEffect(() => {
    if (chat) setChatMounted(true);
    const left = wasChat.current && !chat;
    wasChat.current = chat;
    setLeaving(left);
    if (!left) return undefined;
    const timer = setTimeout(() => setLeaving(false), SWITCH_MS);
    return () => clearTimeout(timer);
  }, [chat]);
  const chatShown = chat || leaving;
  useEffect(() => (chat && panelVisible ? followThere(session.id) : undefined), [chat, panelVisible, session.id]);
  const waits = useTurnWaiting(live, chat);
  const asking = useNotificationStore((state) => chat && !!askedIn(state, session.id)) || waits;

  const term = useRef<Terminal | null>(null);
  const [error, setError] = useState('');
  const [behind, setBehind] = useState(false);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<boolean | null>(null);
  const [results, setResults] = useState(NO_RESULTS);
  const search = useRef<SearchAddon | null>(null);
  const searchInput = useRef<HTMLInputElement>(null);

  const history = useRef(onHistoryState);
  history.current = onHistoryState;
  useEffect(() => { history.current?.(live.isActive ? 'ready' : 'loading'); }, [session.id, live.isActive]);
  const onLive = useCallback((shown: boolean) => { if (shown) history.current?.('ready'); }, []);
  const onError = useCallback((text: string) => { setError(text); if (text) history.current?.('failed'); }, []);

  const setChat = useCallback((next: boolean) => {
    if (next) setSearching(false);
    useTerminalStore.getState().setGuiMode(session.id, next);
  }, [session.id]);

  const sendChat = useCallback(async (text: string) => { await ask('session.send', { sessionId: session.id, text }); }, [session.id]);
  const interrupt = useCallback(() => {
    void ask('session.interrupt', { sessionId: session.id }).catch((failure) => host.toast('error', `The stop could not be confirmed. Open the terminal to check: ${said(failure)}`));
  }, [session.id]);
  useEffect(() => registerTileSender(session.id, { send: sendChat, interrupt }), [session.id, sendChat, interrupt]);

  const submit = useCallback(async () => {
    if (!context || draft.sending || !draft.text.trim()) return;
    const text = draft.text;
    draft.sending = true;
    draft.status = live.isActive ? 'Sending...' : 'Resuming conversation. Your message is kept until its input is ready.';
    redraw();
    try {
      const done = useThere.getState().older
        ? await ask('session.send', { sessionId: session.id, text })
        : await run<{ [RECONNECT]?: string; error?: string } | true>('tell', context, text);
      const archive = done && typeof done === 'object' ? (done as { [RECONNECT]?: string })[RECONNECT] : undefined;
      if (archive) { holdSwarmTerminalDraft(context, `Held: ${(done as { error?: string }).error ?? ''}`, archive); return; }
      if (draft.text === text) { draft.text = ''; draft.cursor = 0; }
      draft.sending = false;
      holdSwarmTerminalDraft(context, 'Sent as Operator.');
    } catch (failure) { holdSwarmTerminalDraft(context, `Held: ${said(failure)} Press Enter to retry this message.`); }
  }, [context, draft, live.isActive, session.id, redraw]);

  const typed = useCallback((data: string, on: Terminal): boolean => {
    if (!context) return false;
    if (live.isActive) {
      if (data === '\r' && !draft.text && !draft.sending && terminalComposerHasDraft(on)) return false;
      const screen = permissionScreen(session.id);
      const picks = data.length > 1 || /^[0-9\r\n\x1b]$/.test(data);
      if (isNativeChoiceInput(data) && (awaitingPermissionMenu(session.id, screen ?? undefined, live.cliId) || (picks && !!parseNativeChoiceScreen(screen)))) return false;
    }
    const pasted = data.length > 1 && /[\r\n]/.test(data) && !data.includes(PASTE[0]);
    const action = editStudioTerminalDraft(draft, pasted ? PASTE[0] + data.replace(/\r\n?/g, '\n') + PASTE[1] : data);
    if (action === 'submit') void submit(); else redraw();
    return action !== 'raw';
  }, [context, draft, live.isActive, live.cliId, session.id, submit, redraw]);

  const copy = useCallback((): boolean => {
    const text = term.current?.getSelection();
    if (!text) return false;
    window.spalestudio.clipboardWriteText(text);
    term.current?.clearSelection();
    return true;
  }, []);
  const paste = useCallback(async () => {
    const clip = await window.spalestudio.clipboardSnapshot?.();
    if (clip?.text) term.current?.paste(clip.text);
    term.current?.focus();
  }, []);

  const typedNow = useRef(typed);
  typedNow.current = typed;
  const onInput = useCallback((data: string, on: Terminal) => typedNow.current(data, on), []);
  const onTerm = useCallback((on: Terminal) => {
    term.current = on;
    const addon = new SearchAddon();
    on.loadAddon(addon);
    search.current = addon;
    terminalInstances.set(session.id, on);
    if (useThere.getState().older) watchAgentScreen(session.id, on);
    on.attachCustomKeyEventHandler((event) => {
      if (event.type !== 'keydown') return true;
      const ctrl = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      if (ctrl && !event.altKey && key === 'f') { event.preventDefault(); event.stopPropagation(); setSearching(true); return false; }
      if (ctrl && !event.altKey && key === 'c' && on.hasSelection()) { event.preventDefault(); copy(); return false; }
      if (ctrl && !event.altKey && key === 'v') return false;
      if (event.shiftKey && event.key === 'Enter' && context) { event.preventDefault(); editStudioTerminalDraft(draft, '\n'); redraw(); return false; }
      return true;
    });
    const results = addon.onDidChangeResults((next) => setResults(next ?? NO_RESULTS));
    const stopLatest = on.element ? watchLatestOutput(on, on.element, setBehind) : undefined;
    return () => {
      results.dispose();
      stopLatest?.();
      unwatchAgentScreen(session.id, on);
      if (terminalInstances.get(session.id) === on) terminalInstances.delete(session.id);
      if (term.current === on) { term.current = null; search.current = null; }
    };
  }, [session.id, context?.agentId, draft, copy, redraw]);

  const closeSearch = useCallback(() => { setSearching(false); setQuery(''); setFound(null); search.current?.clearDecorations(); term.current?.focus(); }, []);
  useEffect(() => {
    if (!searching || !query) { search.current?.clearDecorations(); setFound(null); return; }
    setFound(search.current?.findNext(query, { ...terminalSearchOptions, incremental: true }) ?? false);
  }, [query, searching]);
  const jumps = behind && !chat && panelVisible;
  const saved = !live.isActive && session.archiveId && session.id.startsWith('swarm-archive:') ? session.archiveId : null;

  const items: ContextMenuItem[] = [
    { label: 'Copy', disabled: !term.current?.hasSelection(), onClick: () => { copy(); } },
    { label: 'Paste', onClick: () => { void paste(); } },
    { label: 'Select all', onClick: () => term.current?.selectAll() },
    { label: 'Find', onClick: () => setSearching(true) },
  ];

  return (
    <div className="terminal-panel terminal-panel--embedded" data-session={session.id} onContextMenu={chat ? undefined : (event) => { event.preventDefault(); setMenu({ x: event.clientX, y: event.clientY }); }}>
      {error && <p className="rst-error" role="alert">{error}</p>}
      <div className={`terminal-body${context ? ' has-swarm-operator' : ''}`} onClick={chat ? undefined : (event) => {
        if (!(event.target as HTMLElement).closest('input, button, textarea, [role="search"]')) term.current?.focus();
      }}>
        {searching && <TerminalSearchBar inputRef={searchInput} addon={search} query={query} onQuery={setQuery} found={found} onFound={setFound} results={results} onClose={closeSearch} />}
        <div className={`terminal-xterm-host${chat ? ' terminal-xterm-host--parked' : ''}`} aria-hidden={chat || undefined} {...(chat ? { inert: '' } as object : {})}>
          <LiveTerminal key={`${session.id}:${link}`} computer={host.name} sessionId={session.id} cliId={live.cliId ?? null} call={ask} focused={false} fast={panelVisible} seen={panelVisible && !chat}
            onError={onError} onLive={onLive} onTerm={onTerm} onInput={onInput} saved={saved ? savedOf(saved) : undefined} />
        </div>
        {chatMounted && <div className={`terminal-gui-layer${leaving ? ' is-leaving' : ''}`} hidden={!chatShown}>
          <React.Suspense fallback={null}>
            <TileChat key={session.id} session={live} visible={panelVisible && chatShown} asking={asking} onSend={sendChat} onInterrupt={interrupt} onShowTerminal={() => setChat(false)} />
          </React.Suspense>
        </div>}
        {panelVisible && <AgentViewSwitch chat={chat} onChange={setChat} floating />}
        <div className="terminal-jump-wrap">
          <button type="button" className="terminal-jump" data-visible={jumps || undefined} disabled={!jumps} tabIndex={jumps ? 0 : -1} aria-hidden={!jumps}
            title="Scroll to the newest output" onClick={() => { term.current?.scrollToBottom(); setBehind(false); term.current?.focus(); }}>
            <ArrowDown size={13} aria-hidden="true" /><span>Jump to latest</span>
          </button>
        </div>
        {context && <OperatorDraftLine draft={draft}>
          {reconnect && <SwarmConversationRecovery context={context} expectedArchiveId={reconnect} archiveCwd={session.cwd} onConnected={redraw} />}
        </OperatorDraftLine>}
      </div>
      {menu && <ContextMenu x={menu.x} y={menu.y} items={items} onClose={() => setMenu(null)} />}
    </div>
  );
};
