import type { FileReadResult, FileStatResult, IpcApi } from '../../shared/types';
import { SWARM_CALLS, type SwarmCall } from '../lib/remote-swarm-model';
import type { SwarmKnowledgeFile } from '../lib/swarm/types';
import { UNKNOWN, ask, callThere, host, older, own, said } from './link';
import { readTalk } from './older-talk';

type Listener = (...args: unknown[]) => void;
type Call = (...args: any[]) => unknown;

const listeners = new Map<string, Set<Listener>>();
export function emit(name: string, args: unknown[]): void {
  for (const listener of [...(listeners.get(name) ?? [])]) {
    try { listener(...args); } catch (failure) { console.error(`[there] ${name}`, failure); }
  }
}
const listen = (name: string) => (listener: Listener) => {
  const mine = listeners.get(name) ?? new Set<Listener>();
  listeners.set(name, mine);
  mine.add(listener);
  return () => { mine.delete(listener); };
};

const same = (path: string) => path.replace(/\\/g, '/').toLowerCase();
const chosenHere = new Set<string>();
const held = new Map<string, { data: string; at: number }>();
const UNSENT = /\/\.spale\/\.tmp-knowledge\/[^/]+$/;

const there = (name: SwarmCall) => async (...args: unknown[]) => {
  try { return await callThere(name, ...args); } catch (failure) { throw UNKNOWN.test(said(failure)) ? older() : failure; }
};
const names = (name: 'fsSearch' | 'fsReadDirectory') => async (folder: string, ...rest: unknown[]) => {
  try { return await there(name)(folder, ...rest); } catch (failure) {
    if (project.root()) throw failure;
    await there('fsStat')(folder);
    return there(name)(folder, ...rest);
  }
};
const here = (name: keyof IpcApi) => (...args: unknown[]) => {
  const answer = (host.app[name] as Call | undefined)?.(...args);
  return answer instanceof Object && typeof (answer as Promise<unknown>).then === 'function' ? Promise.resolve(answer).then(own) : own(answer);
};
const sizeOf = (data: string) => Math.floor(data.length * 3 / 4) - (data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0);

function base64Of(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let at = 0; at < bytes.length; at += 0x8000) binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return btoa(binary);
}

export async function filesToSend(files: readonly SwarmKnowledgeFile[]): Promise<Array<{ at: number; name: string; data: string }>> {
  const out: Array<{ at: number; name: string; data: string }> = [];
  for (const [at, file] of files.entries()) {
    const key = same(file.sourcePath);
    const kept = held.get(key);
    if (kept) { out.push({ at, name: file.fileName, data: kept.data }); continue; }
    if (!chosenHere.has(key)) continue;
    const read = await host.app.fsReadFile(file.sourcePath);
    const data = read.encoding === 'base64' ? read.content : base64Of(read.content);
    if (sizeOf(data) !== read.size) throw new Error(`${file.fileName} cannot be sent to ${host.name} whole. Copy it there and choose it on that computer.`);
    out.push({ at, name: file.fileName, data });
  }
  return out;
}
export function forgetFiles(files: readonly SwarmKnowledgeFile[]): void { for (const file of files) held.delete(same(file.sourcePath)); }

export const project = { root: (): string => '' };

function inProject(path: string): string | null {
  const root = project.root().replace(/[\\/]+$/, '');
  if (!root || (same(path) !== same(root) && !same(path).startsWith(`${same(root)}/`))) return null;
  return path.slice(root.length + 1).replace(/\\/g, '/');
}
const nameOf = (path: string) => path.slice(Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')) + 1);
const folderOf = (path: string) => path.slice(0, Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'), 0));
const under = (dir: string, name: string) => `${dir.replace(/[\\/]+$/, '')}${dir.includes('\\') ? '\\' : '/'}${name}`;
async function change(method: string, path: string, more: Record<string, unknown>, done: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
  try {
    const rel = inProject(path);
    if (rel === null) throw new Error('That is not in the folder of this Swarm.');
    const answer = await ask<Record<string, unknown>>(method, { folder: project.root(), path: rel, ...more });
    return { success: true, ...answer, ...done };
  } catch (failure) { return { success: false, error: said(failure) }; }
}
const notFromHere = () => `This is done on ${host.name} itself.`;

const HERE = ['clipboardReadText', 'clipboardWriteText', 'clipboardReadImage', 'clipboardReadFiles', 'clipboardHasImage', 'clipboardSnapshot', 'openExternalUrl', 'showConfirmDialog',
  'getSettings', 'onLanguageChanged'] as const;

const QUIET = new Set(['jslog', 'nativeNotify', 'setWindowTitle', 'resourceReport', 'resourceConfigure', 'resourceCancel', 'terminalRuntimeStates', 'terminalDebug', 'editorDropDraft',
  'editorSaveDraft', 'editorLoadDraft', 'workspaceGetLast', 'workspaceSave', 'projectCurrentSet', 'brandSetTheme', 'browserBridgeBind', 'pickerNotePicked']);

const own_: Record<string, Call> = {
  ...Object.fromEntries(SWARM_CALLS.map((name) => [name, there(name)])),
  ...Object.fromEntries(HERE.map((name) => [name, here(name)])),
  isFloatingWindow: () => false,
  getFloatingPanelInfo: () => ({ panelId: '', component: '', config: {} }),
  getPathForFile: () => '',
  getPathsForFiles: async () => [],
  saveSettings: async (partial) => { await host.saveSettings(partial); return true; },
  terminalList: async () => [],
  floatGetIds: async () => [],
  systemSelectFiles: async (options) => {
    const paths = own(await host.app.systemSelectFiles(options)) ?? [];
    for (const path of paths) chosenHere.add(same(path));
    return paths;
  },
  fsStat: async (path: string): Promise<FileStatResult> => {
    const kept = held.get(same(path));
    if (kept) return { exists: true, isFile: true, isDirectory: false, size: sizeOf(kept.data), modifiedAt: kept.at } as FileStatResult;
    return chosenHere.has(same(path)) ? own(await host.app.fsStat(path)) : there('fsStat')(path) as Promise<FileStatResult>;
  },
  fsSearch: names('fsSearch'),
  fsReadDirectory: names('fsReadDirectory'),
  fsReadFile: async (path: string): Promise<FileReadResult> => {
    const kept = held.get(same(path));
    if (kept) return { content: kept.data, encoding: 'base64', size: sizeOf(kept.data), modifiedAt: kept.at, path, isBinary: true };
    return chosenHere.has(same(path)) ? own(await host.app.fsReadFile(path)) : there('fsReadFile')(path) as Promise<FileReadResult>;
  },
  fsWriteFileBase64: async (path: string, data: string) => {
    if (!UNSENT.test(same(path))) return there('fsWriteFileBase64')(path, data);
    held.set(same(path), { data, at: Date.now() });
    return { success: true };
  },
  providerHistoryRead: async (input: { id?: string; cursor?: string }) => (await readTalk(String(input.id), input.cursor)) ?? there('providerHistoryRead')(input),
  swarmHistory: async (op: string, input: unknown) => (op === 'messages' || op === 'message' ? there('swarmHistory')(op, input) : { ok: true }),
  pickerListFolders: async (path: string) => own(await host.folders.list(path || '~')),
  getPlaces: async () => own(await host.folders.places()),
  fsCreateFolder: async (dir: string, name: string) => (inProject(dir) === null
    ? own(await host.folders.create(dir, name)) : change('files.create', under(dir, name), { directory: true }, { path: under(dir, name) })),
  fsCreateFile: (dir: string, name: string) => change('files.create', under(dir, name), {}, { path: under(dir, name) }),
  fsWriteFile: (path: string, text: string) => change('files.write', path, { text }, { path }),
  fsRename: (path: string, name: string) => change('files.rename', path, { to: inProject(under(folderOf(path), name)) }, { newPath: under(folderOf(path), name) }),
  fsMoveInto: (path: string, dir: string) => change('files.rename', path, { to: inProject(under(dir, nameOf(path))) }, { path: under(dir, nameOf(path)) }),
  fsDelete: (path: string) => change('files.delete', path, {}),
  fsDuplicate: async () => ({ success: false, error: notFromHere() }),
  fsCopyInto: async () => ({ success: false, error: notFromHere() }),
  fsReveal: () => { host.toast('info', notFromHere()); },
  fsOpenExternal: () => { host.toast('info', notFromHere()); },
  fsWatchFile: () => undefined,
  fsUnwatchFile: () => undefined,
  fsImportBegin: undefined as unknown as Call,
  fsCreateFolderAnywhere: async (dir: string, name: string) => own(await host.folders.create(dir, name)),
};

export const bridge = new Proxy(own_, {
  get(target, name) {
    if (typeof name !== 'string' || name === 'then') return undefined;
    if (Object.prototype.hasOwnProperty.call(target, name)) return target[name];
    if (/^on[A-Z]/.test(name)) return listen(name);
    if (QUIET.has(name)) return async () => null;
    return async () => { throw new Error(notFromHere()); };
  },
}) as unknown as IpcApi;
