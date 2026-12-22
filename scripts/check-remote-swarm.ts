import './node-flexlayout.cjs';
import type { SwarmRecord } from '../src/renderer/lib/swarm/types';

type Params = Record<string, unknown>;
const PROJECT = 'C:\\work\\harbour';
const real = (path: string) => (path.toLowerCase().startsWith('c:\\work\\harbour\\away') ? path.replace(/^c:\\work\\harbour\\away/i, 'C:\\private') : path);
const asked: Array<[string, unknown[]]> = [];
const answers: Record<string, (...args: any[]) => unknown> = {
  remotePathsReal: (paths: string[]) => paths.map((path) => ({
    path, real: real(path), exists: true, directory: !/\.\w+$/.test(path), file: /\.\w+$/.test(path), link: real(path) !== path, wide: /^[a-z]:\\?$/i.test(path),
  })),
  fsReadFile: (path: string) => ({ content: `text of ${path}`, encoding: 'utf-8', size: 4, modifiedAt: 1, path, isBinary: false }),
  fsWriteFileBase64: () => ({ success: true }),
  gitGetStatus: (path: string) => ({ root: path }),
  gitDiscoverRepository: () => null,
  terminalHistoryClaim: () => ({ ok: true }),
  memoryNoteGet: () => ({ ok: true }),
};
const bridge = new Proxy({}, {
  get: (_target, name) => {
    if (typeof name !== 'string' || name === 'then' || name === 'request') return undefined;
    if (name.startsWith('on')) return () => () => undefined;
    return async (...args: unknown[]) => { asked.push([name, args]); return answers[name]?.(...args) ?? null; };
  },
});
const store = new Map<string, string>();
const storage = { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => { store.set(key, value); }, removeItem: (key: string) => { store.delete(key); }, clear: () => store.clear(), key: () => null, length: 0 };
const page = new EventTarget() as EventTarget & Record<string, unknown>;
Object.assign(page, { spalestudio: bridge, localStorage: storage, sessionStorage: storage, setTimeout, clearTimeout, setInterval, clearInterval, innerWidth: 1200, innerHeight: 800, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) });
const element = () => ({ style: { setProperty() {}, removeProperty() {} }, dataset: {}, setAttribute() {}, getAttribute: () => null, removeAttribute() {}, append() {}, appendChild() {}, classList: { add() {}, remove() {}, toggle() {} } });
for (const [name, value] of Object.entries({
  window: page, localStorage: storage, sessionStorage: storage,
  document: Object.assign(new EventTarget(), { documentElement: element(), body: element(), head: element(), createElement: element, visibilityState: 'visible', querySelector: () => null, getElementById: () => null, hasFocus: () => true }),
})) Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });

let failures = 0;
function check(name: string, passed: boolean, detail?: unknown): void {
  if (!passed) failures += 1;
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${name}${passed || detail === undefined ? '' : `\n      ${JSON.stringify(detail)?.slice(0, 600)}`}`);
}
const wire = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const sorted = (value: unknown): unknown => (Array.isArray(value) ? value.map(sorted)
  : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).filter(([, one]) => one !== undefined).sort(([a], [b]) => a.localeCompare(b)).map(([key, one]) => [key, sorted(one)])) : value);
const alike = (a: unknown, b: unknown) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));

async function main(): Promise<void> {
  const model = await import('../src/renderer/lib/remote-swarm-model');
  const { remoteSwarmMethods } = await import('../src/renderer/lib/remote-swarm');
  const { useSwarmStore } = await import('../src/renderer/stores/swarm-store');
  const { swarmController } = await import('../src/renderer/lib/swarm/controller');

  const agent = (n: number) => ({ id: `a${n}`, workspaceId: 'w', label: `Builder ${n}`, role: 'builder', agentType: 'claude', autoApprove: false, launchMode: 'normal', status: 'running', paneId: `p${n}`, createdAt: 1, lastActivityAt: 1, resourceNonce: 'never-sent' });
  const message = (n: number) => ({ id: `m${n}`, workspaceId: 'w', fromAgentId: 'a1', fromAgentLabel: 'Builder 1', content: `Text ${n}`, timestamp: n, type: 'message', read: false, sig: 'never-sent' });
  const record = { workspaceId: 'w', name: 'harbour', rootPath: PROJECT, goal: 'A page', supportingKnowledge: [], selectedSkills: [], status: 'active', createdAt: 1, agents: [agent(1), agent(2)],
    messages: [message(1), message(2), message(3)], goals: [], tasks: [], planEventIds: ['e1'], mailSecret: 'never-sent' } as unknown as SwarmRecord;

  check('The secrets of a Swarm stay where it runs', !JSON.stringify(model.slimSwarm(record)).includes('never-sent')
    && !JSON.stringify(model.slimSession({ id: 's', env: { TOKEN: 'never-sent' } } as never)).includes('never-sent')
    && !JSON.stringify(model.slimChoice({ id: 'c', sig: 'never-sent', nonce: 'never-sent', body: 'never-sent' } as never)).includes('never-sent'));

  let seed = 7;
  const random = (most: number) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % most; };
  let next = 10;
  let here = model.slimSwarm(record);
  let away = wire(here);
  let wrong: unknown = null;
  let largest = 0;
  for (let step = 0; step < 4_000 && !wrong; step += 1) {
    const messages = [...here.messages];
    const kind = random(8);
    if (kind < 4) messages.push(message(next += 1) as never);
    else if (kind === 4 && messages.length > 1) messages.splice(random(messages.length), 1);
    else if (kind === 5 && messages.length) messages[random(messages.length)] = { ...messages[0], id: messages[random(messages.length)].id, read: true };
    else if (kind === 6) messages.splice(0, random(messages.length + 1));
    else if (messages.length > 1) messages.reverse();
    const after = { ...here, messages, ...(step % 5 === 0 ? { goal: `Goal ${step}` } : {}), ...(step % 11 === 0 ? { completedAt: step % 2 ? step : undefined } : {}), ...(step % 7 === 0 ? { agents: here.agents.map((one, at) => (at ? one : { ...one, activityText: `Step ${step}` })) } : {}) } as SwarmRecord;
    const change = model.swarmChange(here, after);
    if (change) {
      largest = Math.max(largest, kind < 4 ? JSON.stringify(change.lists ?? {}).length : 0);
      away = model.applySwarm(away, wire(change)) as SwarmRecord;
    }
    if (!alike(away, after)) wrong = { step, kind, change, after: after.messages.map((one) => one.id), away: away.messages.map((one) => one.id) };
    here = after;
  }
  check('After 4000 changes the record away is the one here', !wrong, wrong);
  check('A new message is sent alone, not with all that were before it', largest > 0 && largest < 900, largest);

  const pushed: Array<Record<string, any>> = [];
  const did: unknown[][] = [];
  useSwarmStore.setState({ swarms: { w: record }, hydrated: true, hydrate: () => undefined, ensureHistoryLoaded: async () => true });
  const real_ = swarmController as unknown as Record<string, unknown>;
  Object.assign(real_, {
    start: async () => undefined, isAttached: () => true, hasWatchers: () => true,
    updateAgent: async (...args: unknown[]) => { did.push(['updateAgent', ...args]); },
    stopAll: async (...args: unknown[]) => { did.push(['stopAll', ...args]); },
    nudge: () => new Promise((resolve) => { setTimeout(() => resolve('late'), 15_300); }),
  });
  const methods = remoteSwarmMethods({ push: (_conn, event) => { pushed.push(wire(event) as Record<string, any>); }, settled: async () => undefined, roots: async () => [PROJECT] });
  const ask = async (method: string, params: Params, conn = 5): Promise<{ result?: any; error?: string }> => {
    try { return { result: await methods[method](wire(params), conn) }; } catch (failure) { return { error: String((failure as Error).message) }; }
  };
  const callThere = (name: string, ...args: unknown[]) => ask('swarm.call', { name, args });

  for (const [list, method, key] of [[model.SWARM_OPS, 'swarm.do', 'op'], [model.SWARM_CALLS, 'swarm.call', 'name']] as const) {
    const missing: string[] = [];
    for (const name of list) {
      if (['nudge', 'attach', 'createSwarm'].includes(name)) continue;
      const answer = await Promise.race([ask(method, { [key]: name, args: [] }), new Promise<{ error?: string }>((done) => { setTimeout(() => done({}), 1_500); })]);
      if (/does not do that/.test(answer.error ?? '') && !/History$/.test(name)) missing.push(name);
    }
    check(`${method} answers everything the page asks of it`, !missing.length, missing);
  }
  check('And nothing else', /does not do that/.test((await ask('swarm.do', { op: 'constructor' })).error ?? '') && /does not do that/.test((await callThere('terminalWrite', 'x')).error ?? '')
    && /does not do that/.test((await callThere('remoteCall', 'x')).error ?? ''));

  check('A file of the project is read', (await callThere('fsReadFile', `${PROJECT}\\boats.ts`)).result?.done?.content?.includes('boats.ts') === true);
  for (const [why, path] of [['outside every project', 'C:\\private\\key.pem'], ['by way of ..', `${PROJECT}\\..\\..\\private\\key.pem`], ['through a link that leads out', `${PROJECT}\\away\\key.pem`]] as const) {
    asked.length = 0;
    const answer = await callThere('fsReadFile', path);
    check(`A file ${why} is not`, !!answer.error && !asked.some(([name]) => name === 'fsReadFile'), answer);
  }
  const picked = await callThere('fsStat', 'C:\\work\\quay');
  check('A folder picked for a new Swarm is said to be there, and only its names can be read', picked.result?.done?.isDirectory === true
    && !(await callThere('fsSearch', 'C:\\work\\quay', 'boat')).error && !!(await callThere('fsReadFile', 'C:\\work\\quay\\a.txt')).error && !!(await callThere('gitGetStatus', 'C:\\work\\quay')).error
    && !!(await ask('swarm.call', { name: 'fsSearch', args: ['C:\\work\\quay', 'boat'] }, 6)).error, picked);
  check('A drive or a file outside is not said to be there', !!(await callThere('fsStat', 'C:\\')).error && !!(await callThere('fsStat', 'C:\\private\\key.pem')).error);
  check('Git is asked in a project only', (await callThere('gitGetStatus', PROJECT)).result?.done?.root === PROJECT && !!(await callThere('gitGetStatus', 'C:\\private')).error);
  check('A diff of a path out of the project is refused', !!(await callThere('gitGetDiff', PROJECT, '..\\..\\private\\key.pem')).error);
  check('Only the files a Swarm keeps in .spale are written', (await callThere('fsWriteFileBase64', `${PROJECT}\\.spale\\images\\a.png`, 'QQ==')).result?.done?.success === true
    && !!(await callThere('fsWriteFileBase64', `${PROJECT}\\package.json`, 'QQ==')).error && !!(await callThere('fsWriteFileBase64', `${PROJECT}\\.git\\.spale\\hook`, 'QQ==')).error);
  check('A call that takes words takes no path', !!(await callThere('memoryNoteGet', 'C:\\private\\note.md')).error);
  check('The history of a Swarm that is not here is not claimed', !!(await callThere('terminalHistoryClaim', 'swarm:other', ['h1'])).error && (await callThere('terminalHistoryClaim', 'swarm:w', ['h1'])).result?.done?.ok === true);
  check('Saved history is read, never changed', !!(await callThere('swarmHistory', 'delete', {})).error && !!(await callThere('agentSessionHistory', 'rename', {})).error);

  await ask('swarm.do', { op: 'updateAgent', args: ['w', 'a1', { role: 'reviewer', sessionId: 'stolen', cwd: 'C:\\private', env: { A: 'b' } }] });
  check('Of an agent only its setup is changed', JSON.stringify(did.at(-1)) === JSON.stringify(['updateAgent', 'w', 'a1', { role: 'reviewer' }]), did.at(-1));
  await ask('swarm.do', { op: 'stopAll', args: ['w', { mode: 'hard', reason: 'stop', agentIds: ['a2'] }] });
  check('A stop of some agents names them as it does here', did.at(-1)?.[0] === 'stopAll' && ((did.at(-1)?.[2] as { agentIds?: Set<string> }).agentIds instanceof Set) && (did.at(-1)?.[2] as { agentIds: Set<string> }).agentIds.has('a2'));

  const args = JSON.stringify(['w', 'a1', { roleBrief: 'x'.repeat(5_000) }]);
  await ask('swarm.put', { id: 'big', text: args.slice(0, 3_000) });
  await ask('swarm.put', { id: 'big', text: args.slice(3_000) });
  const whole = await ask('swarm.do', { op: 'updateAgent', put: 'big' });
  check('What is too long for one request comes in parts', !whole.error && (did.at(-1)?.[3] as { roleBrief?: string })?.roleBrief?.length === 5_000, whole);
  await ask('swarm.put', { id: 'other', text: args });
  check('And only from the connection that sent them', !!(await ask('swarm.do', { op: 'updateAgent', put: 'other' }, 6)).error);

  pushed.length = 0;
  const watching = ask('swarm.watch', { id: 'w', fresh: true });
  const slow = ask('swarm.do', { op: 'nudge', args: ['w'] });
  await watching;
  await new Promise((done) => { setTimeout(done, 200); });
  const full = pushed.find((event) => event.kind === model.SWARM_LIVE);
  check('Watched, all of it comes first', full?.full === true && full.n === 1 && full.swarms?.[0]?.whole?.messages?.length === 3 && !JSON.stringify(full).includes('never-sent'), full);
  pushed.length = 0;
  const at = Date.now();
  useSwarmStore.setState((state) => ({ swarms: { w: { ...state.swarms.w, messages: [...state.swarms.w.messages, message(99) as never] } } }));
  while (!pushed.length && Date.now() - at < 2_000) await new Promise((done) => { setTimeout(done, 5); });
  check(`Then only what changed, at once (${Date.now() - at} ms)`, Date.now() - at < 300 && pushed[0]?.n === 2 && !pushed[0]?.full && JSON.stringify(pushed[0]).length < 1_500 && pushed[0]?.swarms?.[0]?.lists?.messages?.put?.length === 1, pushed[0]);

  const answer = await slow;
  const later = answer.result?.[model.SWARM_LATER];
  check('Work of more than 15 s is answered later, so the link does not wait', typeof later === 'string', answer);
  await new Promise((done) => { setTimeout(done, 900); });
  check('With what it came to', pushed.some((event) => event.kind === model.SWARM_LATER && event.id === later && event.done === 'late'), pushed.filter((event) => event.kind === model.SWARM_LATER));

  await ask('swarm.unwatch', {});
  pushed.length = 0;
  useSwarmStore.setState((state) => ({ swarms: { w: { ...state.swarms.w, name: 'other' } } }));
  await new Promise((done) => { setTimeout(done, 300); });
  check('No longer watched, nothing more is sent', !pushed.length, pushed);

  console.log(failures ? `\n${failures} check(s) failed` : '\nall checks passed');
  process.exit(failures ? 1 : 0);
}

main().catch((error) => { console.error(error); process.exit(1); });
