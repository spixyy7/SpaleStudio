import { terminalInstances } from '../stores/terminal-store';
import { offscreenTerminal } from './offscreen-screens';
import { resizePty } from './pty-resize';

export interface TerminalSize { cols: number; rows: number }
interface Lent extends TerminalSize { by: string; was: TerminalSize }

const FEWEST = { cols: 20, rows: 5 };
const MOST = { cols: 400, rows: 200 };
const lent = new Map<string, Lent>();
const listeners = new Set<(sessionId: string) => void>();

const termOf = (sessionId: string) => terminalInstances.get(sessionId) ?? offscreenTerminal(sessionId);

export function askedSize(cols: unknown, rows: unknown): TerminalSize | null {
  const whole = (value: unknown, least: number, most: number) => (typeof value === 'number' && Number.isInteger(value) && value >= least && value <= most ? value : null);
  const size = { cols: whole(cols, FEWEST.cols, MOST.cols), rows: whole(rows, FEWEST.rows, MOST.rows) };
  return size.cols && size.rows ? { cols: size.cols, rows: size.rows } : null;
}

export const lentSize = (sessionId: string): TerminalSize | undefined => lent.get(sessionId);
export const lentTo = (sessionId: string): string | undefined => lent.get(sessionId)?.by;

export function onLentSize(listen: (sessionId: string) => void): () => void {
  listeners.add(listen);
  return () => { listeners.delete(listen); };
}

function setSize(sessionId: string, { cols, rows }: TerminalSize): void {
  const term = termOf(sessionId);
  if (term && (term.cols !== cols || term.rows !== rows)) {
    term.resize(cols, rows);
    resizePty(sessionId, cols, rows);
  }
  for (const listen of [...listeners]) listen(sessionId);
}

export function lendSize(sessionId: string, by: string, { cols, rows }: TerminalSize): boolean {
  const term = termOf(sessionId);
  if (!term) return false;
  const now = lent.get(sessionId);
  if (now?.by === by && now.cols === cols && now.rows === rows) return true;
  lent.set(sessionId, { cols, rows, by, was: now?.was ?? { cols: term.cols, rows: term.rows } });
  setSize(sessionId, { cols, rows });
  return true;
}

export function takeSizeBack(sessionId: string, by?: string): void {
  const now = lent.get(sessionId);
  if (!now || (by !== undefined && now.by !== by)) return;
  lent.delete(sessionId);
  setSize(sessionId, now.was);
}
