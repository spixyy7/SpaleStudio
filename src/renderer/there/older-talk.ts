import type { AgentTurnState, IpcApi } from '../../shared/types';
import { chatItemsOf, mergeTranscript, promptKey, promptOf, TRANSCRIPT_PAGE, type Transcript } from '../../web/model';
import type { HistoryMessage } from '../components/terminal/tile-chat-items';
import type { RemoteItem, RemoteSessionState, RemoteTranscriptPage } from '../lib/remote-sessions-model';
import { followTileConversation, observeTileTurnState, tileTurnRunning } from '../lib/tile-conversation';
import { useNotificationStore, type SpaleNotification } from '../stores/notification-store';
import { ask } from './link';

export interface OlderSession {
  id: string; name: string; cliId: string | null; state: RemoteSessionState | null; cwd: string | null; workspaceId: string | null;
  question?: string | null; questionDetail?: string | null; choices?: string[]; choiceNotes?: Array<string | null>;
}

type Page = Awaited<ReturnType<IpcApi['providerHistoryRead']>>;
interface Talk { sessionId: string; archive: string; cli: string; start: number; kept?: Transcript; told: Map<string, string>; rows: HistoryMessage[]; reading: Promise<void> | null }

const MOST_PAGES = 8;
const TURN: Partial<Record<RemoteSessionState, AgentTurnState>> = { working: 'working', asking: 'waiting' };
const talks = new Map<string, Talk>();

const talkId = (talk: Pick<Talk, 'sessionId' | 'start'>): string => `${talk.sessionId.replace(/[^A-Za-z0-9._-]/g, '-').slice(0, 100)}.${talk.start}`;

function begin(sessionId: string, archive: string, cli: string, start: number): Talk {
  const talk: Talk = { sessionId, archive, cli, start, told: new Map(), rows: [], reading: null };
  talks.set(sessionId, talk);
  followTileConversation(sessionId, archive, cli, talkId(talk));
  return talk;
}

function tell(talk: Talk, items: readonly RemoteItem[]): void {
  for (const row of chatItemsOf(items)) {
    const { seq: _seq, ...said } = row;
    const now = JSON.stringify(said);
    if (talk.told.get(row.id) === now) continue;
    talk.told.set(row.id, now);
    talk.rows.push({ id: `${row.id}@${talk.rows.length}`, role: row.kind === 'user' || row.kind === 'assistant' ? row.kind : 'system', text: '', row });
  }
}

async function readOn(talk: Talk): Promise<void> {
  for (let page = 0; page < MOST_PAGES; page++) {
    const after = talk.kept?.cursor;
    const read = await ask<RemoteTranscriptPage>('session.transcript', { sessionId: talk.sessionId, limit: TRANSCRIPT_PAGE, ...(after ? { after } : {}) });
    const next = mergeTranscript(talk.kept, read, after);
    if ((read.reset || !next) && talk.rows.length) { begin(talk.sessionId, talk.archive, talk.cli, talk.start + 1); return; }
    if (!next) { talk.kept = undefined; continue; }
    talk.kept = next;
    tell(talk, read.items);
    if (!read.more) return;
  }
}

export async function readTalk(id: string, cursor?: string): Promise<Page | null> {
  const talk = [...talks.values()].find((one) => talkId(one) === id);
  if (!talk) return null;
  talk.reading ??= readOn(talk).finally(() => { talk.reading = null; });
  await talk.reading;
  return { messages: talk.rows.slice(Number(cursor) || 0), nextCursor: String(talk.rows.length), more: false } as unknown as Page;
}

export function followTalk(session: OlderSession, archive: string, cli: string, now = Date.now()): void {
  const talk = talks.get(session.id);
  if (!talk || talk.archive !== archive || talk.cli !== cli) begin(session.id, archive, cli, (talk?.start ?? -1) + 1);
  const turn = session.state ? TURN[session.state] : undefined;
  if (turn || tileTurnRunning(session.id, archive, cli)) observeTileTurnState(session.id, archive, cli, turn ?? 'idle', now, now);
}

function noticeOf(session: OlderSession): SpaleNotification | null {
  if (session.state !== 'asking') return null;
  const asked = { id: session.id, question: session.question ?? null, questionDetail: session.questionDetail ?? null, choices: session.choices ?? [], ...(session.choiceNotes ? { choiceNotes: session.choiceNotes } : {}) };
  const prompt = promptOf(asked as Parameters<typeof promptOf>[0]);
  if (!prompt) return null;
  const promptId = promptKey(asked);
  return { id: `older:${session.id}`, title: '', type: 'permission-request', sessionId: session.id, timestamp: Date.now(), prompt, promptId, silent: true, read: true };
}

export function showAsked(sessions: readonly OlderSession[]): void {
  const now = sessions.flatMap((session) => noticeOf(session) ?? []);
  const was = useNotificationStore.getState().history;
  if (JSON.stringify(now.map((one) => one.promptId)) === JSON.stringify(was.map((one) => one.promptId))) return;
  useNotificationStore.setState({ history: now });
}

export async function answerAsked(noticeId: string, promptId: string, index: number): Promise<'sent' | 'stale'> {
  const notice = useNotificationStore.getState().history.find((one) => one.id === noticeId && one.promptId === promptId);
  const answer = notice?.prompt?.options[index]?.label;
  if (!notice?.sessionId || !answer) return 'stale';
  await ask('session.answer', { sessionId: notice.sessionId, answer });
  return 'sent';
}
