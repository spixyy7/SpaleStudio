import React from 'react';
import { createRoot } from 'react-dom/client';
import '../lib/language-packs';
import { startLanguage } from '../lib/language';
import { LanguageProvider } from '../lib/i18n-runtime';
import { initGlobalTooltip } from '../tooltip';
import '@xterm/xterm/css/xterm.css';
import '../styles/tokens.css';
import '../styles/themes.css';
import '../styles/motion.css';
import '../styles/global.css';
import '../styles/components.css';
import '../styles/terminal.css';
import '../styles/files.css';
import '../styles/workspace.css';
import '../styles/folder-picker.css';
import '../styles/file-picker.css';
import '../styles/assist.css';
import '../styles/primitives.css';
import { ThereApp, prepare } from './ThereApp';

export async function mount(): Promise<void> {
  await startLanguage().catch(() => undefined);
  initGlobalTooltip();
  prepare();
  createRoot(document.getElementById('root')!).render(<LanguageProvider><ThereApp /></LanguageProvider>);
}
