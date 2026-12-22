import type { PermissionNotification } from '../../lib/permission-consent';
import { swarmAgentForSession } from '../../lib/permission-context';
import { useNotificationStore } from '../../stores/notification-store';
import { SWARM_SELECT_AGENT_EVENT } from '../../stores/swarm-store';
import { isNegativeOption, pickOneTimeOption } from '../../../shared/agent-prompt';
import { run } from './controller';

export type { PermissionNotification } from '../../lib/permission-consent';
type Answer = 'sent' | 'stale' | 'failed';

export async function answerPromptOption(notice: PermissionNotification, index: number): Promise<Answer> {
  if (!notice.promptId || !notice.prompt?.options[index]) return 'stale';
  try {
    const done = await run<Answer>('answerPrompt', notice.id, notice.promptId, index);
    if (done === 'sent' && notice.sessionId) useNotificationStore.getState().clearPrompts(notice.sessionId, notice.promptId);
    return done;
  } catch { return 'failed'; }
}

export function answerPermission(notice: PermissionNotification, action: 'accept' | 'decline'): Promise<Answer> {
  const options = notice.prompt?.options ?? [];
  const chosen = !notice.prompt ? undefined : action === 'accept' ? pickOneTimeOption(notice.prompt) : options.find(isNegativeOption);
  return chosen ? answerPromptOption(notice, options.indexOf(chosen)) : Promise.resolve('stale');
}

export function showPermissionTerminal(notice: PermissionNotification): void {
  const owned = notice.sessionId ? swarmAgentForSession(notice.sessionId) : undefined;
  if (owned) window.dispatchEvent(new CustomEvent(SWARM_SELECT_AGENT_EVENT, { detail: { workspaceId: owned.swarm.workspaceId, agentId: owned.agent.id, terminal: true } }));
}
