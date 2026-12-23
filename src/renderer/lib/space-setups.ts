import { AGENT_CLIS } from '../../shared/agent-clis';
import { POWERSHELL_BUCKET } from './powershell';
import { CUSTOM_PREFIX } from './space-edit-plan';

export interface SpaceStart {
  draftId: string; name: string; folder: string; layout: number; allocation: Record<string, number>;
  commands: Array<{ id: string; command: string }>; permission: 'ask' | 'edits' | 'auto' | 'skip';
}
export interface SpaceSetups { start: (what: SpaceStart) => Promise<void>; openSaved: (draftId: string, savedId: string) => Promise<void> }

export const SHELLS_FROM_AFAR = 30;
const COMMANDS_MOST = 20;
const commandId = (id: string): boolean => id.startsWith(CUSTOM_PREFIX) && /^[A-Za-z0-9_-]{1,40}$/.test(id.slice(CUSTOM_PREFIX.length));

let setups: SpaceSetups | null = null;
export function offerSpaceSetups(own: SpaceSetups): () => void {
  setups = own;
  return () => { if (setups === own) setups = null; };
}
export function spaceSetups(): SpaceSetups {
  if (!setups) throw new Error('SpaleStudio is still starting there. Try again in a moment.');
  return setups;
}

export function askedCommands(value: unknown): Array<{ id: string; command: string }> {
  const rows = Array.isArray(value) ? value.slice(0, COMMANDS_MOST) : [];
  return rows.flatMap((row: { id?: unknown; command?: unknown }) => (typeof row?.id === 'string' && commandId(row.id) && typeof row.command === 'string' && row.command.trim()
    ? [{ id: row.id, command: row.command.trim().slice(0, 2000) }] : []));
}

export function askedShells(count: unknown, allocation: unknown, commands: ReadonlyArray<{ id: string }>): { layout: number; allocation: Record<string, number> } {
  if (typeof count !== 'number' || !Number.isInteger(count) || count < 1 || count > SHELLS_FROM_AFAR) throw new Error(`A SpaleSpace opened from another computer has 1 to ${SHELLS_FROM_AFAR} terminals.`);
  const known = new Set([...AGENT_CLIS.map((cli) => cli.id), POWERSHELL_BUCKET, ...commands.map((row) => row.id)]);
  const asked = allocation && typeof allocation === 'object' && !Array.isArray(allocation) ? Object.entries(allocation as Record<string, unknown>).filter(([, many]) => many !== 0) : [];
  let left = count;
  const own: Record<string, number> = {};
  for (const [bucket, many] of asked) {
    if (!known.has(bucket)) throw new Error('One of those agents is not known on this computer.');
    if (typeof many !== 'number' || !Number.isInteger(many) || many < 0 || many > left) throw new Error('There are more agents than terminals.');
    own[bucket] = many;
    left -= many;
  }
  return { layout: count, allocation: own };
}
