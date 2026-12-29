import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import type { GuitarArrangement } from '../../../packages/domain/repertoire';
import { withOriginalKey } from '../../../packages/domain/chords';
import { useActivity } from './activity';
import { useAuth } from './auth';
import { supabase } from './supabase';
import { Action, ActionGrid, Choice, LoadingLine } from './ui';

type Suggestion = {
  id: string;
  title: string;
  artist: string;
  choices: { artist: string; lyrics: string; arrangement?: GuitarArrangement }[];
  selected: number | null;
};
type Lookup = { results: Suggestion[]; remaining: number };

export function RepertoireLyrics({ repertoire, songId, autoSearch, add, manage }: {
  repertoire: string; songId?: string; autoSearch?: boolean; add?: ReactNode; manage?: ReactNode;
}) {
  const { membership } = useAuth();
  const { refresh } = useActivity();
  const [draft, setDraft] = useState<Lookup>();
  const [phase, setPhase] = useState<'lookup' | 'save'>();
  const [notice, setNotice] = useState('');
  const pending = useRef(false);
  const autoStarted = useRef(false);
  const selected = draft?.results.filter((song) => song.selected !== null) ?? [];

  const lookup = useCallback(async () => {
    if (!supabase || !membership || pending.current) return;
    pending.current = true;
    setNotice('');
    setPhase('lookup');
    try {
      const { data, error } = await supabase.functions.invoke<Lookup>('import-repertoire', {
        body: { band: membership.band_id, repertoire, songId },
      });
      if (error) {
        const detail = 'context' in error && error.context instanceof Response
          ? await error.context.json().catch(() => null) : null;
        setNotice(detail?.error ?? 'Pretraga trenutno nije dostupna.');
      } else if (data?.results.length) setDraft(data);
      else setNotice(data?.remaining ? 'Pretraga nije stigla do svih pjesama. Pokušaj ponovo.' : 'Nema novih potvrđenih podudaranja.');
    } catch { setNotice('Pretraga trenutno nije dostupna.'); }
    finally { pending.current = false; setPhase(undefined); }
  }, [membership, repertoire, songId]);

  useEffect(() => {
    if (!autoSearch || !membership || autoStarted.current) return;
    autoStarted.current = true;
    void lookup();
  }, [autoSearch, lookup, membership]);

  async function save() {
    if (!supabase || !selected.length || pending.current) return;
    pending.current = true;
    setNotice('');
    setPhase('save');
    try {
      const { data, error } = await supabase.rpc('bandlink_fill_repertoire_lyrics', {
        p_repertoire: repertoire,
        p_lyrics: selected.map(({ id, title, artist, selected, choices }) => ({
          id, title, artist, lyrics: choices[selected!].lyrics, arrangement: withOriginalKey(choices[selected!].arrangement),
        })),
      });
      if (error) { setNotice('Dopune nisu sačuvane. Pokušaj ponovo.'); return; }
      setNotice(`Sačuvano dopuna: ${data} od ${selected.length}.`);
      setDraft((current) => {
        const results = current?.results.filter((song) => song.selected === null);
        return results?.length ? { ...current!, results } : undefined;
      });
      await refresh?.();
    } catch { setNotice('Upis nije potvrđen. Osvježi repertoar prije ponovnog pokušaja.'); }
    finally { pending.current = false; setPhase(undefined); }
  }

  return <View className="gap-2">
    <ActionGrid>
      {add}
      {membership && <Action title={songId ? 'Pronađi akorde' : 'Tekstovi i akordi'} icon="search-outline"
        onPress={() => draft ? setDraft(undefined) : void lookup()} disabled={!!phase} expanded={!!draft} secondary />}
      {manage}
    </ActionGrid>
    {phase === 'lookup' && <LoadingLine label="Tražimo tekstove i akorde…" />}
    {draft && <View className="gap-4 rounded-2xl border border-line bg-panel p-4">
      <Text accessibilityRole="header" className="text-xl font-interface text-copy">Pronađene dopune</Text>
      {!!draft.remaining && <Text className="font-sans text-base text-dim">Pretraga nije stigla do svih pjesama.</Text>}
      {draft.results.map((song) => <View key={song.id} className="gap-2">
        <Text className="text-base font-interface text-copy">{song.title}</Text>
        {song.choices.length > 1 && <Text className="font-sans text-sm text-dim">Izaberi verziju</Text>}
        {song.choices.map((version, index) => <Choice key={index} title={version.artist} selected={song.selected === index}
          onPress={() => {
            if (pending.current) return;
            setDraft((current) => current && ({ ...current, results: current.results.map((row) => row.id === song.id
              ? { ...row, selected: row.selected === index ? null : index } : row) }));
          }} />)}
        {song.selected !== null && <Text className="font-sans text-sm text-dim" numberOfLines={2}>
          {song.choices[song.selected].arrangement ? `Pesmarica · ${song.choices[song.selected].arrangement?.label}` : song.choices[song.selected].lyrics}
        </Text>}
      </View>)}
      <ActionGrid>
        <Action title={phase === 'save' ? 'Čuvamo dopune…' : `Sačuvaj izabrane (${selected.length})`}
          loading={phase === 'save'} disabled={!selected.length || !!phase} onPress={() => void save()} />
        <Action title="Zatvori pregled" secondary disabled={!!phase} onPress={() => setDraft(undefined)} />
      </ActionGrid>
    </View>}
    {!!notice && <Text accessibilityLiveRegion="polite" className="font-sans text-base text-dim">{notice}</Text>}
  </View>;
}
