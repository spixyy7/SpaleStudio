import type { AppSettings, IpcApi, ToastType } from '../../shared/types';
import type { FolderSource } from './space-on-computer';

export type SwarmPick = { id: string } | 'new' | null;

export interface ThereEvent { kind: string; [key: string]: unknown }

export interface TherePage {
  show: (pick: SwarmPick) => void;
  linked: () => void;
}

export interface ThereHost {
  id: string;
  name: string;
  pick: () => SwarmPick;
  call: (method: string, params?: Record<string, unknown>) => Promise<unknown>;
  listen: (heard: (event: ThereEvent) => void) => () => void;
  folders: FolderSource;
  app: IpcApi;
  settings: () => AppSettings;
  onSettings: (changed: (settings: AppSettings) => void) => () => void;
  saveSettings: (partial: Partial<AppSettings>) => Promise<void>;
  openUrl: (url: string) => void;
  toast: (type: ToastType, message: string, duration?: number) => void;
  shown: (pick: SwarmPick) => void;
  page?: TherePage;
}

export interface ThereFrame extends HTMLIFrameElement { spaleThere?: ThereHost }
