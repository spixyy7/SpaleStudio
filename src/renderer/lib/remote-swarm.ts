import type { TerminalSession } from '../../shared/types';
import { useAgentLaunchStore } from './agent-launch';
import { followAgentScreen, useAgentScreenStore, type AgentScreen } from './agent-screen';
import { useCliAccountsStore, type AccountCli } from '../stores/cli-accounts-store';
import { useNotificationStore } from '../stores/notification-store';
import { useOpenWorkspacesStore } from '../stores/open-workspaces-store';
import { useSubagentStore, type SubAgent } from '../stores/subagent-store';
import { useSwarmStore } from '../stores/swarm-store';
import { useTerminalStore } from '../stores/terminal-store';
import { useToastStore } from '../stores/toast-store';
import { answerCurrentPrompt } from './permission-consent';
import { permissionScreen } from './permission-context';
import { absoluteFolder, joinPath, projectFolder, projectPath, reals, relativePath, within, type Place } from './remote-files';
import { agentSessions } from './remote-sessions';
import {
  RECONNECT, SWARM_EVENT, SWARM_LATER, SWARM_LIVE, SWARM_PART_BYTES, SWARM_TOAST, shortEvent, slimChoice, slimSession, slimSwarm, swarmChange,
  type SwarmCall, type SwarmChange, type SwarmLive, type SwarmOp, type SwarmRuntime, type SwarmTurn,
} from './remote-swarm-model';
import { modelKeysAt } from './setting-keys';
import { coldSwarm } from './swarm/history';
import { swarmController, type StopOptions } from './swarm/controller';
import {
  applyAuthorizedWorkflowRequest, approveWorkflowPlan, denyWorkflowRequest, listWorkflowRequests, workflowCapabilities,
} from './swarm/role-requests';
import { onSwarmEvent } from './swarm/swarm-events';
import { swarmTerminalOperatorOwner, type SwarmTerminalOperatorContext } from './swarm/terminal-operator';
import type { SwarmAgent, SwarmAgentConfig, SwarmCreateRequest, SwarmKnowledgeFile, SwarmPlanEvent, SwarmRecord } from './swarm/types';
import { acquireWorkflowRuntime, reconcileWorkflowRequest } from './swarm/workflow-runtime';
import { recentOutput, terminalArchiveId } from './terminal-io';
import { tileConversation, tileTurnRunning, tileTurnWaiting, watchTileConversations } from './tile-conversation';

type Params = Record<string, unknown>;
type Method = (p: Params, conn: number) => Promise<unknown> | unknown;
type Args = unknown[];

export interface RemoteSwarmHelpers {
  push: (conn: number, event: Record<string, unknown>) => void;
  settled: (conn: number) => Promise<unknown>;
  roots: () => Promise<string[]>;
}

const FLUSH_MS = 80;
const QUIET_MS = 1_000;
const GONE_MS = 45_000;
const SOON_MS = 15_000;
const PUT_MOST = 80 << 20;
const PUT_STALE_MS = 120_000;
const ROOTS_FRESH_MS = 4_000;
const EVENTS_MOST = 400;
const FILES_MOST = 40;
const FOLLOW_MOST = 40;

const str = (value: unknown, most = 20_000): string => (typeof value === 'string' ? value.slice(0, most) : '');
const said = (failure: unknown): string => String((failure as Error)?.message ?? failure).replace(/^Error:\s*/, '');
const sleep = (ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms); });
const native = (name: string, ...args: Args): Promise<any> => {
  const call = (window.spalestudio as unknown as Record<string, ((...a: Args) => Promise<unknown>) | undefined>)[name];
  return call ? call(...args) : Promise.reject(new Error('This SpaleStudio does not do that.'));
};

function swarmOf(id: unknown): SwarmRecord {
  const swarm = typeof id === 'string' && Object.prototype.hasOwnProperty.call(useSwarmStore.getState().swarms, id) ? useSwarmStore.getState().swarms[id] : undefined;
  if (!swarm) throw new Error('That Swarm is not here any more.');
  return swarm;
}

interface Watch {
  conn: number;
  id: string | null;
  loading: boolean;
  renewed: number;
  n: number;
  dirty: boolean;
  full: boolean;
  sent: Map<string, SwarmRecord>;
  parts: Map<string, string>;
  events: Array<[string, unknown[]]>;
  follows: Map<string, () => void>;
  quiet: number;
  end: () => void;
}
const watches = new Map<number, Watch>();
const trees = new Map<number, Set<string>>();
const chosen = new Map<number, string>();
let push: RemoteSwarmHelpers['push'] = () => undefined;

const coldOnes = new WeakMap<SwarmRecord, SwarmRecord>();
function shownRecord(record: SwarmRecord, watched: boolean): SwarmRecord {
  if (watched && !record.historyCold) return slimSwarm(record);
  let cold = coldOnes.get(record);
  if (!cold) { cold = slimSwarm(coldSwarm(record)); coldOnes.set(record, cold); }
  return cold;
}

function sessionsOf(record: SwarmRecord | undefined): TerminalSession[] {
  const ids = new Set(record?.agents.flatMap((agent) => (agent.sessionId ? [agent.sessionId] : [])) ?? []);
  return ids.size ? useTerminalStore.getState().sessions.filter((session) => ids.has(session.id)) : [];
}

function runtimeOf(record: SwarmRecord): SwarmRuntime {
  const ws = record.workspaceId;
  return {
    watchOnly: swarmController.isWatchOnly(ws), attached: swarmController.isAttached(ws), watchers: swarmController.hasWatchers(ws),
    resumable: record.agents.flatMap((agent) => (swarmController.resumableCount(ws, [agent.id]) ? [agent.id] : [])),
  };
}

function turnOf(session: TerminalSession): SwarmTurn | null {
  const cli = session.cliId ?? session.resourceProvider;
  const archive = terminalArchiveId(session.id) ?? session.archiveId;
  if (!cli || !archive) return null;
  const state = tileTurnWaiting(session.id, archive, cli) ? 'waiting' : tileTurnRunning(session.id, archive, cli) ? 'working' : null;
  return { sessionId: session.id, archive, cli, conversation: tileConversation(session.id, archive, cli), state };
}

function screensOf(sessions: TerminalSession[]): Record<string, AgentScreen> {
  const { byId } = useAgentScreenStore.getState();
  return Object.fromEntries(sessions.flatMap(({ id }) => {
    const screen = byId[id];
    if (!screen) return [];
    const { model: _model, modelAt, ...rest } = screen;
    return [[id, screen.cli === 'claude' && modelKeysAt(id) > (modelAt ?? screen.at) ? rest : screen]];
  }));
}

function follow(watch: Watch, wanted: readonly string[]): void {
  const mine = new Set(sessionsOf(watch.id ? useSwarmStore.getState().swarms[watch.id] : undefined).map((session) => session.id));
  const next = new Set(wanted.filter((id) => mine.has(id)));
  for (const [id, stop] of [...watch.follows]) if (!next.has(id)) { watch.follows.delete(id); stop(); }
  for (const id of next) if (!watch.follows.has(id)) watch.follows.set(id, followAgentScreen(id));
}

function flush(watch: Watch): void {
  if (watch.loading) return;
  const out: SwarmLive = { kind: SWARM_LIVE, n: watch.n + 1 };
  let any = false;
  if (watch.full) { watch.sent.clear(); watch.parts.clear(); out.full = true; any = true; }
  const { swarms, hydrated, choices } = useSwarmStore.getState();
  const quiet = watch.full || Date.now() - watch.quiet > QUIET_MS;
  const changes: SwarmChange[] = [];
  for (const record of Object.values(swarms)) {
    const id = record.workspaceId;
    const watched = id === watch.id;
    if (!watched && !quiet) continue;
    const now = shownRecord(record, watched);
    const before = watch.sent.get(id);
    if (now === before || (!watched && before && JSON.stringify(before) === JSON.stringify(now))) continue;
    const change = swarmChange(before, now);
    watch.sent.set(id, now);
    if (change) changes.push(change);
  }
  const gone = [...watch.sent.keys()].filter((id) => !swarms[id]);
  for (const id of gone) watch.sent.delete(id);
  if (changes.length) { out.swarms = changes; any = true; }
  if (gone.length) { out.gone = gone; any = true; }
  const watched = watch.id ? swarms[watch.id] : undefined;
  const sessions = sessionsOf(watched);
  const mine = new Set(sessions.map((session) => session.id));
  const agents = new Set(watched?.agents.map((agent) => agent.id) ?? []);
  const part = <K extends 'ready' | 'runtime' | 'sessions' | 'choices' | 'asks' | 'subs' | 'turns' | 'screens' | 'launches'>(key: K, value: SwarmLive[K]) => {
    const text = JSON.stringify(value ?? null);
    if (watch.parts.get(key) === text) return;
    watch.parts.set(key, text);
    out[key] = value;
    any = true;
  };
  part('ready', hydrated);
  if (quiet) part('runtime', Object.fromEntries(Object.values(swarms).map((record) => [record.workspaceId, runtimeOf(record)])));
  part('sessions', sessions.map((session) => slimSession({ ...session, archiveId: terminalArchiveId(session.id) ?? session.archiveId })));
  part('choices', choices.filter((choice) => choice.workspaceId === watch.id).map(slimChoice));
  part('asks', useNotificationStore.getState().history.filter((notice) => notice.prompt && notice.sessionId && mine.has(notice.sessionId)));
  part('subs', Object.fromEntries(Object.entries(useSubagentStore.getState().byParent).filter(([parent]) => agents.has(parent))) as Record<string, SubAgent[]>);
  part('turns', sessions.flatMap((session) => turnOf(session) ?? []));
  part('screens', screensOf(sessions));
  if (out.screens) out.now = Date.now();
  part('launches', Object.fromEntries(Object.entries(useAgentLaunchStore.getState().here).filter(([id]) => mine.has(id))));
  if (watch.events.length) { out.events = watch.events; watch.events = []; any = true; }
  if (quiet) watch.quiet = Date.now();
  watch.dirty = false;
  watch.full = false;
  if (!any) return;
  watch.n += 1;
  push(watch.conn, out as unknown as Record<string, unknown>);
}

function startWatch(conn: number): Watch {
  const watch: Watch = {
    conn, id: null, loading: false, renewed: Date.now(), n: 0, dirty: true, full: true, sent: new Map(), parts: new Map(), events: [], follows: new Map(), quiet: 0, end: () => undefined,
  };
  watchTileConversations();
  const changed = () => { watch.dirty = true; };
  const tell = (name: string, args: unknown[]) => {
    watch.dirty = true;
    watch.events.push([name, args]);
    if (watch.events.length > EVENTS_MOST) watch.events.splice(0, watch.events.length - EVENTS_MOST);
  };
  const app = window.spalestudio;
  const isMine = (sessionId: string) => !!watch.id && !!useSwarmStore.getState().swarms[watch.id]?.agents.some((agent) => agent.sessionId === sessionId || agent.lastSessionId === sessionId);
  const heard = <A extends unknown[]>(name: string, listen: ((cb: (...args: A) => void) => () => void) | undefined, takes: (...args: A) => boolean = () => true) =>
    listen?.((...args: A) => { if (takes(...args)) tell(name, args.map((one) => shortEvent(one))); });
  const off: Array<(() => void) | undefined> = [
    useSwarmStore.subscribe((state, before) => { if (state.swarms !== before.swarms || state.choices !== before.choices || state.hydrated !== before.hydrated) changed(); }),
    useTerminalStore.subscribe((state, before) => { if (state.sessions !== before.sessions) changed(); }),
    useNotificationStore.subscribe((state, before) => { if (state.history !== before.history) changed(); }),
    useSubagentStore.subscribe(changed),
    useAgentScreenStore.subscribe(changed),
    useAgentLaunchStore.subscribe(changed),
    onSwarmEvent((event) => { if (event.workspaceId === watch.id) tell(SWARM_EVENT, [event]); }),
    heard('onClaudeHookEvent', app.onClaudeHookEvent, ({ agentId }) => isMine(String(agentId ?? '').split('.')[0])),
    heard('onTerminalExit', app.onTerminalExit, (id) => isMine(id)),
    heard('onMemoryChanged', app.onMemoryChanged),
    heard('onSwarmWorkflowChanged', app.onSwarmWorkflowChanged),
    heard('onSwarmPermissionsChanged', (app as unknown as { onSwarmPermissionsChanged?: (cb: (value: unknown) => void) => () => void }).onSwarmPermissionsChanged),
    heard('onCliCapabilities', app.onCliCapabilities),
    heard('onCliSlashCommands', app.onCliSlashCommands),
    heard('onFsTreeChange', app.onFsTreeChange, ({ watchId }) => !!trees.get(conn)?.has(watchId)),
    heard('onFsTreeFile', (app as unknown as { onFsTreeFile?: (cb: (change: { watchId: string }) => void) => () => void }).onFsTreeFile, ({ watchId }) => !!trees.get(conn)?.has(watchId)),
    acquireWorkflowRuntime(),
  ];
  const timer = setInterval(() => {
    if (Date.now() - watch.renewed > GONE_MS) { stopWatch(conn); return; }
    if (watch.dirty || Date.now() - watch.quiet > QUIET_MS) flush(watch);
  }, FLUSH_MS);
  watch.end = () => { clearInterval(timer); off.forEach((stop) => stop?.()); };
  watches.set(conn, watch);
  return watch;
}

function look(watch: Watch, id: string | null): void {
  if (watch.id === id) return;
  const before = watch.id;
  follow(watch, []);
  watch.id = id;
  watch.dirty = true;
  if (before && ![...watches.values()].some((one) => one.id === before)) swarmController.setViewedAway(before, false);
  if (id) swarmController.setViewedAway(id, true);
}

function stopWatch(conn: number): void {
  const watch = watches.get(conn);
  if (!watch) return;
  look(watch, null);
  watch.end();
  watches.delete(conn);
  for (const watchId of trees.get(conn) ?? []) void native('fsUnwatchTree', watchId).catch(() => undefined);
  trees.delete(conn);
  chosen.delete(conn);
  for (const key of [...puts.keys()]) if (key.startsWith(`${conn}:`)) puts.delete(key);
}

const puts = new Map<string, { text: string; at: number }>();
function takeArgs(p: Params, conn: number): Args {
  let args: unknown = p.args;
  if (typeof p.put === 'string') {
    const key = `${conn}:${p.put}`;
    const kept = puts.get(key);
    puts.delete(key);
    if (!kept) throw new Error('What was sent did not arrive whole. Send it again.');
    args = JSON.parse(kept.text);
  }
  if (args === undefined || args === null) return [];
  if (!Array.isArray(args) || args.length > 12) throw new Error('args is a list of what the call takes.');
  return args;
}

const agentLine = (agent: SwarmAgent) => ({ id: agent.id, label: agent.label, agentType: agent.agentType });
const CONFIG_KEYS = ['accountScope', 'label', 'role', 'agentType', 'autoApprove', 'launchMode', 'approvalMode', 'model', 'effort', 'serviceTier', 'roleBrief'] as const;
const configOf = (value: unknown): SwarmAgentConfig => {
  const from = (value ?? {}) as Record<string, unknown>;
  return Object.fromEntries(CONFIG_KEYS.flatMap((key) => (from[key] === undefined || from[key] === null ? [] : [[key, from[key]]]))) as unknown as SwarmAgentConfig;
};

const CONTROLLER_OPS = ['launchAgents', 'resumeWatchers', 'resumeMission', 'reengage', 'stopAgent', 'rebrief', 'nudge', 'removeAgent',
  'restartForPermissionMode', 'sendOperatorMessage', 'retractOperatorMessage', 'answerChoice', 'removeTask', 'mergeAgentBranch', 'takeOverMergedWork', 'undoMerge',
  'setOwnBranches', 'setCheckCommand', 'destroySwarm'] as const;

const each = <N extends string, T>(names: readonly N[], make: (name: N) => T) => Object.fromEntries(names.map((name) => [name, make(name)])) as Record<N, T>;

async function tellAgent(context: SwarmTerminalOperatorContext, text: string): Promise<true | { [RECONNECT]: string; error: string }> {
  if (!text.trim()) throw new Error('Write something to send.');
  const projectId = swarmOf(context?.workspaceId).projectId ?? null;
  const where = { ...context, projectId };
  const owner = swarmTerminalOperatorOwner(where);
  if (!owner) throw new Error('This saved agent changed. Your draft was kept.');
  let session = useTerminalStore.getState().sessions.find((one) => one.id === owner.agent.sessionId && one.isActive);
  try { session ??= await swarmController.resumeTerminalForOperator(where); } catch (failure) {
    const { code, archiveId } = failure as { code?: string; archiveId?: string };
    if (code === 'SWARM_HISTORY_RECONNECT_REQUIRED' && archiveId) return { [RECONNECT]: archiveId, error: said(failure) };
    throw failure;
  }
  const wire = text.startsWith('/') ? text : `[Operator -> ${owner.agent.label.replace(/[\r\n\x00-\x1f]/g, ' ')}]: ${text}`;
  const deadline = Date.now() + 40_000;
  for (;;) {
    try { await agentSessions.command(agentSessions.named(session.id), wire); return true; }
    catch (failure) {
      if (!/not ready|still loading|has not started|is changing/i.test(said(failure)) || Date.now() > deadline) throw failure;
      await sleep(400);
    }
  }
}

function opsOf(helpers: { files: (root: string, files: Array<{ name: string; data: string }>) => Promise<string[]>; readable: (path: string) => Promise<unknown> }): Record<SwarmOp, (args: Args) => unknown> {
  const store = () => useSwarmStore.getState();
  return {
    ...each(CONTROLLER_OPS, (op) => ([ws, ...rest]: Args) =>
      (swarmController[op] as unknown as (...a: Args) => unknown).call(swarmController, swarmOf(ws).workspaceId, ...rest)),
    attach: async ([ws]) => {
      const { workspaceId, agents } = swarmOf(ws);
      const running = new Set(useTerminalStore.getState().sessions.flatMap((session) => (session.isActive ? [session.id] : [])));
      if (!agents.some((agent) => agent.sessionId && running.has(agent.sessionId))) return;
      useOpenWorkspacesStore.getState().createSwarmWorkspace(workspaceId, false);
      await swarmController.attach(workspaceId, { resumeSessions: false });
    },
    stopAll: ([ws, value]) => {
      const { agentIds, ...options } = (value ?? {}) as Omit<StopOptions, 'agentIds'> & { agentIds?: string[] };
      return swarmController.stopAll(swarmOf(ws).workspaceId, { ...options, mode: options.mode === 'hard' ? 'hard' : 'graceful', reason: str(options.reason, 200) || 'stop', ...(Array.isArray(agentIds) ? { agentIds: new Set(agentIds) } : {}) });
    },
    updateAgent: ([ws, id, patch]) => swarmController.updateAgent(swarmOf(ws).workspaceId, str(id, 200), configOf(patch)),
    addAgent: ([ws, config]) => swarmController.addAgent(swarmOf(ws).workspaceId, configOf(config) as Parameters<typeof swarmController.addAgent>[1]),
    sendOperatorCommand: async ([ws, target, text]) => {
      const { typed, missed } = await swarmController.sendOperatorCommand(swarmOf(ws).workspaceId, str(target, 200), str(text));
      return { typed: typed.map(agentLine), missed: missed.map(agentLine) };
    },
    reconnectTerminalHistory: ([context, choice]) => swarmController.reconnectTerminalHistory(context as SwarmTerminalOperatorContext, choice as Parameters<typeof swarmController.reconnectTerminalHistory>[1]),
    tell: ([context, text]) => tellAgent(context as SwarmTerminalOperatorContext, str(text)),
    answerPrompt: async ([noticeId, promptId, index]) => {
      const notice = useNotificationStore.getState().history.find((one) => one.id === noticeId && one.promptId === promptId && one.prompt);
      if (!notice || !Number.isInteger(index)) return 'stale';
      return answerCurrentPrompt(notice, (current) => current.options[index as number], (id) => permissionScreen(id) ?? recentOutput(id));
    },
    setSwarmGoal: ([ws, goal]) => store().setSwarmGoal(swarmOf(ws).workspaceId, str(goal)),
    markMessagesRead: ([ws, ids]) => store().markMessagesRead(swarmOf(ws).workspaceId, Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : []),
    applyPlanEvents: ([ws, events]) => store().applyPlanEvents(swarmOf(ws).workspaceId, Array.isArray(events) ? events as SwarmPlanEvent[] : []),
    createSwarm: async ([ws, value, files]) => {
      const request = (value ?? {}) as Partial<SwarmCreateRequest>;
      const rootPath = absoluteFolder(request.rootPath);
      const goal = str(request.goal, 60_000).trim();
      const agents = (Array.isArray(request.agents) ? request.agents : []).slice(0, 100).map(configOf);
      if (!goal) throw new Error('Say what the Swarm should do.');
      if (!agents.length) throw new Error('Give the Swarm at least one agent.');
      await swarmController.start();
      if (!store().hydrated) throw new Error('SpaleSwarm is not ready on this computer yet.');
      const sent = (Array.isArray(files) ? files as Array<{ at: number; name: string; data: string }> : []).slice(0, FILES_MOST);
      const kept = await helpers.files(rootPath, sent);
      const supportingKnowledge: SwarmKnowledgeFile[] = [];
      for (const [at, file] of (request.supportingKnowledge ?? []).entries()) {
        const own = sent.findIndex((one) => one.at === at);
        if (own < 0) await helpers.readable(file.sourcePath);
        supportingKnowledge.push(own < 0 ? file : { ...file, sourcePath: kept[own] });
      }
      const workspaceId = useOpenWorkspacesStore.getState().createSwarmWorkspace(str(ws, 128), false);
      if (!workspaceId || workspaceId !== ws) throw new Error('A new Swarm could not be made here.');
      await swarmController.createSwarm(workspaceId, { ...request, goal, rootPath, agents, supportingKnowledge, name: str(request.name, 200), selectedSkills: request.selectedSkills ?? [] } as SwarmCreateRequest);
      if (!store().swarms[workspaceId]) throw new Error('The Swarm did not start.');
      return { id: workspaceId };
    },
    workflowCapabilities: () => workflowCapabilities(),
    listWorkflowRequests: ([ws, scope]) => listWorkflowRequests(str(ws, 200), str(scope, 200)),
    approveWorkflowPlan: ([plan, id]) => approveWorkflowPlan(plan as Parameters<typeof approveWorkflowPlan>[0], str(id, 200) || undefined),
    denyWorkflowRequest: ([id]) => denyWorkflowRequest(str(id, 200)),
    applyAuthorizedWorkflowRequest: ([id]) => applyAuthorizedWorkflowRequest(str(id, 200)),
    reconcileWorkflowRequest: ([id]) => reconcileWorkflowRequest(str(id, 200)),
  };
}

const WORD = /^[^/\\:\u0000-\u001f\u007f]{0,200}$/;
function words(args: Args): Args {
  for (const one of args) if (typeof one === 'string' && !WORD.test(one)) throw new Error('Such a call takes short words and numbers only, never a path.');
  return args;
}

const AS_THEY_ARE = ['cliPreparationStatus', 'cliPrepareLaunch', 'cliResolve', 'cliUpdateNow', 'boardProjectsGet', 'boardTasksGet', 'boardTaskMove', 'boardProjectOpened',
  'memoryChanges', 'memoryGlobalHubState', 'memoryHubsGet', 'memoryNoteGet', 'memoryNotesGet', 'memorySummary', 'resourceSnapshot', 'swarmPermissionsGet', 'swarmPermissionsDecide',
  'terminalContinuation', 'terminalArchiveRead', 'terminalArchiveRestore', 'terminalArchiveFlush', 'getPlatform', 'getHomePath'] as const;
const NAMES_ONLY = ['fsSearch', 'fsReadDirectory'] as const;
const IN_FOLDER = ['gitIsRepo', 'gitDiscoverRepository', 'gitDiscoverRepositories', 'gitGetStatus', 'gitGetBranches', 'gitGetLog', 'gitGetRecentLog', 'gitGetHistoryComparison',
  'gitGetCommitDiff', 'gitCommit', 'gitInit', 'swarmBranchStatus', 'swarmBranchList', 'swarmBranchChanges', 'agentUsageBatch', 'fsWatchTree'] as const;
const WITH_FILES = ['gitGetDiff', 'gitGetDiffText', 'gitReviewDiffs', 'gitAdd', 'gitUnstage'] as const;
const ONE_PATH = ['fsReadFile', 'fsListNames', 'swarmListDir'] as const;
const WRITES = ['fsWriteFileBase64', 'swarmWriteFile', 'swarmMkdirAll'] as const;
const HISTORY_OPS: Record<'agentSessionHistory' | 'swarmHistory', ReadonlySet<string>> = {
  agentSessionHistory: new Set(['get', 'forSession', 'read']),
  swarmHistory: new Set(['messages', 'message']),
};

function insideRepo(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(insideRepo);
  if (typeof value === 'string') relativePath(value);
  else if (value && typeof value === 'object') for (const key of ['path', 'filePath', 'oldPath']) if (key in value) insideRepo((value as Record<string, unknown>)[key]);
  return value;
}

function callsOf(roots: () => Promise<string[]>): Record<SwarmCall, (args: Args, conn: number) => unknown> {
  const folder = async (value: unknown): Promise<string> => {
    const known = await roots();
    try { return (await projectFolder(value, known)).path; } catch (failure) {
      const path = absoluteFolder(value);
      const [place, ...found] = await reals([path, ...known.flatMap((one) => { try { return [absoluteFolder(one)]; } catch { return []; } })]);
      if (!place?.real || place.wide || !place.directory || !found.some((root) => root.real && !root.wide && within(root.real, place.real as string))) throw failure;
      const repo = await native('gitDiscoverRepository', path).catch(() => null);
      const [root] = repo?.repoRoot ? await reals([repo.repoRoot]) : [];
      if (!root?.real || !within(root.real, place.real) || !within(place.real, root.real)) throw failure;
      return path;
    }
  };
  const path = async (value: unknown): Promise<Place & { below: string[] }> => projectPath(value, await roots());
  const kept = async (value: unknown): Promise<string> => {
    const place = await path(value);
    if (!place.below.includes('.spale') || place.below.includes('.git')) throw new Error('A Swarm keeps its files in the .spale folder of its project; nothing else is written this way.');
    return place.path;
  };
  const program = async (cli: unknown, bin: unknown): Promise<string> => {
    const name = str(bin, 1_000);
    if (/^[\w.+-]{1,60}$/.test(name)) return name;
    const found = await native('cliResolve', str(cli, 60)).catch(() => null);
    if (name && Object.values(found ?? {}).includes(name)) return name;
    throw new Error('That program is not the one of this agent here.');
  };
  const anywhere = (value: unknown): string => (value ? absoluteFolder(value) : '');
  const on = <N extends string>(names: readonly N[], run: (name: N) => (args: Args, conn: number) => unknown) => each(names, run);
  return {
    ...on(AS_THEY_ARE, (name) => (args) => native(name, ...words(args))),
    ...on(IN_FOLDER, (name) => async ([root, ...rest], conn) => {
      const answer = await native(name, await folder(root), ...rest);
      if (name === 'fsWatchTree' && answer?.watchId) { const mine = trees.get(conn) ?? new Set<string>(); mine.add(answer.watchId); trees.set(conn, mine); }
      return answer;
    }),
    ...on(WITH_FILES, (name) => async ([root, files, ...rest]) => native(name, await folder(root), insideRepo(files), ...rest)),
    ...on(ONE_PATH, (name) => async ([value, ...rest]) => native(name, (await path(value)).path, ...rest)),
    ...on(NAMES_ONLY, (name) => async ([value, ...rest], conn) => native(name, (await projectPath(value, [...await roots(), chosen.get(conn) ?? ''])).path, ...rest)),
    fsStat: async ([value], conn) => {
      try { return await native('fsStat', (await path(value)).path); } catch (failure) {
        const folder = absoluteFolder(value);
        const [place] = await reals([folder]);
        if (!place?.real || !place.exists || !place.directory || place.wide) throw failure;
        chosen.set(conn, folder);
        return { exists: true, isDirectory: true, isFile: false, isReadOnly: false, size: 0, modifiedAt: 0, createdAt: 0 };
      }
    },
    ...on(WRITES, (name) => async ([value, ...rest]) => native(name, await kept(value), ...rest)),
    ...on(['agentSessionHistory', 'swarmHistory'], (name) => ([op, input]) => {
      if (!HISTORY_OPS[name].has(str(op, 40))) throw new Error('This SpaleStudio does not do that.');
      return native(name, op, input);
    }),
    terminalHistoryClaim: ([owner, keys]) => {
      swarmOf(str(owner, 300).replace(/^swarm:/, ''));
      return native('terminalHistoryClaim', owner, words(Array.isArray(keys) ? keys.slice(0, 200) : []));
    },
    swarmReadFiles: async ([paths]) => {
      const list = (Array.isArray(paths) ? paths : []).slice(0, 500);
      const known = await roots();
      return native('swarmReadFiles', await Promise.all(list.map(async (one) => (await projectPath(one, known)).path)));
    },
    fsWatchTreeDirs: async ([watchId, dirs], conn) => {
      if (!trees.get(conn)?.has(str(watchId, 200))) return { success: false };
      const known = await roots();
      return native('fsWatchTreeDirs', watchId, await Promise.all((Array.isArray(dirs) ? dirs : []).slice(0, 2_000).map(async (one) => (await projectPath(one, known)).path)));
    },
    fsWatchTreeFiles: ([watchId, on], conn) => (trees.get(conn)?.has(str(watchId, 200)) ? native('fsWatchTreeFiles', watchId, on === true) : { success: false }),
    fsUnwatchTree: ([watchId], conn) => (trees.get(conn)?.delete(str(watchId, 200)) ? native('fsUnwatchTree', watchId) : null),
    cliCapabilities: async ([cli, bin, force]) => native('cliCapabilities', str(cli, 60), await program(cli, bin), force === true),
    cliSlashCommands: async ([cli, bin, cwd]) => native('cliSlashCommands', str(cli, 60), await program(cli, bin), anywhere(cwd)),
    cliDefaults: ([cli, cwd, ...rest]) => native('cliDefaults', str(cli, 60), anywhere(cwd), ...words(rest)),
    usageLimits: ([input]) => native('usageLimits', { cli: str((input as Params)?.cli, 60), account: str((input as Params)?.account, 200), force: (input as Params)?.force === true }),
    providerHistoryList: async ([input]) => {
      const { cwd, ...rest } = (input ?? {}) as Params;
      return native('providerHistoryList', { ...rest, cwd: await folder(cwd) });
    },
    providerHistoryRead: ([input]) => {
      const { provider, id, cursor, live } = (input ?? {}) as Params;
      words([provider, id]);
      return native('providerHistoryRead', { provider, id, ...(cursor ? { cursor } : {}), ...(live === true ? { live: true } : {}) });
    },
    cliAccounts: async ([op, input]) => {
      const accounts = useCliAccountsStore.getState();
      const wanted = (input ?? {}) as Params;
      if (op === 'assign') await accounts.assign(str(wanted.scope, 400), str(wanted.id, 200));
      else if (op === 'activate') await accounts.activate(str(wanted.cli, 20) as AccountCli, str(wanted.id, 200));
      else if (op !== 'list') throw new Error('Accounts are added and removed on that computer itself.');
      return native('cliAccounts', 'list', {});
    },
  };
}

export function remoteSwarmMethods(helpers: RemoteSwarmHelpers): Record<string, Method> {
  push = helpers.push;
  let known: { at: number; list: Promise<string[]> } | null = null;
  const roots = (): Promise<string[]> => {
    if (!known || Date.now() - known.at > ROOTS_FRESH_MS) known = { at: Date.now(), list: helpers.roots() };
    return known.list;
  };
  const files = async (root: string, sent: Array<{ name: string; data: string }>): Promise<string[]> => {
    const out: string[] = [];
    for (const file of sent) {
      const clean = str(file.name, 200).replace(/[<>:"|?*\\/\x00-\x1f]/g, '_').replace(/[. ]+$/, '') || 'attachment';
      const dot = clean.lastIndexOf('.');
      const id = crypto.randomUUID();
      const path = joinPath(root, `.spale/.tmp-knowledge/${dot > 0 ? `${clean.slice(0, dot)}-${id}${clean.slice(dot)}` : `${clean}-${id}`}`);
      const written = await native('fsWriteFileBase64', path, str(file.data, PUT_MOST));
      if (!written?.success) throw new Error(written?.error || 'The file was not written.');
      out.push(path);
    }
    return out;
  };
  const ops = opsOf({ files, readable: async (path) => projectPath(path, await roots()) });
  const calls = callsOf(roots);
  const own = <T>(table: Record<string, T>, name: unknown): T => {
    if (typeof name !== 'string' || !Object.prototype.hasOwnProperty.call(table, name)) throw new Error('This SpaleStudio does not do that.');
    return table[name];
  };

  const heardHere = (conn: number, work: Promise<unknown>): Promise<unknown> => {
    const off = useToastStore.subscribe((state, before) => {
      const watch = watches.get(conn);
      if (!watch || state.toasts === before.toasts) return;
      const known = new Set(before.toasts.map((one) => one.id));
      for (const one of state.toasts) if (!known.has(one.id) && !one.agent) { watch.events.push([SWARM_TOAST, [one.type, shortEvent(one.message)]]); watch.dirty = true; }
    });
    return work.finally(off);
  };
  const answer = async (conn: number, work: Promise<unknown>): Promise<unknown> => {
    const first = await Promise.race([work.then((done) => ({ done })), sleep(SOON_MS).then(() => null)]);
    const show = () => { const watch = watches.get(conn); if (watch) flush(watch); };
    if (first) { show(); await helpers.settled(conn); return { done: first.done ?? null }; }
    const id = crypto.randomUUID();
    void work.then((done) => { show(); push(conn, { kind: SWARM_LATER, id, done: done ?? null }); }, (failure) => push(conn, { kind: SWARM_LATER, id, error: said(failure) }));
    return { [SWARM_LATER]: id };
  };

  return {
    'swarm.watch': async (p, conn) => {
      void swarmController.start().catch(() => undefined);
      const watch = watches.get(conn) ?? startWatch(conn);
      watch.renewed = Date.now();
      if (p.fresh === true) { watch.full = true; watch.n = 0; watch.events = []; }
      if (p.id !== undefined) {
        const id = str(p.id, 200) || null;
        look(watch, id);
        if (id && useSwarmStore.getState().swarms[id]?.historyCold) {
          watch.loading = true;
          try { await useSwarmStore.getState().ensureHistoryLoaded(id); } finally { watch.loading = false; watch.dirty = true; }
        }
      }
      if (Array.isArray(p.follow)) follow(watch, p.follow.filter((one): one is string => typeof one === 'string').slice(0, FOLLOW_MOST));
      if (watch.dirty || watch.full) flush(watch);
      return { id: watch.id, n: watch.n };
    },
    'swarm.unwatch': (_p, conn) => { stopWatch(conn); return true; },
    'swarm.put': (p, conn) => {
      const now = Date.now();
      for (const [key, one] of puts) if (now - one.at > PUT_STALE_MS) puts.delete(key);
      const key = `${conn}:${str(p.id, 80)}`;
      const text = typeof p.text === 'string' ? p.text : '';
      if (!text || text.length > SWARM_PART_BYTES) throw new Error('A part is at most 2 MiB.');
      const kept = puts.get(key) ?? { text: '', at: now };
      if (kept.text.length + text.length > PUT_MOST) { puts.delete(key); throw new Error('That is too much to send at once.'); }
      puts.set(key, { text: kept.text + text, at: now });
      return { received: kept.text.length + text.length };
    },
    'swarm.do': (p, conn) => {
      const run = own(ops, p.op);
      const args = takeArgs(p, conn);
      return answer(conn, heardHere(conn, Promise.resolve().then(() => run(args))));
    },
    'swarm.call': (p, conn) => {
      const run = own(calls, p.name);
      const args = takeArgs(p, conn);
      return answer(conn, Promise.resolve().then(() => run(args, conn)));
    },
  };
}
