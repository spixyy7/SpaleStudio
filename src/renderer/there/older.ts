import type { TerminalSession } from '../../shared/types';
import { olderRecord, type OlderSwarm } from '../lib/remote-swarm-model';
import type { SwarmRecord } from '../lib/swarm/types';
import { ask } from './link';
import { showSessions, showSwarms } from './live';
import { followTalk, showAsked, type OlderSession } from './older-talk';

let opened: string | null = null;
let reading: Promise<void> | null = null;
let again = false;

function sessionOf(session: OlderSession, workspaceId: string, cli: string): TerminalSession {
  return {
    id: session.id, type: 'agent', name: session.name, cwd: session.cwd ?? '', shell: '', createdAt: 0, isActive: session.state !== 'ended', workspaceId, cliId: session.cliId ?? cli, resourceProvider: cli,
    archiveId: session.id,
  } as TerminalSession;
}

async function read(): Promise<void> {
  const { swarms = [] } = await ask<{ swarms?: OlderSwarm[] }>('overview');
  const rows: Record<string, SwarmRecord> = Object.fromEntries(swarms.map((swarm) => [swarm.workspaceId, { ...olderRecord(swarm), historyCold: true }]));
  if (opened && rows[opened]) {
    const [swarm, listed] = await Promise.all([ask<OlderSwarm>('swarm.read', { id: opened }), ask<{ sessions: OlderSession[] }>('sessions.list')]);
    const known = new Map(listed.sessions.map((session) => [session.id, session]));
    const record = olderRecord(swarm);
    record.agents = record.agents.map((agent) => (agent.sessionId ? { ...agent, archiveId: agent.sessionId, historyKey: undefined } : agent));
    rows[opened] = record;
    const own = record.agents.flatMap((agent) => { const session = agent.sessionId ? known.get(agent.sessionId) : undefined; return session ? [{ session, cli: agent.agentType }] : []; });
    showSessions(own.map(({ session, cli }) => sessionOf(session, record.workspaceId, cli)));
    for (const { session, cli } of own) followTalk(session, session.id, session.cliId ?? cli);
    showAsked(own.map(({ session }) => session));
  }
  showSwarms(rows);
}

export function readOlder(): Promise<void> {
  if (reading) { again = true; return reading; }
  reading = read().finally(() => { reading = null; if (again) { again = false; void readOlder().catch(() => undefined); } });
  return reading;
}

export async function openOlder(id: string | null): Promise<void> {
  opened = id;
  if (reading) await reading.catch(() => undefined);
  await readOlder();
}
