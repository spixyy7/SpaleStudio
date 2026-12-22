import type * as Real from '../../lib/browser/open-url';
import { host } from '../link';

export { urlsToOpen } from '../../lib/browser/url-intent';
export type { BrowserTarget } from '../../lib/browser/open-url';

export const browserTarget: typeof Real.browserTarget = () => 'app';
export const openUrl: typeof Real.openUrl = (raw) => host.openUrl(raw);
export const openInAppBrowser: typeof Real.openInAppBrowser = (url) => host.openUrl(url);
export const registerAgentSessionSource: typeof Real.registerAgentSessionSource = () => () => undefined;
export const openAgentBrowser: typeof Real.openAgentBrowser = (_session, url) => { host.openUrl(url); return true; };
export const installAgentUrlWatcher: typeof Real.installAgentUrlWatcher = () => undefined;
export const forgetOpened: typeof Real.forgetOpened = () => undefined;
