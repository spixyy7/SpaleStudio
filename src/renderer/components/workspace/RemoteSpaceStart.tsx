import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { SshComputer } from '../../lib/ssh-computers';
import { startsSpacesThere } from '../../lib/other-spaces';
import { foldersOn, foldersUsedOn, rememberFolderOn } from '../../lib/space-on-computer';
import { rememberSkipPermissions, rememberSpaceApproval, rememberedSkipPermissions, rememberedSpaceApproval } from '../../lib/skip-permissions-memory';
import { entityNameError, freeEntityName } from '../../../shared/entity-names';
import { pickFolder } from '../common/FolderPicker';
import { isCustomBucket } from './AgentAllocator';
import { FRESH_CUSTOM } from './seed-shells';
import { SpaceChooserView, type SavedSpace } from './SpaceChooser';
import { WorkspaceEditor } from './WorkspaceEditor';
import { reason, type Call } from './RemoteTiles';

interface SavedThere extends SavedSpace { terminals: number | null; open: boolean }

async function savedThere(call: Call, full: boolean): Promise<SavedThere[]> {
  if (full) return ((await call('workspaces.saved')) as { saved?: SavedThere[] }).saved ?? [];
  const [listed, presets] = await Promise.all([
    call('bridge.workspaceList') as Promise<SavedSpace[]>,
    (call('bridge.workspacePresets') as Promise<Array<{ id: string; terminals: number }>>).catch(() => []),
  ]);
  const shells = new Map((presets ?? []).map((one) => [one.id, one.terminals]));
  return (listed ?? []).map((one) => ({ ...one, terminals: shells.get(one.id) ?? null, open: false }));
}

export const RemoteSpaceStart: React.FC<{
  computer: SshComputer; spaceId: string; version: string | undefined; ready: boolean; call: Call;
  onStarted: (spaceId: string, name: string) => void;
}> = ({ computer, spaceId, version, ready, call, onStarted }) => {
  const full = startsSpacesThere(version);
  const [saved, setSaved] = useState<SavedThere[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const [making, setMaking] = useState(false);

  useEffect(() => {
    if (!ready) return undefined;
    let live = true;
    savedThere(call, full).then((list) => { if (live) setSaved(list); }, (failure) => { if (live) setError(reason(failure)); });
    return () => { live = false; };
  }, [call, full, ready, spaceId]);

  const shells = useMemo(() => new Map(saved.flatMap((one) => (one.terminals === null ? [] : [[one.id, one.terminals] as const]))), [saved]);
  const open = useMemo(() => new Set(saved.flatMap((one) => (one.open ? [one.id] : []))), [saved]);

  const openSaved = useCallback(async (savedId: string) => {
    const name = saved.find((one) => one.id === savedId)?.name ?? 'SpaleSpace';
    setError(null);
    setOpening(savedId);
    try {
      const { workspaceId } = await call('workspaces.openSaved', { workspaceId: spaceId, savedId }) as { workspaceId: string };
      onStarted(workspaceId, name);
    } catch (failure) { setError(reason(failure)); } finally { setOpening(null); }
  }, [call, spaceId, saved, onStarted]);

  return (
    <>
      <SpaceChooserView saved={saved} shellCounts={shells} openIds={open} elsewhere={saved.length} busy={opening}
        there={{
          name: computer.name, error,
          held: !ready ? `Reaching ${computer.name}…` : full ? null : `Update SpaleStudio on ${computer.name} to start it from here. Started there, it shows here at once.`,
          opening: opening ? `Opening it on ${computer.name}…` : null,
        }}
        onNew={() => { setError(null); setMaking(true); }} onOpen={(id) => { void openSaved(id); }} />
      {making && <NewSpaceThere computer={computer} spaceId={spaceId} taken={saved} call={call} onCancel={() => setMaking(false)}
        onStarted={(name) => { setMaking(false); onStarted(spaceId, name); }} />}
    </>
  );
};

const NewSpaceThere: React.FC<{
  computer: SshComputer; spaceId: string; taken: readonly SavedThere[]; call: Call; onCancel: () => void; onStarted: (name: string) => void;
}> = ({ computer, spaceId, taken, call, onCancel, onStarted }) => {
  const [name, setName] = useState('');
  const [folder, setFolder] = useState(() => foldersUsedOn(computer.id).find((one) => one !== '~') ?? '');
  const [layout, setLayout] = useState(1);
  const [allocation, setAllocation] = useState<Record<string, number>>({});
  const [commands, setCommands] = useState(FRESH_CUSTOM);
  const [skip, setSkip] = useState(() => rememberedSkipPermissions('space'));
  const [approval, setApproval] = useState(() => rememberedSpaceApproval());
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const nameError = entityNameError('space', taken, name);

  const changeLayout = (count: number) => {
    setLayout(count);
    setAllocation((was) => {
      let left = count;
      return Object.fromEntries(Object.entries(was).flatMap(([bucket, many]) => {
        const kept = Math.min(many, left);
        left -= Math.max(0, kept);
        return kept > 0 ? [[bucket, kept] as const] : [];
      }));
    });
  };

  const start = async () => {
    setError(null);
    setProgress(`Starting it on ${computer.name}…`);
    try {
      const rows = commands.filter((row) => row.command.trim());
      const used = Object.entries(allocation).filter(([bucket, count]) => count > 0 && (!isCustomBucket(bucket) || rows.some((row) => row.id === bucket)));
      await call('workspaces.start', {
        workspaceId: spaceId, name: name.trim(), count: layout, allocation: Object.fromEntries(used), permission: skip ? 'skip' : approval,
        commands: rows.map(({ id, command }) => ({ id, command })), ...(folder ? { cwd: folder } : {}),
      });
      if (folder) rememberFolderOn(computer.id, folder);
      onStarted(name.trim() || 'SpaleSpace');
    } catch (failure) { setError(reason(failure)); setProgress(null); }
  };

  return (
    <WorkspaceEditor
      creating there={computer} openThere={{ full: true }}
      name={name} onNameChange={setName} nameError={nameError} nameSuggestion={nameError ? freeEntityName(taken, name, null, 'SpaleSpace') : null}
      folder={folder}
      onChangeFolder={() => { void pickFolder({ title: `Folder on ${computer.name}`, startIn: folder || null, there: foldersOn(computer) }).then((picked) => { if (picked) setFolder(picked); }); }}
      layout={layout} onLayoutChange={changeLayout}
      allocation={allocation} onAllocationChange={setAllocation}
      customCommands={commands} onCustomCommandsChange={setCommands}
      live={[]}
      skipPermissions={skip} onSkipPermissionsChange={(on) => { rememberSkipPermissions('space', on); setSkip(on); }}
      approval={approval} onApprovalChange={(value) => { rememberSpaceApproval(value); setApproval(value); }}
      agentView="terminal" onAgentViewChange={() => undefined}
      progress={progress} error={error}
      onApply={() => { void start(); }} onCancel={onCancel}
    />
  );
};
