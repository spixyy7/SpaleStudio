import type { OtherSpace } from '../../shared/types';
import { spaceClosePrompt, swarmClosePrompt, type ClosePrompt } from '../components/layout/close-view';
import { useRemoteStudio } from '../stores/remote-studio-store';
import { useToastStore } from '../stores/toast-store';
import { forgetSpace, lookForOtherSpaces, spaceTitle, useOtherSpaces, versionFrom, type ShownComputer } from './other-spaces';
import { animateWorkspaceClose } from './workspace-close-motion';

type Place = Pick<ShownComputer, 'id' | 'name' | 'version'>;

export const CLOSES_SPACES_FROM = '1.8.109';
export const closesSpacesThere = (version: string | undefined): boolean => versionFrom(version, 1, 8, 109);
export const spaceThereKey = (computerId: string, spaceId: string): string => `there:${computerId}:${spaceId}`;

const titleOf = (computer: Place, space: OtherSpace) => (space.swarm ? space.name : spaceTitle(space, space.terminals.length, computer.version));
const reasonOf = (error: unknown) => String((error as Error)?.message ?? error);
const spacesNow = (computer: Place) => useOtherSpaces.getState().computers.find((one) => one.id === computer.id)?.spaces ?? [];

export function closeSpacePrompt(computer: Place, space: OtherSpace): ClosePrompt | null {
  const running = space.terminals.filter((id) => space.shells?.find((one) => one.id === id)?.state !== 'ended').length;
  const agents = space.shells?.filter((one) => one.cli && one.state !== 'ended').length ?? 0;
  const ask = space.swarm ? swarmClosePrompt(agents || running) : spaceClosePrompt(titleOf(computer, space), running, agents);
  return ask && { ...ask, title: space.swarm ? `Close swarm on ${computer.name}` : `Close SpaleSpace on ${computer.name}` };
}

async function endSpace(computer: Place, space: OtherSpace): Promise<void> {
  const key = spaceThereKey(computer.id, space.id);
  const page = useRemoteStudio.getState();
  const swarmShown = !!space.swarm && page.pick.kind === 'swarm' && page.pick.id === space.swarm;
  if (page.computer?.id === computer.id && (page.space?.id === space.id || swarmShown)) page.close();
  await animateWorkspaceClose(key, async () => {
    if (!window.spalestudio.remoteCall) throw new Error('This build cannot reach another SpaleStudio yet.');
    await window.spalestudio.remoteCall(computer.name, 'workspaces.close', { workspaceId: space.id });
    forgetSpace(computer.id, space.id);
  }, { entryKey: key, name: space.name });
}

export async function closeSpaceThere(computer: Place, spaceId: string): Promise<void> {
  const space = spacesNow(computer).find((one) => one.id === spaceId);
  if (!space) return;
  const ask = closeSpacePrompt(computer, space);
  if (ask && !(await window.spalestudio.showConfirmDialog(ask.title, ask.body, ask.confirmLabel))) return;
  try { await endSpace(computer, space); } catch (error) {
    useToastStore.getState().addToast('error', `${titleOf(computer, space)} on ${computer.name} stays open. ${reasonOf(error)}`);
    void lookForOtherSpaces(true);
  }
}

export async function closeEverySpaceThere(computer: Place, mine: { count: number; close: () => Promise<void> }): Promise<void> {
  const spaces = spacesNow(computer);
  const many = spaces.length + mine.count;
  if (!many || !(await window.spalestudio.showConfirmDialog(
    `Close all workspaces on ${computer.name}`,
    `Close ${many} open workspace${many === 1 ? '' : 's'} on ${computer.name} and stop their agents, terminals, and other processes? Saved workspaces and history are kept.`,
    'Close all',
  ))) return;
  const kept: string[] = [];
  for (const space of spaces) {
    try { await endSpace(computer, space); } catch (error) { kept.push(reasonOf(error)); }
  }
  await mine.close();
  if (!kept.length) return;
  useToastStore.getState().addToast('error', `${kept.length} of ${many} on ${computer.name} stay open. ${kept[0]}`);
  void lookForOtherSpaces(true);
}
