import type { WorkflowResult } from '../../../shared/types';
import { run } from './controller';

export const acquireWorkflowRuntime = (): (() => void) => () => undefined;
export const reconcileWorkflowRequest = (id: string): Promise<WorkflowResult> => run<WorkflowResult>('reconcileWorkflowRequest', id);
