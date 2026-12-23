import { SPACE_SETUP_STEPS } from '../../lib/workspace-wizard-steps';
import { SetupOpeningHeader } from '../common/SetupOpeningHeader';
import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { RecentWorkspace } from '../../../shared/types';
import { useEnhancedWorkspaceStore } from '../../stores/enhanced-workspace-store';
import { deleteSavedWorkspace } from '../../lib/delete-workspace';
import { useToastStore } from '../../stores/toast-store';
import { useTerminalStore } from '../../stores/terminal-store';
import { SavedList, SavedListRow } from '../common/SavedList';
import { useSavedListStyles } from '../common/saved-list-styles';
import { KindMark } from '../layout/home-marks';
import { ago } from '../swarm/swarm-ui';
import { useSwarmStyles } from '../swarm/swarm-styles';
import { useSpaceChooserStyles } from './space-chooser-styles';


interface SpaceChooserProps {
  onNew: () => void;
  onOpen: (workspaceId: string) => void;
  onBack?: () => void;
}

const AHEAD = SPACE_SETUP_STEPS.slice(1);

const HUE_NEW = 158;
const HUE_SAVED = 268;

const NewMark: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 5.5 L12 18.5" />
    <path d="M5.5 12 L18.5 12" />
  </svg>
);

function openedAt(w: SavedSpace): number {
  const t = Date.parse(w.lastOpened);
  return Number.isFinite(t) ? t : 0;
}

function useShellCounts(): Map<string, number> {
  const [counts, setCounts] = useState<Map<string, number>>(new Map());
  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const rows = await window.spalestudio.workspacePresets();
        if (live) setCounts(new Map(rows.map((r) => [r.id, r.terminals])));
      } catch { }
    })();
    return () => { live = false; };
  }, []);
  return counts;
}

const SavedRow: React.FC<{
  workspace: SavedSpace;
  shells: number | undefined;
  onScreen: boolean;
  busy: boolean;
  disabled: boolean;
  onOpen: () => void;
  onDelete?: () => void;
}> = ({ workspace, shells, onScreen, busy, disabled, onOpen, onDelete }) => (
  <SavedListRow
    mark={<KindMark kind="space" size={17} />}
    name={workspace.name}
    state={onScreen ? 'running' : 'idle'}
    stateLabel={onScreen ? 'already open' : 'saved'}
    tag={onScreen ? 'open' : undefined}
    when={ago(openedAt(workspace))}
    line={onScreen
      ? 'This SpaleSpace is already open'
      : shells === undefined
        ? 'Its layout, terminals and open files'
        : `${shells} ${shells === 1 ? 'shell' : 'shells'}, with its open files`}
    lineEmpty={!onScreen && shells === undefined}
    meta={
      <>
        {workspace.pinned && <span>pinned</span>}
        {workspace.projectName && <span>{workspace.projectName}</span>}
      </>
    }
    busy={busy}
    openLabel={onScreen ? 'Go to it' : 'Open'}
    openTitle={onScreen ? `${workspace.name} is already open — go to it` : `Open ${workspace.name}`}
    openDisabled={disabled}
    onOpen={onOpen}
    onDelete={onDelete}
    deleteTitle={`Delete ${workspace.name}`}
  />
);

export type SavedSpace = Pick<RecentWorkspace, 'id' | 'name' | 'lastOpened' | 'pinned' | 'projectName'>;

export const SpaceChooserView: React.FC<{
  saved: readonly SavedSpace[]; shellCounts: ReadonlyMap<string, number>; openIds: ReadonlySet<string>; elsewhere: number; busy: string | null;
  there?: { name: string; held: string | null; error: string | null; opening: string | null };
  onNew: () => void; onOpen: (id: string) => void; onDelete?: (workspace: SavedSpace) => void; onBack?: () => void;
}> = ({ saved, shellCounts, openIds, elsewhere, busy, there, onNew, onOpen, onDelete, onBack }) => {
  useSwarmStyles();
  useSavedListStyles();
  useSpaceChooserStyles();
  const records = useMemo(() => [...saved].sort((a, b) => openedAt(b) - openedAt(a)), [saved]);
  const held = !!there && (!!there.held || !!there.opening);
  const [listOpen, setListOpen] = useState(true);
  const listId = useId();
  const listRef = useRef<HTMLElement>(null);
  const disclosureRef = useRef<HTMLButtonElement>(null);
  const revealSaved = () => {
    setListOpen(true);
    requestAnimationFrame(() => {
      disclosureRef.current?.focus({ preventScroll: true });
      listRef.current?.scrollIntoView({ block: 'nearest' });
    });
  };

  return (
    <div className="ssw-root spc-in">
      <div className="ssw-scroll">
        <div className="ssw-col ssp-col">
          <SetupOpeningHeader onBack={onBack}>
          <div className="ssw-steps ssp-steps" role="group" aria-label="SpaleSpace setup steps">
            <span className="ssw-step is-on" aria-current="step">
              <span className="ssw-step-n">1</span>Start
            </span>
            {AHEAD.map((label, i) => (
              <React.Fragment key={label}>
                <span className="ssw-step-line" />
                <span className="ssw-step">
                  <span className="ssw-step-n">{i + 2}</span>{label}
                </span>
              </React.Fragment>
            ))}
          </div>
          </SetupOpeningHeader>

          <div className="ssw-page">
            <header className="ssw-hero">
              <span className="ssw-hero-mark"><KindMark kind="space" size={26} /></span>
              <h2>Open <em>SpaleSpace</em></h2>
              <p>Pick how you want to start. Nothing opens or runs until you choose.</p>
              {there && <p className="ssp-there">{there.held ?? `It runs on ${there.name}, in the SpaleStudio there. You see it here as it works.`}</p>}
              {there?.opening && <p className="ssp-there" role="status">{there.opening}</p>}
              {there?.error && <p className="ssp-there is-bad" role="alert">{there.error}</p>}
            </header>

<div className="ssp-cards">
                  <button
                    type="button"
                    className="ssp-card"
                    style={{ '--card-hue': HUE_NEW } as React.CSSProperties}
                    onClick={onNew}
                    disabled={held}
                    aria-label="New SpaleSpace"
                  >
                    <span className="ssp-card-edge" aria-hidden />
                    <span className="ssp-card-top">
                      <span className="ssp-card-mark"><NewMark size={19} /></span>
                    </span>
                    <span className="ssp-card-id">
                      <b>New SpaleSpace</b>
                      <span className="ssp-card-desc">Name it, pick the layout, put a CLI in the shells you want. Nothing starts until the last step.</span>
                    </span>
                    <span className="ssp-card-go">Continue<ChevronRight size={13} /></span>
                  </button>

                  {records.length > 0 ? (
                    <button
                      type="button"
                      className="ssp-card"
                      style={{ '--card-hue': HUE_SAVED } as React.CSSProperties}
                      onClick={revealSaved}
                      aria-label={`Saved SpaleSpaces — ${records.length} saved`}
                    >
                      <span className="ssp-card-edge" aria-hidden />
                      <span className="ssp-card-top">
                        <span className="ssp-card-mark"><KindMark kind="space" size={19} /></span>
                        <span className="ssp-badge">{records.length} saved</span>
                      </span>
                      <span className="ssp-card-id">
                        <b>Saved SpaleSpaces</b>
                        <span className="ssp-card-desc">
                          {there
                            ? `Everything launched on ${there.name}. Opening one brings its shells and files back there.`
                            : elsewhere < records.length
                            ? elsewhere === 0
                              ? 'The only one saved is the one already on screen. It is listed here with what it holds, and this is where it is deleted from.'
                              : `${elsewhere} other than the one on screen. Opening one keeps your other SpaleSpaces running separately.`
                            : 'Everything you have launched, under the name you gave it. Opening one brings its shells and files back.'}
                        </span>
                      </span>
                      <span className="ssp-card-go">Open a saved SpaleSpace<ChevronRight size={13} /></span>
                    </button>
                  ) : (
                    <div className="ssp-card is-quiet" style={{ '--card-hue': HUE_SAVED } as React.CSSProperties}>
                      <span className="ssp-card-edge" aria-hidden />
                      <span className="ssp-card-top">
                        <span className="ssp-card-mark"><KindMark kind="space" size={19} /></span>
                      </span>
                      <span className="ssp-card-id">
                        <b>Saved SpaleSpaces</b>
                        <span className="ssp-card-desc">A SpaleSpace is saved the moment it launches, under the name you gave it, and lives here until you delete it.</span>
                      </span>
                      <span className="ssp-card-go is-off">Nothing saved yet</span>
                    </div>
                  )}
                </div>

                {records.length > 0 && (
                  <section className="ssp-saved-swarms" ref={listRef} aria-label="Saved SpaleSpaces">
                    <button
                      type="button"
                      className="ssp-saved-toggle"
                      ref={disclosureRef}
                      aria-expanded={listOpen}
                      aria-controls={listId}
                      onClick={() => setListOpen(open => !open)}
                    >
                      <span>Saved history <small>{records.length}</small></span>
                      <span className="ssp-saved-disclosure">{listOpen ? 'Close' : 'Open'}<ChevronDown size={14} aria-hidden /></span>
                    </button>
                    <div id={listId} hidden={!listOpen} className="ssp-saved-body">
                      <SavedList label="Saved SpaleSpaces" empty="No SpaleSpaces saved yet.">
                        {records.map((w) => (
                          <SavedRow
                            key={w.id}
                            workspace={w}
                            shells={shellCounts.get(w.id)}
                            onScreen={openIds.has(w.id)}
                            busy={busy === w.id}
                            onOpen={() => onOpen(w.id)}
                            disabled={held}
                            onDelete={onDelete ? () => onDelete(w) : undefined}
                          />
                        ))}
                      </SavedList>
                    </div>
                  </section>
                )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const SpaceChooser: React.FC<SpaceChooserProps> = ({ onNew, onOpen, onBack }) => {
  const workspaces = useEnhancedWorkspaceStore((s) => s.workspaceList);
  const currentWorkspaceId = useEnhancedWorkspaceStore((s) => s.currentWorkspaceId);
  const sessions = useTerminalStore(s => s.sessions);
  const openIds = useMemo(() => new Set(sessions.flatMap(s =>
    !s.chatOwned && (!s.background || s.workspaceParked) && s.workspaceId ? [s.workspaceId] : [])), [sessions]);
  const loadWorkspaceList = useEnhancedWorkspaceStore((s) => s.loadWorkspaceList);
  const shellCounts = useShellCounts();
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => { void loadWorkspaceList(); }, [loadWorkspaceList]);

  const elsewhere = useMemo(
    () => workspaces.filter((w) => w.id !== currentWorkspaceId).length,
    [workspaces, currentWorkspaceId],
  );

  const remove = useCallback(async (w: SavedSpace) => {
    if (busy) return;
    const open = openIds.has(w.id);
    const ok = await window.spalestudio.showConfirmDialog(
      'Delete workspace',
      `Delete the saved workspace "${w.name}"? Its saved layout, terminals and open files are removed.${open ? ' It is open, so it closes and its terminals end.' : ''} This cannot be undone.`,
      'Delete',
    );
    if (!ok) return;
    setBusy(w.id);
    try {
      const result = await deleteSavedWorkspace(w.id);
      if (result !== 'kept-open') {
        useToastStore.getState().addToast(
          result === 'deleted' ? 'info' : 'error',
          result === 'deleted' ? `Deleted workspace "${w.name}".` : `Could not delete workspace "${w.name}".`,
        );
      }
    } finally {
      setBusy(null);
    }
  }, [busy, openIds]);

  return (
    <SpaceChooserView saved={workspaces} shellCounts={shellCounts} openIds={openIds} elsewhere={elsewhere} busy={busy}
      onNew={onNew} onOpen={onOpen} onDelete={(w) => { void remove(w); }} onBack={onBack} />
  );
};

export default SpaceChooser;
