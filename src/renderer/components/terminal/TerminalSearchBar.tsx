import React from 'react';
import type { SearchAddon } from '@xterm/addon-search';
import { terminalSearchOptions } from './terminal-search';

export interface TerminalSearchBarProps {
  inputRef: React.RefObject<HTMLInputElement>;
  addon: React.RefObject<SearchAddon | null>;
  query: string;
  onQuery: (query: string) => void;
  found: boolean | null;
  onFound: (found: boolean) => void;
  results: { resultIndex: number; resultCount: number };
  onClose: () => void;
}

export const TerminalSearchBar: React.FC<TerminalSearchBarProps> = ({ inputRef, addon, query, onQuery, found, onFound, results, onClose }) => {
  const previous = () => onFound(addon.current?.findPrevious(query, terminalSearchOptions) ?? false);
  const next = () => onFound(addon.current?.findNext(query, terminalSearchOptions) ?? false);
  return (
    <div className="terminal-search" role="search" aria-label="Terminal search"
      onClick={event => event.stopPropagation()} onKeyDown={event => event.stopPropagation()}>
      <input
        ref={inputRef}
        className="terminal-search-input"
        aria-label="Search terminal output"
        value={query}
        onChange={(e) => onQuery(e.target.value)}
        placeholder="Search..."
        autoFocus
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Escape') {
            e.preventDefault(); onClose();
          } else if (e.key === 'Enter') {
            e.preventDefault();
            if (e.shiftKey) previous(); else next();
          }
        }}
      />
      {query && <span role="status" className="terminal-search-status">
        {found === false ? 'No matches in loaded output' : results.resultCount > 0
          ? `${results.resultIndex + 1} / ${results.resultCount}${results.resultCount >= 1000 ? '+' : ''}`
          : found ? 'Match in loaded output' : 'Searching...'}
      </span>}
      <button type="button" className="btn-icon" aria-label="Previous match" title="Previous match (Shift+Enter)"
        onClick={() => { previous(); inputRef.current?.focus(); }}>{'\u2191'}</button>
      <button type="button" className="btn-icon" aria-label="Next match" title="Next match (Enter)"
        onClick={() => { next(); inputRef.current?.focus(); }}>{'\u2193'}</button>
      <button type="button"
        className="btn-icon"
        onClick={onClose}
        aria-label="Close search"
        style={{ width: 24, height: 24 }}
      >
        &times;
      </button>
    </div>
  );
};
