import { createContext, useContext } from 'react';
import type { Order, SignalTitle } from '../../../packages/domain/demo';
import type { Repertoire, RepertoireSong, SaveSongResult, SongFields } from '../../../packages/domain/repertoire';
import type { IconName } from './ui';
import type { PresentMember } from './band-presence';

export type Performance = { id: string; venue: string; startedAt: string };
export type SignalPreset = { slot: SignalTitle; title: string; icon: IconName };
export type ActivitySnapshot = {
  performance: Performance | null;
  orders: Order[];
  signals: { id: number | string; title: string; by: string; time?: string; icon?: IconName | null }[];
  signalPresets?: SignalPreset[];
  songs: RepertoireSong[];
  repertoires: Repertoire[];
};
export type Activity = ActivitySnapshot & {
  presentMembers?: PresentMember[];
  mode: 'demo' | 'supabase';
  connectedDemo: boolean;
  connected: boolean;
  loading: boolean;
  busy: boolean;
  error: string;
  update: (id: string, status: Order['status']) => void;
  addManualOrder?: (title: string) => Promise<boolean>;
  signal: (title: SignalTitle) => void;
  saveSignalPreset?: (preset: SignalPreset) => Promise<boolean>;
  saveSong: (repertoire: string, id: string | null, fields: SongFields) => Promise<SaveSongResult>;
  createRepertoire: (name: string) => Promise<SaveSongResult>;
  renameRepertoire: (id: string, name: string) => Promise<boolean>;
  deleteSong: (repertoire: string, song: string) => Promise<boolean>;
  setMainRepertoire: (id: string) => Promise<boolean>;
  deleteRepertoire: (id: string) => Promise<boolean>;
  start?: (venue: string) => Promise<boolean>;
  end?: () => Promise<boolean>;
  refresh?: () => Promise<void>;
};

export const ActivityContext = createContext<Activity | null>(null);

export function useActivity() {
  const value = useContext(ActivityContext);
  if (!value) throw new Error('ActivityContext je obavezan.');
  return value;
}
