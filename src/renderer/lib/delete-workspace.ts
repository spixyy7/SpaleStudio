import { useEnhancedWorkspaceStore } from '../stores/enhanced-workspace-store';
import { useOpenWorkspacesStore } from '../stores/open-workspaces-store';

export const CLOSE_WORKSPACE_ROWS_EVENT = 'spalestudio:close-workspace-rows';

export interface CloseWorkspaceRowsRequest {
  workspaceId?: string;
  rowKey?: string;
  taken: boolean;
  done: (closed: boolean) => void;
}

const isOpen = (workspaceId: string) =>
  useOpenWorkspacesStore.getState().entries.some((entry) => entry.workspaceId === workspaceId);

function askSidebar(which: Pick<CloseWorkspaceRowsRequest, 'workspaceId' | 'rowKey'>): Promise<boolean> {
  return new Promise((resolve) => {
    const request: CloseWorkspaceRowsRequest = { ...which, taken: false, done: resolve };
    window.dispatchEvent(new CustomEvent<CloseWorkspaceRowsRequest>(CLOSE_WORKSPACE_ROWS_EVENT, { detail: request }));
    if (!request.taken) resolve(false);
  });
}

export function closeWorkspaceRows(workspaceId: string): Promise<boolean> {
  return isOpen(workspaceId) ? askSidebar({ workspaceId }) : Promise.resolve(true);
}

export const closeWorkspaceRow = (rowKey: string): Promise<boolean> => askSidebar({ rowKey });

export async function deleteSavedWorkspace(workspaceId: string): Promise<'deleted' | 'kept-open' | 'failed'> {
  if (!(await closeWorkspaceRows(workspaceId)) || isOpen(workspaceId)) return 'kept-open';
  return (await useEnhancedWorkspaceStore.getState().deleteWorkspace(workspaceId)) ? 'deleted' : 'failed';
}
