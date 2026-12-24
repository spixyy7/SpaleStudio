import React, { useMemo, useState } from 'react';
import { AppWindow, ChevronRight, Laptop, Maximize2, MessagesSquare, Monitor, MoreHorizontal, Plus, RefreshCw, Users, X } from 'lucide-react';
import type { OtherShell, OtherSpace } from '../../../shared/types';
import { keptComputer, lookForOtherSpaces, openThere, shownComputers, spaceTitle, useOtherSpaces, type ShownComputer } from '../../lib/other-spaces';
import { newSpaceOn } from '../../lib/space-on-computer';
import { CLOSES_SPACES_FROM, closeEverySpaceThere, closeSpaceThere, closesSpacesThere, spaceThereKey } from '../../lib/close-space-there';
import { useClosingWorkspacesStore } from '../../stores/closing-workspaces-store';
import type { MenuItem } from './Sidebar';
import { useSshComputers } from '../../stores/ssh-computers-store';
import { useRemoteStudio } from '../../stores/remote-studio-store';
import { KindMark } from './home-marks';
import { OpenMark, openMarkKind, type OpenItemKind } from './open-marks';
import './sidebar-computers.css';

const FOLDED = 'spalestudio.sidebar.foldedComputers';
function readFolded(): string[] {
  try { const kept = JSON.parse(localStorage.getItem(FOLDED) ?? '[]'); return Array.isArray(kept) ? kept.filter((one) => typeof one === 'string') : []; } catch { return []; }
}
export function useFolded(): [(id: string) => boolean, (id: string) => void] {
  const [folded, setFolded] = useState<string[]>(readFolded);
  return [(id) => folded.includes(id), (id) => setFolded(() => {
    const all = readFolded();
    const next = all.includes(id) ? all.filter((one) => one !== id) : [...all, id];
    try { localStorage.setItem(FOLDED, JSON.stringify(next)); } catch { /* it is only remembered for next time */ }
    return next;
  })];
}

/** This person's other computers, as the sidebar has them: the saved ones always, with what each answered. */
export function useComputersShown(on: boolean): ShownComputer[] {
  const saved = useSshComputers();
  const told = useOtherSpaces((s) => s.computers);
  const asked = useOtherSpaces((s) => s.asked);
  return useMemo(() => (on ? shownComputers(saved, told, asked) : []), [on, saved, told, asked]);
}

const SAYS: Record<ShownComputer['state'], string> = {
  on: 'Connected', asking: 'Asking…', off: 'Off or out of reach', quiet: 'SpaleStudio is closed there',
  old: 'Its SpaleStudio needs an update', none: 'No SpaleStudio there', refused: 'It refused the sign-in',
};
/** A computer a new SpaleSpace can be opened on: an ssh gets in, whatever its own SpaleStudio does. */
const takesSpaces = (computer: ShownComputer) => computer.state !== 'off' && computer.state !== 'refused' && computer.state !== 'asking';

/** The icon of a computer, with a dot that says whether it is there. */
export const ComputerMark: React.FC<{ state?: ShownComputer['state']; size?: number }> = ({ state, size = 15 }) => (
  <span className="sb-pc-mark" data-state={state ?? 'here'} aria-hidden="true">
    {state ? <Monitor size={size} strokeWidth={1.9} /> : <Laptop size={size} strokeWidth={1.9} />}
    {state && <i />}
  </span>
);

/** Over the SpaleSpaces of this computer, once there are others beside them. */
export const ThisComputer: React.FC<{ count: number }> = ({ count }) => (
  <div className="sb-computer is-here" role="presentation">
    <ComputerMark />
    <span className="sb-computer-txt"><span className="sb-computer-name">This computer</span></span>
    {count > 0 && <span className="sb-computer-said">{count}</span>}
  </div>
);

/** On a SpaleSpace of this computer whose terminals are all on another one over ssh. */
export const RunsOn: React.FC<{ computer: string }> = ({ computer }) => (
  <span className="sb-runs-on" title={`Its terminals are on ${computer}, over ssh`}>
    <Monitor size={10} strokeWidth={2} aria-hidden="true" />
    <span>{computer}</span>
  </span>
);

const MOST_LOGOS = 3;
/** What runs in a folded SpaleSpace: the logo of each agent, with how many of it. */
export const Crew: React.FC<{ kinds: readonly OpenItemKind[]; title?: string }> = ({ kinds, title }) => {
  const many = new Map<OpenItemKind, number>();
  for (const kind of kinds) many.set(kind, (many.get(kind) ?? 0) + 1);
  const all = [...many].sort((a, b) => Number(a[0] === 'terminal') - Number(b[0] === 'terminal'));
  const rest = all.slice(MOST_LOGOS).reduce((sum, [, n]) => sum + n, 0);
  return (
    <span className="sb-inside" title={title}>
      {all.slice(0, MOST_LOGOS).map(([kind, n]) => <span key={kind} className="sb-inside-one"><OpenMark kind={kind} size={13} />{n > 1 && <b>{n}</b>}</span>)}
      {rest > 0 && <b>+{rest}</b>}
    </span>
  );
};

const shellsOf = (space: OtherSpace): OtherShell[] => space.shells ?? space.terminals.map((id) => ({ id, name: 'Terminal', cli: null, state: null }));
const counted = (n: number) => (n === 1 ? '1 terminal' : `${n} terminals`);
const DOING: Record<string, { dot: string; word: string }> = { working: { dot: 'running', word: 'Working' }, asking: { dot: 'asking', word: 'Waiting for you' }, ended: { dot: 'stopped', word: 'Ended' } };

type OpenMenu = (key: string, at: { x: number; y: number }, items: MenuItem[]) => void;
const under = (anchor: HTMLElement) => { const box = anchor.getBoundingClientRect(); return { x: box.left, y: box.bottom + 4 }; };
const tooOldToClose = (computer: ShownComputer) => (closesSpacesThere(computer.version) ? undefined : `Needs SpaleStudio ${CLOSES_SPACES_FROM} on ${computer.name}`);

const SpaceThere: React.FC<{ computer: ShownComputer; space: OtherSpace; accent: string; open: boolean; onFold: () => void; menuFor: string | null; onMenu: OpenMenu }> = ({ computer, space, accent, open, onFold, menuFor, onMenu }) => {
  const shown = useRemoteStudio((s) => s.computer?.id === computer.id && s.space?.id === space.id);
  const pick = useRemoteStudio((s) => s.pick);
  const shells = shellsOf(space);
  const show = () => void openThere(computer, space);
  const title = space.swarm ? space.name : spaceTitle(space, shells.length, computer.version);
  const key = spaceThereKey(computer.id, space.id);
  const openMenu = (at: { x: number; y: number }) => onMenu(key, at, [
    { id: 'open', label: 'Open', icon: <Maximize2 size={13} />, onSelect: show },
    { id: 'close', label: 'Close', icon: <X size={13} />, offBecause: tooOldToClose(computer), onSelect: () => { void closeSpaceThere(computer, space.id); } },
  ]);
  return (
    <div className="sb-entry" data-sidebar-workspace={key} style={{ ['--ws-accent' as string]: accent } as React.CSSProperties}>
      <div role="listitem" className={`sb-row sb-elsewhere${shown ? ' is-active' : ''}${menuFor === key ? ' has-menu' : ''}`} tabIndex={0} aria-current={shown ? 'true' : undefined}
        title={`${title}\nOpen on ${computer.name} · ${counted(shells.length)}`} onClick={show}
        onContextMenu={(e) => { e.preventDefault(); openMenu({ x: e.clientX, y: e.clientY }); }}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); show(); }
          else if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) { e.preventDefault(); openMenu(under(e.currentTarget)); }
        }}>
        <span className="sb-row-icon" aria-hidden="true"><KindMark kind={space.swarm ? 'swarm' : 'space'} size={15} /></span>
        <span className="sb-row-label">{title}</span>
        {!open && shells.length > 0 && <Crew kinds={shells.map((one) => openMarkKind(one.cli))} title={counted(shells.length)} />}
        {open && shells.length > 1 && <span className="sb-badge sb-badge--count" title={counted(shells.length)}>{shells.length}</span>}
        {shells.length > 0 && (
          <button type="button" className={`sb-row-chev${open ? ' is-open' : ''}`} tabIndex={-1} aria-expanded={open}
            aria-label={open ? `Hide what is open in ${space.name}` : `Show what is open in ${space.name}`} title={open ? 'Hide contents' : 'Show contents'}
            onClick={(e) => { e.stopPropagation(); onFold(); }}><ChevronRight size={13} strokeWidth={1.8} aria-hidden="true" /></button>
        )}
        <button type="button" className="sb-row-more" tabIndex={-1} aria-label={`${title} actions`} aria-haspopup="menu" aria-expanded={menuFor === key} title="Actions"
          onClick={(e) => { e.stopPropagation(); openMenu(under(e.currentTarget)); }}><MoreHorizontal size={13} /></button>
      </div>
      {open && shells.length > 0 && (
        <div className="sb-sub" role="list" aria-label={`Open in ${space.name}`}>
          {shells.map((shell) => {
            const doing = shell.state ? DOING[shell.state] : undefined;
            const focused = shown && pick.kind === 'terminals' && pick.id === shell.id;
            return (
              <div key={shell.id} className="sb-sub-row" role="listitem">
                <button type="button" className={`sb-sub-item${focused ? ' is-focused' : ''}`} title={[shell.name, doing?.word, `On ${computer.name}`].filter(Boolean).join('\n')}
                  onClick={() => void openThere(computer, space, { kind: 'terminals', id: shell.id })}>
                  <span className="sb-sub-mark" aria-hidden="true"><OpenMark kind={openMarkKind(shell.cli)} size={14} /></span>
                  <span className="sb-sub-label">{shell.name || 'Terminal'}</span>
                  {doing && <span className="sb-sub-state" data-state={doing.dot} aria-label={doing.word} role="img" />}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const OtherComputers: React.FC<{
  computers: readonly ShownComputer[];
  collapsed: boolean;
  /** The colours SpaleSpaces get in turn, as the ones of this computer do. */
  accents: readonly string[];
  /** The rows of the SpaleSpaces made here whose terminals all run on that computer, by its name. */
  mine: ReadonlyMap<string, React.ReactNode[]>;
  mineOn: (computer: string) => { count: number; close: () => Promise<void> };
  menuFor: string | null;
  onMenu: OpenMenu;
  onTip: (target: HTMLElement, name: string, detail: string | null) => void;
  onTipGone: () => void;
}> = ({ computers: known, collapsed, accents, mine, mineOn, menuFor, onMenu, onTip, onTipGone }) => {
  const leaving = useClosingWorkspacesStore((s) => s.names);
  const computers = known.map((one) => ({ ...one, spaces: one.spaces.filter((space) => !(spaceThereKey(one.id, space.id) in leaving)) }));
  const looking = useOtherSpaces((s) => s.looking);
  const onPage = useRemoteStudio((s) => s.computer?.id);
  const spaceOnPage = useRemoteStudio((s) => s.space?.id);
  const [isFolded, fold] = useFolded();
  const makeSpace = async (computer: ShownComputer) => { const saved = await keptComputer(computer); if (saved) { if (isFolded(computer.id)) fold(computer.id); useRemoteStudio.getState().close(); newSpaceOn(saved.id); } };
  const itemsOf = (computer: ShownComputer): MenuItem[] => {
    const own = mineOn(computer.name);
    const pages: MenuItem[] = computer.state !== 'on' ? [] : [
      { id: 'swarms', label: 'Swarms', icon: <Users size={13} />, onSelect: () => void openThere(computer, null, { kind: 'swarm' }) },
      { id: 'chats', label: 'Chats', icon: <MessagesSquare size={13} />, onSelect: () => void openThere(computer, null, { kind: 'chat' }) },
      { id: 'programs', label: 'Programs', icon: <AppWindow size={13} />, onSelect: () => void openThere(computer, null, { kind: 'desk', what: 'programs' }) },
      { id: 'screen', label: 'Screen', icon: <Monitor size={13} />, onSelect: () => void openThere(computer, null, { kind: 'desk', what: 'screen' }) },
    ];
    if (computer.spaces.length + own.count === 0) return pages;
    return [...pages, { id: 'close-all', label: 'Close all workspaces', icon: <X size={13} />, danger: true, separator: pages.length > 0,
      offBecause: computer.spaces.length ? tooOldToClose(computer) : undefined, onSelect: () => { void closeEverySpaceThere(computer, own); } }];
  };
  const menuKey = (computer: ShownComputer) => `computer:${computer.id}`;
  const menuOf = (computer: ShownComputer, at: { x: number; y: number }) => { const items = itemsOf(computer); if (items.length) onMenu(menuKey(computer), at, items); };

  if (collapsed) {
    return (
      <>
        {computers.map((computer) => {
          const said = computer.state !== 'on' ? SAYS[computer.state] : computer.spaces.map((space) => space.name).join(', ') || 'No SpaleSpace open';
          const tip = (e: React.SyntheticEvent<HTMLElement>) => onTip(e.currentTarget, computer.name, said);
          return (
            <button key={computer.id} type="button" className={`sb-computer-tile${onPage === computer.id ? ' is-on' : ''}`} data-state={computer.state} aria-label={`${computer.name}: ${said}`}
              onContextMenu={(e) => { e.preventDefault(); menuOf(computer, { x: e.clientX, y: e.clientY }); }}
              onClick={() => (computer.state === 'on' ? void openThere(computer) : void lookForOtherSpaces(true))} onMouseEnter={tip} onMouseLeave={onTipGone} onFocus={tip} onBlur={onTipGone}>
              <ComputerMark state={computer.state} size={16} />
              {computer.spaces.length > 0 && <span className="sb-computer-count">{computer.spaces.length}</span>}
            </button>
          );
        })}
      </>
    );
  }

  return (
    <>
      {computers.map((computer) => {
        const rows = mine.get(computer.name) ?? [];
        const many = computer.spaces.length + rows.length;
        const open = !isFolded(computer.id);
        const on = computer.state === 'on';
        return (
          <div key={computer.id} className="sb-computer-group" role="group" aria-label={`SpaleSpaces on ${computer.name}`}>
            <div className={`sb-computer is-other${open && many > 0 ? ' is-open' : ''}${onPage === computer.id && !(open && computer.spaces.some((space) => space.id === spaceOnPage)) ? ' is-shown' : ''}${menuFor === menuKey(computer) ? ' has-menu' : ''}`} data-state={computer.state}
              onContextMenu={(e) => { e.preventDefault(); menuOf(computer, { x: e.clientX, y: e.clientY }); }}>
              <button type="button" className="sb-computer-fold" aria-expanded={many > 0 ? open : undefined} disabled={many === 0} onClick={() => fold(computer.id)}
                title={many === 0 ? undefined : open ? `Hide the SpaleSpaces on ${computer.name}` : `Show the SpaleSpaces on ${computer.name}`}>
                <ComputerMark state={computer.state} />
                <span className="sb-computer-txt">
                  <span className="sb-computer-name">{computer.name}</span>
                  <span className="sb-computer-state">{on && many === 0 ? 'Nothing open' : SAYS[computer.state]}</span>
                </span>
                {!open && many > 0 && <span className="sb-computer-said">{many}</span>}
              </button>
              <span className="sb-computer-acts">
                {on && (
                  <button type="button" className="sb-head-btn sb-computer-act" title={`Open ${computer.name}: all its terminals`} aria-label={`Open ${computer.name}`}
                    onClick={() => void openThere(computer)}><Maximize2 size={12} strokeWidth={2} /></button>
                )}
                {!on && computer.state !== 'asking' && (
                  <button type="button" className="sb-head-btn sb-computer-act" title="Ask again" aria-label={`Ask ${computer.name} again`} disabled={looking}
                    onClick={() => void lookForOtherSpaces(true)}><RefreshCw size={12} strokeWidth={2} className={looking ? 'is-turning' : undefined} /></button>
                )}
                {itemsOf(computer).length > 0 && (
                  <button type="button" className="sb-head-btn sb-computer-act" title={`More on ${computer.name}`} aria-label={`${computer.name} actions`}
                    aria-haspopup="menu" aria-expanded={menuFor === menuKey(computer)}
                    onClick={(e) => menuOf(computer, under(e.currentTarget))}><MoreHorizontal size={13} /></button>
                )}
                {takesSpaces(computer) && (
                  <button type="button" className="sb-head-btn sb-computer-act is-add" title={`New SpaleSpace on ${computer.name}`} aria-label={`New SpaleSpace on ${computer.name}`}
                    onClick={() => void makeSpace(computer)}><Plus size={14} /></button>
                )}
              </span>
            </div>
            {open && rows}
            {open && computer.spaces.map((space, index) => {
              const key = `${computer.id} ${space.id}`;
              return <SpaceThere key={space.id} computer={computer} space={space} accent={accents[(rows.length + index + 1) % accents.length]} open={!isFolded(key)} onFold={() => fold(key)} menuFor={menuFor} onMenu={onMenu} />;
            })}
          </div>
        );
      })}
    </>
  );
};
