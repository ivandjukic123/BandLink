import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { seed, signalTitles, songs, venue } from '../../../packages/domain/demo';
import type { DemoSnapshot, SignalTitle } from '../../../packages/domain/demo';
import { nextStatuses } from '../../../packages/domain/model';
import { withSavedSong, type Repertoire } from '../../../packages/domain/repertoire';
import type { IconName } from './ui';
import { ActivityContext } from './activity';
import { localPreview } from './supabase';

const signalIcons: Record<SignalTitle, IconName> = {
  Pauza: 'cafe-outline',
  Pojačaj: 'volume-high-outline',
  Utišaj: 'volume-low-outline',
  'Završavamo set': 'flag-outline',
};
export const signalOptions = signalTitles.map((title) => ({ title, icon: signalIcons[title] }));

const connectedDemo = localPreview && typeof EventSource !== 'undefined';

export function DemoProvider({ children }: { children: ReactNode }) {
  const [snapshot, setSnapshot] = useState(connectedDemo ? { orders: [], signals: [] } : seed);
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [repertoire, setRepertoire] = useState(() => songs.map((song) => ({ ...song, repertoireId: 'demo-repertoire' })));
  const [repertoires, setRepertoires] = useState<Repertoire[]>([{ id: 'demo-repertoire', name: 'Glavni repertoar', isMain: true }]);
  const nextSong = useRef(0);

  useEffect(() => {
    if (!connectedDemo) return;
    const stream = new EventSource('/api/demo/updates');
    stream.onmessage = ({ data }) => {
      setSnapshot(JSON.parse(data) as DemoSnapshot);
      setConnected(true);
    };
    stream.onerror = () => setConnected(false);
    return () => stream.close();
  }, []);

  async function send(path: 'status' | 'signal', body: object) {
    if (busy || !connected) return;
    setBusy(true);
    setError('');
    try {
      const result = await fetch(`/api/demo/${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!result.ok) setError('Promjena nije sačuvana. Provjeri trenutno stanje i pokušaj ponovo.');
    } catch {
      setError('Veza je prekinuta. Pokušaj ponovo.');
    } finally {
      setBusy(false);
    }
  }

  return <ActivityContext.Provider value={{
    ...snapshot, songs: repertoire, repertoires, performance: { id: 'demo', venue, startedAt: '' },
    mode: 'demo', loading: false, connectedDemo, connected, busy, error,
    saveSong: async (repertoireId, id, fields) => {
      const songId = id ?? `demo-song-${++nextSong.current}`;
      setRepertoire((current) => withSavedSong(current, { ...fields, id: songId, repertoireId }));
      return { ok: true, id: songId };
    },
    createRepertoire: async (name) => {
      if (repertoires.some((list) => list.name.toLowerCase() === name.toLowerCase())) {
        return { ok: false, error: 'Repertoar s tim nazivom već postoji.' };
      }
      const id = `demo-repertoire-${++nextSong.current}`;
      setRepertoires((current) => [...current, { id, name, isMain: current.length === 0 }]);
      return { ok: true, id };
    },
    renameRepertoire: async (id, name) => {
      if (repertoires.some((list) => list.id !== id && list.name.toLowerCase() === name.toLowerCase())) {
        setError('Repertoar s tim nazivom već postoji.');
        return false;
      }
      setError('');
      setRepertoires((current) => current.map((list) => list.id === id ? { ...list, name } : list));
      return true;
    },
    deleteSong: async (repertoireId, songId) => {
      setError('');
      setRepertoire((current) => current.filter((song) => song.id !== songId || song.repertoireId !== repertoireId));
      return true;
    },
    setMainRepertoire: async (id) => {
      setRepertoires((current) => current.map((list) => ({ ...list, isMain: list.id === id })));
      return true;
    },
    deleteRepertoire: async (id) => {
      setRepertoire((current) => current.filter((song) => song.repertoireId !== id));
      setRepertoires((current) => {
        const remaining = current.filter((list) => list.id !== id);
        return current.some((list) => list.id === id && list.isMain)
          ? remaining.map((list, index) => ({ ...list, isMain: index === 0 }))
          : remaining;
      });
      return true;
    },
    update: (id, status) => {
      if (connectedDemo) {
        void send('status', { id, status });
        return;
      }
      setSnapshot((current) => ({ ...current, orders: current.orders.map((order) =>
        order.id === id && nextStatuses(order.status).includes(status) ? { ...order, status } : order,
      ) }));
    },
    signal: (title) => {
      if (connectedDemo) {
        void send('signal', { title });
        return;
      }
      setSnapshot((current) => ({
        ...current,
        signals: [{ id: (current.signals[0]?.id ?? 0) + 1, title, by: 'Marko' }, ...current.signals],
      }));
    },
  }}>{children}</ActivityContext.Provider>;
}
