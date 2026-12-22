import type * as Real from '../../lib/swarm/role-requests';
import { run } from './controller';

const NONE: Awaited<ReturnType<typeof Real.workflowCapabilities>> = { schema: 1, roles: false, taskOwnerBundles: false };
export const workflowCapabilities: typeof Real.workflowCapabilities = async () => {
  try { return await run('workflowCapabilities'); } catch { return NONE; }
};
export const listWorkflowRequests: typeof Real.listWorkflowRequests = (...args) => run('listWorkflowRequests', ...args);
export const approveWorkflowPlan: typeof Real.approveWorkflowPlan = (...args) => run('approveWorkflowPlan', ...args);
export const denyWorkflowRequest: typeof Real.denyWorkflowRequest = (...args) => run('denyWorkflowRequest', ...args);
export const applyAuthorizedWorkflowRequest: typeof Real.applyAuthorizedWorkflowRequest = (...args) => run('applyAuthorizedWorkflowRequest', ...args);
