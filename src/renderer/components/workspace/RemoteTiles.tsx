import React, { useEffect, useRef, useState } from 'react';
import { Maximize2, Minimize2, X } from 'lucide-react';
import { Terminal } from '@xterm/xterm';
import { useSettingsStore } from '../../stores/settings-store';
import { useThemeStore } from '../../stores/theme-store';
import { gridShape } from '../../stores/dock-store';
import { terminalPresentation } from '../terminal/terminal-palette';
import { OpenMark, openMarkKind } from '../layout/open-marks';
import { PTY_HOST } from '../../lib/pty-host';
import { holdUnmeasuredScroll } from '../../lib/terminal-io';
import { attachTerminalWebgl, type TerminalWebgl } from '../../lib/terminal-webgl';
import './remote-studio.css';

export type Call = (method: string, params?: Record<string, unknown>) => Promise<any>;
export const reason = (failure: unknown) => String((failure as Error)?.message ?? failure).replace(/^Error:\s*/, '');

/** A terminal of another computer, as its SpaleStudio describes it. */
export interface ThereSession {
  id: string;
  name: string;
  cliId: string | null;
  state: string | null;
  cwd: string | null;
  workspaceId: string | null;
  /** What its agent is asking, while it waits. */
  question?: string | null;
}

export interface ScreenEvent { kind: 'terminal' | 'terminal-data'; sessionId: string; screen?: string; data?: string; cols?: number; rows?: number }
const screenListeners = new Map<string, (event: ScreenEvent) => void>();
export const showScreen = (computer: string, event: ScreenEvent): void => { screenListeners.get(`${computer}:${event.sessionId}`)?.(event); };

/** A browser gives a page only so many of the fast screens; with more terminals than this the plain one draws them. */
const FAST_SCREENS = 8;
/** Below this nobody can read it: the tile scrolls sideways instead. */
const SMALLEST_LETTERS = 7;
const LARGEST_LETTERS = 2;
const SCROLLBAR_PX = 15;
const ASK_SIZE_MS = 250;
const SIZE_ANSWER_MS = 1_500;

export const LiveTerminal: React.FC<{
  computer: string; sessionId: string; cliId: string | null; call: Call; focused: boolean; fast: boolean; seen?: boolean; onError: (text: string) => void; onLive: (live: boolean) => void;
  onTerm?: (term: Terminal) => () => void; onInput?: (data: string, term: Terminal) => boolean; saved?: () => Promise<{ screen: string; cols?: number; rows?: number }>;
}> = ({
  computer, sessionId, cliId, call, focused, fast, seen = true, onError, onLive, onTerm, onInput, saved,
}) => {
  const seenNow = useRef(seen);
  seenNow.current = seen;
  const measure = useRef<() => void>(() => undefined);
  const ports = useRef({ onTerm, onInput, saved });
  ports.current = { onTerm, onInput, saved };
  const box = useRef<HTMLDivElement>(null);
  const termRef = useRef<Terminal | null>(null);
  const theme = useThemeStore((state) => state.resolved);
  const look = useSettingsStore((state) => state.settings.terminal);
  const presentation = terminalPresentation(theme, look.terminalTheme, cliId ?? undefined);

  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const base = look.fontSize;
    const term = new Terminal({
      fontFamily: look.fontFamily, fontSize: base, lineHeight: look.lineHeight, customGlyphs: true,
      cursorStyle: look.cursorStyle, cursorBlink: false, scrollback: 5000, windowsPty: PTY_HOST,
      theme: presentation.palette, minimumContrastRatio: 4.5, allowProposedApi: true,
    });
    termRef.current = term;
    term.open(el);
    const releaseHold = holdUnmeasuredScroll(term, el);
    const releaseTerm = ports.current.onTerm?.(term);
    let webgl: TerminalWebgl | null = null;
    if (fast) { try { webgl = attachTerminalWebgl(term, () => { webgl = null; }); } catch { webgl = null; } }
    const quiet = () => true;
    const parser = [
      term.parser.registerCsiHandler({ final: 'n' }, quiet),
      term.parser.registerCsiHandler({ prefix: '?', final: 'n' }, quiet),
      term.parser.registerCsiHandler({ final: 'c' }, quiet),
      term.parser.registerCsiHandler({ prefix: '>', final: 'c' }, quiet),
      term.parser.registerCsiHandler({ prefix: '=', final: 'c' }, quiet),
      term.parser.registerCsiHandler({ prefix: '>', final: 'q' }, quiet),
      term.parser.registerCsiHandler({ final: 't' }, quiet),
      term.parser.registerCsiHandler({ intermediates: '$', final: 'p' }, quiet),
      term.parser.registerCsiHandler({ prefix: '?', intermediates: '$', final: 'p' }, quiet),
      term.parser.registerDcsHandler({ intermediates: '$', final: 'q' }, quiet),
      ...[4, 10, 11, 12, 104].map((code) => term.parser.registerOscHandler(code, (data) => data.includes('?'))),
    ];

    let gone = false;
    let cell: { width: number; height: number } | null = null;
    let wanted: { cols: number; rows: number } | null = null;
    let asked = '';
    let keepsItsSize = false;
    let askTimer: ReturnType<typeof setTimeout> | undefined;
    let answerTimer: ReturnType<typeof setTimeout> | undefined;
    const size = (): { cols: number; rows: number } | null => wanted;
    const asWanted = () => term.cols === size()?.cols && term.rows === size()?.rows;
    const watchIt = () => call('terminal.watch', { sessionId, ...(asked ? size() : {}) });
    const named = () => { const now = size(); return now ? `${now.cols}x${now.rows}` : ''; };
    const measureTile = () => {
      if (!cell || !seenNow.current || !el.offsetWidth || !el.offsetHeight) return;
      const cols = Math.floor((el.offsetWidth - SCROLLBAR_PX) / cell.width);
      const rows = Math.floor(el.offsetHeight / cell.height);
      if (cols >= 20 && rows >= 5) wanted = { cols: Math.min(400, cols), rows: Math.min(200, rows) };
    };
    const awaitSize = () => {
      clearTimeout(answerTimer);
      answerTimer = setTimeout(() => { keepsItsSize = !asWanted(); fit(); }, SIZE_ANSWER_MS);
    };
    const askSize = () => {
      if (ports.current.saved) return;
      measureTile();
      if (!named() || named() === asked) return;
      clearTimeout(askTimer);
      askTimer = setTimeout(() => { if (gone || named() === asked) return; asked = named(); void watchIt().catch(() => undefined); awaitSize(); }, ASK_SIZE_MS);
    };
    const fit = () => {
      const screen = el.querySelector<HTMLElement>('.xterm-screen');
      if (gone || !screen || !screen.offsetWidth || !screen.offsetHeight) return;
      const now = term.options.fontSize ?? base;
      if (now === base) cell = { width: screen.offsetWidth / term.cols, height: screen.offsetHeight / term.rows };
      askSize();
      if (!el.offsetWidth || !el.offsetHeight) return;
      const ratio = Math.min((el.offsetWidth - 4) / screen.offsetWidth, (el.offsetHeight - 4) / screen.offsetHeight);
      const largest = keepsItsSize && !asWanted() ? base * LARGEST_LETTERS : base;
      const next = asWanted() && `${term.cols}x${term.rows}` === asked ? base : Math.max(SMALLEST_LETTERS, Math.min(largest, Math.floor(now * ratio * 4) / 4));
      if (Math.abs(next - now) >= 0.25) term.options.fontSize = next;
    };
    measure.current = () => { requestAnimationFrame(fit); };
    const resize = (cols?: number, rows?: number) => {
      if (!cols || !rows || (cols === term.cols && rows === term.rows)) return;
      term.resize(cols, rows);
      if (asked) awaitSize();
      requestAnimationFrame(fit);
    };
    const observer = new ResizeObserver(() => requestAnimationFrame(fit));
    observer.observe(el);

    let started = false;
    const key = `${computer}:${sessionId}`;
    const show = (event: ScreenEvent) => {
      if (event.kind === 'terminal') {
        started = true;
        term.reset();
        resize(event.cols, event.rows);
        term.write(event.screen ?? '', () => term.scrollToBottom());
        onLive(true);
        requestAnimationFrame(fit);
      } else if (started) {
        resize(event.cols, event.rows);
        if (event.data) term.write(event.data);
      }
    };
    screenListeners.set(key, show);

    let pending = '';
    let sending = false;
    const flush = async () => {
      if (sending || !pending) return;
      sending = true;
      const data = pending.slice(0, 8000); pending = pending.slice(8000);
      try { await call('terminal.write', { sessionId, data }); onError(''); } catch (failure) { onError(reason(failure)); }
      finally { sending = false; if (pending) void flush(); }
    };
    const type = (data: string) => {
      if (data === '\u001b[I' || data === '\u001b[O') return;
      if (ports.current.onInput?.(data, term) || ports.current.saved) return;
      pending += data;
      void flush();
    };
    const input = [term.onData(type), term.onBinary(type)];

    let renew: ReturnType<typeof setInterval> | undefined;
    if (ports.current.saved) {
      void ports.current.saved().then((kept) => { if (!gone) show({ kind: 'terminal', sessionId, ...kept }); }, (failure) => { if (!gone) onError(reason(failure)); });
    } else {
      const first = el.querySelector<HTMLElement>('.xterm-screen');
      if (first?.offsetWidth && first.offsetHeight) cell = { width: first.offsetWidth / term.cols, height: first.offsetHeight / term.rows };
      measureTile();
      asked = named();
      if (asked) awaitSize();
      void watchIt().catch((failure) => onError(reason(failure)));
      renew = setInterval(() => { void watchIt().catch(() => undefined); }, 20_000);
    }
    return () => {
      gone = true;
      clearInterval(renew);
      clearTimeout(askTimer);
      clearTimeout(answerTimer);
      if (renew) void call('terminal.unwatch', { sessionId }).catch(() => undefined);
      if (screenListeners.get(key) === show) screenListeners.delete(key);
      releaseTerm?.();
      observer.disconnect();
      input.forEach((d) => d.dispose());
      parser.forEach((d) => d.dispose());
      webgl?.dispose();
      releaseHold();
      setTimeout(() => term.dispose());
      termRef.current = null;
    };
  }, [computer, sessionId, call]);

  useEffect(() => { if (seen) measure.current(); }, [seen]);
  useEffect(() => { if (focused) termRef.current?.focus(); }, [focused]);
  useEffect(() => { if (termRef.current) termRef.current.options.theme = presentation.palette; }, [presentation.palette]);

  return (
    <div className="rst-term" style={{ background: presentation.palette.background, filter: presentation.filter }}>
      <div ref={box} className="rst-term-box" />
    </div>
  );
};

const WORD: Record<string, string> = { asking: 'waiting for you', ended: 'ended' };
const leafOf = (path: string) => path.split(/[\\/]/).filter(Boolean).pop() ?? path;

const RemoteTile: React.FC<{
  computer: string; session: ThereSession; focused: boolean; grown: boolean; single: boolean; fast: boolean; call: Call;
  onFocus: () => void; onGrow: () => void; onClose: () => void;
}> = ({ computer, session, focused, grown, single, fast, call, onFocus, onGrow, onClose }) => {
  const [error, setError] = useState('');
  const [live, setLive] = useState(false);
  const state = session.state === 'working' || session.state === 'asking' || session.state === 'ended' ? session.state : null;
  const name = session.name || 'Terminal';
  return (
    <section className={`terminal-panel rst-tile${focused ? ' focused' : ''}`} data-session={session.id} aria-label={`${name} on ${computer}`} onMouseDownCapture={onFocus}>
      <div className="terminal-header" data-state={state ?? undefined} onDoubleClick={single ? undefined : onGrow}>
        <div className="terminal-header-info">
          <span className={`terminal-header-avatar${state ? ` is-${state}` : ''}`}><OpenMark kind={openMarkKind(session.cliId)} size={14} /></span>
          <span className="terminal-header-labels">
            <span className="terminal-session-name">{name}</span>
            {state && WORD[state] && <span className={`terminal-header-state terminal-header-state--${state}`} role="status">{WORD[state]}</span>}
            {!live && !error && <span className="terminal-header-state">connecting…</span>}
            {session.cwd && <span className="terminal-session-path" title={session.cwd}><span className="terminal-path-leaf">{leafOf(session.cwd)}</span></span>}
            {state === 'asking' && session.question && <span className="terminal-session-title" title={session.question}>{session.question}</span>}
          </span>
        </div>
        <div className="terminal-header-actions">
          {!single && (
            <button type="button" className="terminal-header-btn" onClick={onGrow} title={grown ? 'Show all terminals' : 'Show this one alone'} aria-label={grown ? 'Show all terminals' : `Show ${name} alone`}>
              {grown ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            </button>
          )}
          <button type="button" className="terminal-header-btn terminal-header-btn--close" onClick={onClose} title={`Close it on ${computer}`} aria-label={`Close ${name}`}><X size={14} /></button>
        </div>
      </div>
      {error && <p className="rst-error" role="alert">{error}</p>}
      <LiveTerminal computer={computer} sessionId={session.id} cliId={session.cliId} call={call} focused={focused} fast={fast} onError={setError} onLive={setLive} />
    </section>
  );
};

/** The terminals of a SpaleSpace on another computer, laid out as the ones here are. */
export const RemoteGrid: React.FC<{
  computer: string; sessions: readonly ThereSession[]; focusedId: string | null; call: Call; onFocus: (id: string) => void; onClose: (session: ThereSession) => void;
}> = ({ computer, sessions, focusedId, call, onFocus, onClose }) => {
  const [alone, setAlone] = useState<string | null>(null);
  const grown = sessions.some((one) => one.id === alone) ? alone : null;
  const { cols } = gridShape(sessions.length);
  const rows: ThereSession[][] = [];
  for (let at = 0; at < sessions.length; at += cols) rows.push(sessions.slice(at, at + cols) as ThereSession[]);
  return (
    <div className={`rst-grid${grown ? ' has-grown' : ''}`}>
      {rows.map((row) => (
        <div key={row[0].id} className={`rst-grid-row${grown && !row.some((one) => one.id === grown) ? ' is-away' : ''}`}>
          {row.map((session) => (
            <div key={session.id} className={`rst-grid-cell${grown && session.id !== grown ? ' is-away' : ''}`}>
              <RemoteTile computer={computer} session={session} focused={session.id === focusedId} grown={session.id === grown} single={sessions.length === 1}
                fast={sessions.length <= FAST_SCREENS} call={call} onFocus={() => onFocus(session.id)} onClose={() => onClose(session)}
                onGrow={() => { setAlone(session.id === grown ? null : session.id); onFocus(session.id); }} />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
};
