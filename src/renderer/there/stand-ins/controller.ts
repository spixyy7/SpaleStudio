import type { StopOptions, swarmController as Real } from '../../lib/swarm/controller';
import type { SwarmOp, SwarmRuntime } from '../../lib/remote-swarm-model';
import type { SwarmCreateRequest } from '../../lib/swarm/types';
import { useSwarmStore } from '../../stores/swarm-store';
import { filesToSend, forgetFiles } from '../bridge';
import { ask, doThere, host, older, said } from '../link';
import { readOlder } from '../older';
import { answerAsked } from '../older-talk';
import { showCreated, start, useThere } from '../live';

export type { StopOptions } from '../../lib/swarm/controller';

type Controller = typeof Real;
const NOTHING: SwarmRuntime = { watchOnly: false, attached: false, watchers: true, resumable: [] };
const runtime = (id: string): SwarmRuntime => useThere.getState().runtime[id] ?? NOTHING;

const swarmOf = (id: string) => useSwarmStore.getState().swarms[id];
const OLDER_OPS: Partial<Record<SwarmOp, (...args: any[]) => Promise<unknown>>> = {
  attach: async () => undefined,
  resumeMission: (id: string) => ask('swarm.resume', { id }),
  launchAgents: (id: string) => ask('swarm.resume', { id }),
  reengage: (id: string) => ask('swarm.resume', { id }),
  stopAll: (id: string) => ask('swarm.stop', { id }),
  answerPrompt: answerAsked,
  sendOperatorMessage: async (id: string, target: string, text: string) => {
    const wanted = target === '@all' ? 'all' : target;
    await ask('swarm.send', { id, target: wanted, text });
    return (swarmOf(id)?.agents ?? []).filter((agent) => wanted === 'all' || agent.label === wanted).map((agent) => ({ agentId: agent.id, label: agent.label }));
  },
  createSwarm: async (_id: string, request: SwarmCreateRequest) => ask('swarm.create', { name: request.name, goal: request.goal, rootPath: request.rootPath, agents: request.agents }),
};

export async function run<T = unknown>(op: SwarmOp, ...args: unknown[]): Promise<T> {
  if (!useThere.getState().older) return doThere<T>(op, ...args);
  const do_ = OLDER_OPS[op];
  if (!do_) throw older();
  const done = await do_(...args);
  void readOlder().catch(() => undefined);
  return done as T;
}

const asked = (op: SwarmOp) => (...args: unknown[]) => run(op, ...args);
const told = (op: SwarmOp) => async (...args: unknown[]) => {
  try { return await run(op, ...args); } catch (failure) { host.toast('error', said(failure)); return undefined; }
};

async function createSwarm(id: string, request: SwarmCreateRequest): Promise<void> {
  const files = await filesToSend(request.supportingKnowledge);
  const stop = showCreated(id);
  try {
    const made = await run<{ id?: string } | null>('createSwarm', id, request, files);
    forgetFiles(request.supportingKnowledge);
    if (made?.id && made.id !== id) showCreated(made.id);
  } catch (failure) { stop(); throw failure; }
}

const parts = {
  start,
  isWatchOnly: (id: string) => runtime(id).watchOnly,
  isAttached: (id: string) => runtime(id).attached,
  hasWatchers: (id: string) => runtime(id).watchers,
  resumableCount: (id: string, agentIds: string[]) => runtime(id).resumable.filter((one) => agentIds.includes(one)).length,
  setViewActive: () => undefined,
  detach: async () => undefined,
  startedOnNewLine: () => false,
  createSwarm,
  stopAll: async (id: string, options: StopOptions) => {
    if (options.reason === 'close') return;
    await told('stopAll')(id, { ...options, ...(options.agentIds ? { agentIds: [...options.agentIds] } : {}) });
  },
  reconnectTerminalHistory: (context: unknown, choice: unknown) => run('reconnectTerminalHistory', context, choice),
  ...Object.fromEntries((['attach', 'launchAgents', 'resumeWatchers', 'resumeMission', 'reengage', 'stopAgent', 'rebrief', 'nudge', 'updateAgent', 'removeAgent', 'restartForPermissionMode',
    'removeTask', 'setOwnBranches', 'setCheckCommand', 'destroySwarm'] as const).map((op) => [op, told(op)])),
  ...Object.fromEntries((['addAgent', 'sendOperatorCommand', 'sendOperatorMessage', 'retractOperatorMessage', 'answerChoice', 'mergeAgentBranch', 'takeOverMergedWork', 'undoMerge'] as const)
    .map((op) => [op, asked(op)])),
};

export const swarmController = parts as unknown as Controller;
