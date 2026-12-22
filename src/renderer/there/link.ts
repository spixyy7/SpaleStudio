import { SWARM_LATER, SWARM_PART_BYTES, type SwarmCall, type SwarmOp } from '../lib/remote-swarm-model';
import type { ThereEvent, ThereFrame, ThereHost } from '../lib/there-host';

const found = (window.frameElement as ThereFrame | null)?.spaleThere;
if (!found) throw new Error('This page is a part of SpaleStudio and is opened by it.');
export const host: ThereHost = found;

export const said = (failure: unknown): string => String((failure as Error)?.message ?? failure).replace(/^Error:\s*/, '');
export const UNKNOWN = /does not do that/i;
export const older = (): Error => new Error(`The SpaleStudio on ${host.name} is an older version and cannot do that from here. Update it there first.`);
export const own = <T>(value: T): T => (value && typeof value === 'object' ? structuredClone(value) : value);

type Params = Record<string, unknown>;
interface Waiting { resolve: (done: unknown) => void; reject: (failure: Error) => void }
const waiting = new Map<string, Waiting>();
const early = new Map<string, ThereEvent>();
const heard = new Set<(event: ThereEvent) => void>();
export const onThere = (listen: (event: ThereEvent) => void): (() => void) => { heard.add(listen); return () => { heard.delete(listen); }; };

function settle(one: Waiting, event: ThereEvent): void {
  if (typeof event.error === 'string') one.reject(new Error(event.error)); else one.resolve(event.done ?? null);
}

export function hear(event: ThereEvent): void {
  if (event.kind === SWARM_LATER) {
    const id = String(event.id);
    const one = waiting.get(id);
    if (one) { waiting.delete(id); settle(one, event); } else early.set(id, event);
    return;
  }
  if (event.kind === 'closed') {
    for (const one of waiting.values()) one.reject(new Error(`The connection to ${host.name} ended.`));
    waiting.clear();
    early.clear();
  }
  for (const listen of [...heard]) listen(event);
}

export async function ask<T = unknown>(method: string, params: Params = {}): Promise<T> {
  try { return own(await host.call(method, params)) as T; } catch (failure) { throw new Error(said(failure)); }
}

const PART = SWARM_PART_BYTES / 2;
async function send(method: 'swarm.do' | 'swarm.call', what: Params, given: unknown[]): Promise<unknown> {
  let count = given.length;
  while (count && (given[count - 1] === undefined || given[count - 1] === null)) count -= 1;
  const args = given.slice(0, count);
  const text = JSON.stringify(args);
  let params: Params = { ...what, args };
  if (text.length > PART) {
    const id = crypto.randomUUID();
    for (let at = 0; at < text.length; at += PART) await ask('swarm.put', { id, text: text.slice(at, at + PART) });
    params = { ...what, put: id };
  }
  const answer = await ask<Params>(method, params);
  const later = answer?.[SWARM_LATER];
  if (typeof later !== 'string') return answer?.done ?? null;
  return new Promise((resolve, reject) => {
    const event = early.get(later);
    early.delete(later);
    if (event) settle({ resolve, reject }, event); else waiting.set(later, { resolve, reject });
  });
}

export const doThere = <T = unknown>(op: SwarmOp, ...args: unknown[]): Promise<T> => send('swarm.do', { op }, args) as Promise<T>;
export const callThere = <T = unknown>(name: SwarmCall, ...args: unknown[]): Promise<T> => send('swarm.call', { name }, args) as Promise<T>;
