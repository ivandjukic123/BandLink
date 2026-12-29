import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { withSavedSong, type RepertoireSong, type SaveSongResult, type SongFields } from '../../../packages/domain/repertoire';
import { ActivityContext } from './activity';
import type { ActivitySnapshot, SignalPreset } from './activity';
import { supabase } from './supabase';
import { useAuth } from './auth';
import { useBandPresence } from './band-presence';
import { cleanSong } from '../../../packages/domain/repertoire';

const empty: ActivitySnapshot = { performance: null, orders: [], signals: [], songs: [], repertoires: [] };
const liveTables = ['performances', 'song_requests', 'band_signals', 'band_songs', 'band_repertoires', 'band_signal_presets'] as const;

function rpcError(code: string | undefined) {
  if (code === '42501') return 'Nemaš dozvolu za ovu radnju.';
  if (code === 'PT409') return 'Stanje se promijenilo. Provjeri ažurirani nastup i pokušaj ponovo.';
  if (code === 'PT400') return 'Provjeri unesene podatke i pokušaj ponovo.';
  return 'Promjena nije sačuvana. Provjeri vezu i pokušaj ponovo.';
}

export function LiveProvider({ bandId, children }: { bandId: string; children: ReactNode }) {
  const { user } = useAuth();
  const presentMembers = useBandPresence(bandId, user?.id);
  const [snapshot, setSnapshot] = useState(empty);
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const alive = useRef(false);
  const sequence = useRef(0);
  const mutating = useRef(false);

  const load = useCallback(async () => {
    if (!supabase || !alive.current) return;
    const request = ++sequence.current;
    try {
      const [activity, repertoire, presets] = await Promise.all([
        supabase.rpc('bandlink_activity', { p_band: bandId }),
        supabase.rpc('bandlink_repertoire_state', { p_band: bandId }),
        supabase.from('band_signal_presets').select('slot,title,icon').eq('band_id', bandId).returns<SignalPreset[]>(),
      ]);
      if (activity.error || repertoire.error || presets.error) throw activity.error ?? repertoire.error ?? presets.error;
      if (alive.current && request === sequence.current) {
        const songs = (repertoire.data.songs as RepertoireSong[]).map(song => ({ ...song, ...cleanSong(song) }));
        setSnapshot({ ...activity.data, ...repertoire.data, songs, signalPresets: presets.data } as ActivitySnapshot);
      }
    } catch {
      if (alive.current && request === sequence.current) setError('Podaci o nastupu se trenutno ne mogu učitati.');
    } finally {
      if (alive.current && request === sequence.current) setLoading(false);
    }
  }, [bandId]);

  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    alive.current = true;
    let disposed = false;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const scheduleLoad = () => {
      if (disposed) return;
      clearTimeout(timeout);
      timeout = setTimeout(() => void load(), 100);
    };
    // The channel can join before Postgres starts delivering change events.
    const channel = client.channel(`bandlink:${bandId}`, {
      config: { postgres_changes_options: { wait: true, timeout: 15000 } },
    });
    for (const table of liveTables) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table, filter: `band_id=eq.${bandId}` }, scheduleLoad);
    }
    channel.subscribe((status) => {
      if (disposed) return;
      setConnected(status === 'SUBSCRIBED');
      if (status === 'SUBSCRIBED') scheduleLoad();
    });
    void load();

    return () => {
      disposed = true;
      alive.current = false;
      sequence.current++;
      clearTimeout(timeout);
      void client.removeChannel(channel);
    };
  }, [bandId, load]);

  const startedAt = snapshot.performance?.startedAt;
  useEffect(() => {
    if (!startedAt) return;
    const remaining = Date.parse(startedAt) + 4 * 60 * 60 * 1000 - Date.now();
    if (!Number.isFinite(remaining)) return;
    const timer = setTimeout(() => void load(), Math.max(0, remaining) + 750);
    return () => clearTimeout(timer);
  }, [startedAt, load]);

  async function mutate(name: string, parameters: Record<string, string>, options?: {
    conflictMessage?: string;
    updateSnapshot?: (current: ActivitySnapshot) => ActivitySnapshot;
  }) {
    if (!supabase || mutating.current) return false;
    mutating.current = true;
    setBusy(true);
    setError('');
    try {
      const { error } = await supabase.rpc(name, parameters);
      if (error) {
        await load();
        if (alive.current) setError(error.code === 'PT409' && options?.conflictMessage
          ? options.conflictMessage : rpcError(error.code));
        return false;
      }
      if (alive.current && options?.updateSnapshot) {
        sequence.current++;
        setSnapshot(options.updateSnapshot);
      }
      await load();
      return true;
    } catch {
      if (alive.current) setError(rpcError(undefined));
      return false;
    } finally {
      mutating.current = false;
      if (alive.current) setBusy(false);
    }
  }

  async function saveSong(repertoire: string, id: string | null, fields: SongFields): Promise<SaveSongResult> {
    if (!supabase || mutating.current) return { ok: false, error: 'Sačekaj da se završi prethodna promjena.' };
    mutating.current = true;
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc('bandlink_save_repertoire_song', {
        p_repertoire: repertoire, p_song: id, p_title: fields.title, p_artist: fields.artist,
        p_rhythm: fields.rhythm, p_key: fields.key, p_lyrics: fields.lyrics,
      });
      if (error) return {
        ok: false,
        error: error.code === 'PT404' ? 'Pjesma više nije dostupna u repertoaru benda.' : rpcError(error.code),
      };
      const song = data as RepertoireSong;
      if (alive.current) {
        sequence.current++;
        setSnapshot((current) => ({ ...current, songs: withSavedSong(current.songs, {
          ...current.songs.find((item) => item.id === song.id), ...song,
        }) }));
        void load();
      }
      return { ok: true, id: song.id };
    } catch {
      return { ok: false, error: rpcError(undefined) };
    } finally {
      mutating.current = false;
      if (alive.current) setBusy(false);
    }
  }

  async function createRepertoire(name: string): Promise<SaveSongResult> {
    if (!supabase || mutating.current) return { ok: false, error: 'Sačekaj da se završi prethodna promjena.' };
    mutating.current = true;
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc('bandlink_create_repertoire', { p_band: bandId, p_name: name });
      if (error) return { ok: false, error: error.code === 'PT409' ? 'Repertoar s tim nazivom već postoji.' : rpcError(error.code) };
      const id = data as string;
      if (alive.current) {
        setSnapshot((current) => current.repertoires.some((list) => list.id === id) ? current : ({
          ...current, repertoires: [...current.repertoires, { id, name, isMain: current.repertoires.length === 0 }],
        }));
        void load();
      }
      return { ok: true, id };
    } catch {
      return { ok: false, error: rpcError(undefined) };
    } finally {
      mutating.current = false;
      if (alive.current) setBusy(false);
    }
  }

  async function saveSignalPreset(preset: SignalPreset) {
    if (!supabase || mutating.current) return false;
    mutating.current = true;
    setBusy(true);
    setError('');
    try {
      const { error } = await supabase.from('band_signal_presets').upsert({ band_id: bandId, ...preset });
      if (error) { setError(rpcError(error.code)); return false; }
      if (alive.current) {
        sequence.current++;
        setSnapshot((current) => ({
          ...current, signalPresets: [...(current.signalPresets ?? []).filter((row) => row.slot !== preset.slot), preset],
        }));
        await load();
      }
      return true;
    } catch { setError(rpcError(undefined)); return false; }
    finally {
      mutating.current = false;
      if (alive.current) setBusy(false);
    }
  }

  return <ActivityContext.Provider value={{
    presentMembers,
    ...snapshot, mode: 'supabase', loading, connected, connectedDemo: false, busy, error,
    refresh: async () => { setError(''); await load(); },
    update: (id, status) => { void mutate('bandlink_update_request', { p_request: id, p_status: status }); },
    addManualOrder: (title) => snapshot.performance
      ? mutate('bandlink_add_manual_request', { p_band: bandId, p_title: title, p_performance: snapshot.performance.id })
      : Promise.resolve(false),
    saveSong,
    createRepertoire,
    renameRepertoire: (id, name) => mutate('bandlink_rename_repertoire', { p_repertoire: id, p_name: name }, {
      conflictMessage: 'Repertoar s tim nazivom već postoji.',
      updateSnapshot: (current) => ({ ...current, repertoires: current.repertoires.map((list) => list.id === id ? { ...list, name } : list) }),
    }),
    deleteSong: (repertoire, song) => mutate('bandlink_delete_repertoire_song', { p_repertoire: repertoire, p_song: song }, {
      updateSnapshot: (current) => ({ ...current, songs: current.songs.filter((item) => item.id !== song || item.repertoireId !== repertoire) }),
    }),
    setMainRepertoire: (id) => mutate('bandlink_set_main_repertoire', { p_repertoire: id }),
    deleteRepertoire: (id) => mutate('bandlink_delete_repertoire', { p_repertoire: id }),
    saveSignalPreset,
    signal: (title) => {
      if (snapshot.performance) void mutate('bandlink_send_signal', { p_performance: snapshot.performance.id, p_title: title });
    },
    start: (venue) => mutate('bandlink_start_show', { p_band: bandId, p_venue: venue }),
    end: () => snapshot.performance
      ? mutate('bandlink_end_show', { p_performance: snapshot.performance.id }) : Promise.resolve(false),
  }}>{children}</ActivityContext.Provider>;
}
