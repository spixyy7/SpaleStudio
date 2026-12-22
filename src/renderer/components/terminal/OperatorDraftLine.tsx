import React from 'react';
import { Check } from 'lucide-react';
import { draftDisplay, type StudioTerminalDraft } from '../../lib/agent-session-input';
import { useSettingsStore } from '../../stores/settings-store';

export const OperatorDraftLine: React.FC<{ draft: StudioTerminalDraft; children?: React.ReactNode }> = ({ draft, children }) => {
  const { fontFamily, fontSize } = useSettingsStore(state => state.settings.terminal);
  const shown = draftDisplay(draft.text, draft.cursor);
  return (
    <div className="terminal-operator-draft" style={{ fontFamily, fontSize }}>
      <div className="terminal-operator-line" aria-label="Operator message"><span className="terminal-operator-label">{'Operator \u203a '}</span>{shown.text.slice(0, shown.cursor)}<span className="terminal-operator-caret">{shown.text.slice(shown.cursor) || ' '}</span>{!shown.text && <span className="terminal-operator-placeholder">Type a message...</span>}</div>
      <div role="status" aria-atomic="true" className="terminal-operator-status" title={draft.status || undefined}
        data-delivery-state={!draft.status ? undefined : draft.sending ? (draft.status.startsWith('Queued') ? 'queued' : 'sending')
          : draft.status === 'Sent as Operator.' ? 'delivered' : draft.status.startsWith('Held:') ? 'held' : undefined}>
        {!draft.status ? null : draft.status === 'Sent as Operator.'
          ? <><Check size={12} aria-hidden="true" style={{ verticalAlign: 'text-bottom', marginRight: 4 }} />Delivered to terminal.</>
          : draft.status}
      </div>
      {children}
    </div>
  );
};
