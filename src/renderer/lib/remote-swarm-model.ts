import type { AgentTurnState, TerminalSession } from '../../shared/types';
import type { SpaleNotification } from '../stores/notification-store';
import type { SubAgent } from '../stores/subagent-store';
import type { AgentScreen } from './agent-screen';
import type { PendingChoice } from './swarm/choice-requests';
import type { SwarmAgent, SwarmMessage, SwarmRecord } from './swarm/types';

export const SWARM_LIVE = 'swarm-live';
export const SWARM_LATER = '@later';
export const SWARM_EVENT = '@swarm';
export const SWARM_TOAST = '@toast';
export const SWARM_PART_BYTES = 2 << 20;

export const SWARM_OPS = ['attach', 'launchAgents', 'resumeWatchers', 'resumeMission', 'reengage', 'stopAll', 'stopAgent', 'rebrief', 'nudge', 'updateAgent', 'addAgent', 'removeAgent',
  'restartForPermissionMode', 'sendOperatorCommand', 'sendOperatorMessage', 'retractOperatorMessage', 'answerChoice', 'removeTask', 'mergeAgentBranch', 'takeOverMergedWork', 'undoMerge',
  'setOwnBranches', 'setCheckCommand', 'destroySwarm', 'reconnectTerminalHistory', 'tell', 'answerPrompt', 'setSwarmGoal', 'markMessagesRead', 'applyPlanEvents', 'createSwarm',
  'workflowCapabilities', 'listWorkflowRequests', 'approveWorkflowPlan', 'denyWorkflowRequest', 'applyAuthorizedWorkflowRequest', 'reconcileWorkflowRequest'] as const;
export type SwarmOp = typeof SWARM_OPS[number];

export const SWARM_CALLS = ['cliPreparationStatus', 'cliPrepareLaunch', 'cliResolve', 'cliUpdateNow', 'cliCapabilities', 'cliSlashCommands', 'cliDefaults', 'cliAccounts', 'usageLimits',
  'boardProjectsGet', 'boardTasksGet', 'boardTaskMove', 'boardProjectOpened', 'memoryChanges', 'memoryGlobalHubState', 'memoryHubsGet', 'memoryNoteGet', 'memoryNotesGet', 'memorySummary',
  'resourceSnapshot', 'swarmPermissionsGet', 'swarmPermissionsDecide', 'terminalContinuation', 'terminalArchiveRead', 'terminalArchiveRestore', 'terminalArchiveFlush', 'getPlatform', 'getHomePath',
  'gitIsRepo', 'gitDiscoverRepository', 'gitDiscoverRepositories', 'gitGetStatus', 'gitGetBranches', 'gitGetLog', 'gitGetRecentLog', 'gitGetHistoryComparison', 'gitGetCommitDiff', 'gitCommit',
  'gitInit', 'gitGetDiff', 'gitGetDiffText', 'gitReviewDiffs', 'gitAdd', 'gitUnstage', 'swarmBranchStatus', 'swarmBranchList', 'swarmBranchChanges', 'agentUsageBatch', 'fsSearch', 'fsWatchTree',
  'fsWatchTreeDirs', 'fsWatchTreeFiles', 'fsUnwatchTree', 'fsStat', 'fsReadFile', 'fsReadDirectory', 'fsListNames', 'swarmListDir', 'swarmReadFiles', 'fsWriteFileBase64', 'swarmWriteFile', 'swarmMkdirAll',
  'agentSessionHistory', 'terminalHistoryClaim', 'swarmHistory', 'providerHistoryList', 'providerHistoryRead'] as const;
export type SwarmCall = typeof SWARM_CALLS[number];
export const RECONNECT = '@reconnect';

type Row = { id: string };
export interface ListChange { all?: Row[]; drop?: number; put?: Row[]; order?: string[] }
const LISTS = ['agents', 'messages', 'goals', 'tasks', 'merges'] as const;
type ListName = typeof LISTS[number];
const isList = (key: string): key is ListName => (LISTS as readonly string[]).includes(key);

export interface SwarmChange { id: string; whole?: SwarmRecord; set?: Record<string, unknown>; unset?: string[]; lists?: Partial<Record<ListName, ListChange>> }
export interface SwarmRuntime { watchOnly: boolean; attached: boolean; watchers: boolean; resumable: string[] }
export interface SwarmTurn { sessionId: string; archive: string; cli: string; conversation: string | null; state: AgentTurnState | null }

export interface SwarmLive {
  kind: typeof SWARM_LIVE;
  n: number;
  full?: true;
  ready?: boolean;
  swarms?: SwarmChange[];
  gone?: string[];
  runtime?: Record<string, SwarmRuntime>;
  sessions?: TerminalSession[];
  choices?: PendingChoice[];
  asks?: SpaleNotification[];
  subs?: Record<string, SubAgent[]>;
  turns?: SwarmTurn[];
  launches?: Record<string, unknown>;
  screens?: Record<string, AgentScreen>;
  now?: number;
  events?: Array<[name: string, args: unknown[]]>;
}

const slimAgents = new WeakMap<SwarmAgent, SwarmAgent>();
const slimMessages = new WeakMap<SwarmMessage, SwarmMessage>();
const NOTHING: never[] = [];

function remember<T extends object>(kept: WeakMap<T, T>, one: T, make: (one: T) => T): T {
  const known = kept.get(one);
  if (known) return known;
  const made = make(one);
  kept.set(one, made);
  return made;
}

const slimAgent = (agent: SwarmAgent): SwarmAgent => remember(slimAgents, agent, ({ resourceNonce: _nonce, ...rest }) => rest);
const slimMessage = (message: SwarmMessage): SwarmMessage => remember(slimMessages, message, ({ sig: _sig, ...rest }) => rest);

export function slimSwarm(record: SwarmRecord): SwarmRecord {
  const { mailSecret: _secret, ...rest } = record;
  return { ...rest, agents: record.agents.map(slimAgent), messages: record.messages.map(slimMessage), planEventIds: NOTHING };
}

export const slimChoice = (choice: PendingChoice): PendingChoice => ({ ...choice, sig: '', nonce: '', body: '' });

export function listChange(before: readonly Row[], after: readonly Row[]): ListChange | null {
  if (before === after) return null;
  if (new Set(after.map((row) => row.id)).size !== after.length) return { all: [...after] };
  const known = new Map(before.map((row) => [row.id, row]));
  const put = after.filter((row) => known.get(row.id) !== row);
  let drop = 0;
  while (drop < before.length && before[drop].id !== after[0]?.id) drop += 1;
  const kept = before.length - drop;
  let follows = kept <= after.length;
  for (let at = 0; follows && at < kept; at += 1) follows = before[drop + at].id === after[at].id;
  if (!follows) return { order: after.map((row) => row.id), put };
  if (!drop && !put.length) return null;
  return { ...(drop ? { drop } : {}), put };
}

export function applyList(before: readonly Row[], change: ListChange): Row[] {
  if (change.all) return change.all;
  const put = new Map((change.put ?? []).map((row) => [row.id, row]));
  const kept = (change.drop ? before.slice(change.drop) : before).map((row) => put.get(row.id) ?? row);
  const known = new Set(kept.map((row) => row.id));
  const all = [...kept, ...(change.put ?? []).filter((row) => !known.has(row.id))];
  if (!change.order) return all;
  const byId = new Map(all.map((row) => [row.id, row]));
  return change.order.flatMap((id) => byId.get(id) ?? []);
}

export function swarmChange(before: SwarmRecord | undefined, after: SwarmRecord): SwarmChange | null {
  const id = after.workspaceId;
  if (!before || !!before.historyCold !== !!after.historyCold) return { id, whole: after };
  const [was, now] = [before as unknown as Record<string, unknown>, after as unknown as Record<string, unknown>];
  const set: Record<string, unknown> = {};
  const unset: string[] = [];
  const lists: SwarmChange['lists'] = {};
  for (const key of new Set([...Object.keys(was), ...Object.keys(now)])) {
    if (was[key] === now[key]) continue;
    if (now[key] === undefined) unset.push(key);
    else if (isList(key) && Array.isArray(was[key]) && Array.isArray(now[key])) {
      const change = listChange(was[key] as Row[], now[key] as Row[]);
      if (change) lists[key] = change;
    } else set[key] = now[key];
  }
  const some = { ...(Object.keys(set).length ? { set } : {}), ...(unset.length ? { unset } : {}), ...(Object.keys(lists).length ? { lists } : {}) };
  return Object.keys(some).length ? { id, ...some } : null;
}

export function applySwarm(before: SwarmRecord | undefined, change: SwarmChange): SwarmRecord | null {
  if (change.whole) return change.whole;
  if (!before) return null;
  const next = { ...before, ...change.set } as unknown as Record<string, unknown>;
  for (const key of change.unset ?? []) delete next[key];
  for (const [key, list] of Object.entries(change.lists ?? {})) next[key] = applyList((next[key] as Row[] | undefined) ?? [], list as ListChange);
  return next as unknown as SwarmRecord;
}

const TEXT_MOST = 2_000;
const DEEP_MOST = 6;
export function shortEvent(value: unknown, depth = 0): unknown {
  if (typeof value === 'string') return value.length > TEXT_MOST ? value.slice(0, TEXT_MOST) : value;
  if (!value || typeof value !== 'object') return value;
  if (depth >= DEEP_MOST) return null;
  if (Array.isArray(value)) return value.slice(0, 50).map((one) => shortEvent(one, depth + 1));
  return Object.fromEntries(Object.entries(value).map(([key, one]) => [key, shortEvent(one, depth + 1)]));
}

const SESSION_KEYS = ['id', 'type', 'name', 'cwd', 'shell', 'pid', 'createdAt', 'isActive', 'cliId', 'resourceProvider', 'resumeCliId', 'archiveId', 'historyKey',
  'historyArchiveIds', 'historyBindingValid', 'workspaceId', 'guiMode', 'launchState', 'runtimeState', 'runtimeProcessId', 'runtimeNamedProcessId', 'restoringConversation',
  'autoAccept', 'permission', 'modeRead', 'background', 'workspaceParked'] as const satisfies readonly (keyof TerminalSession)[];
export function slimSession(session: TerminalSession): TerminalSession {
  return Object.fromEntries(SESSION_KEYS.flatMap((key) => (session[key] === undefined ? [] : [[key, session[key]]]))) as unknown as TerminalSession;
}

export interface OlderSwarm {
  workspaceId: string; name: string; goal?: string; rootPath?: string; status?: string; createdAt?: number;
  agents: Array<Partial<SwarmAgent> & { id: string; label: string }>;
  goals?: SwarmRecord['goals']; tasks?: SwarmRecord['tasks'];
  messages?: Array<Partial<SwarmMessage> & { id: string; content: string }>;
}

export function olderRecord(swarm: OlderSwarm, now = Date.now()): SwarmRecord {
  const label = (id: string | null | undefined) => swarm.agents.find((agent) => agent.id === id)?.label;
  const createdAt = swarm.createdAt ?? now;
  return {
    workspaceId: swarm.workspaceId, name: swarm.name || 'SpaleSwarm', rootPath: swarm.rootPath ?? '', goal: swarm.goal ?? '', projectId: null,
    supportingKnowledge: [], selectedSkills: [], status: (swarm.status ?? 'idle') as SwarmRecord['status'], createdAt,
    agents: swarm.agents.map((agent) => ({
      workspaceId: swarm.workspaceId, role: 'builder', agentType: 'claude', autoApprove: false, launchMode: 'normal', status: 'idle', paneId: agent.id, createdAt, lastActivityAt: createdAt,
      ...agent, ...(agent.sessionId ? {} : { sessionId: undefined }),
    } as SwarmAgent)),
    messages: (swarm.messages ?? []).map((message) => ({
      workspaceId: swarm.workspaceId, type: 'message', read: true, timestamp: createdAt,
      fromAgentId: message.fromAgentId ?? '', fromAgentLabel: message.fromAgentLabel ?? label(message.fromAgentId) ?? message.fromAgentId ?? '',
      toAgentLabel: message.toAgentLabel ?? label(message.toAgentId) ?? message.toAgentId ?? null, ...message,
    } as SwarmMessage)),
    goals: swarm.goals ?? [], tasks: swarm.tasks ?? [], planEventIds: [], removedTaskIds: [],
  };
}
