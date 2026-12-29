import { closeSheet, SheetScreen } from '../../../src/sheet-screen';
import { IslandModal } from '../../../src/island-modal';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import { useActivity } from '../../../src/activity';
import { RepertoireLyrics } from '../../../src/repertoire-lyrics';
import { Action, ActionGrid, Choice, Heading, LoadingLine, Pill } from '../../../src/ui';
import { bandSteps, layoutChart, moveChord, songChart } from '../../../../../packages/domain/chords';
import type { GuitarArrangement } from '../../../../../packages/domain/repertoire';

function GuitarChart({ chart, lyrics, edit, bandKey }: { chart: GuitarArrangement; lyrics: string; edit: ReactNode; bandKey: string }) {
  const [showChords, setShowChords] = useState(false);
  const automatic = bandSteps(chart.originalKey, bandKey);
  const base = automatic ?? 0;
  const [steps, setSteps] = useState(base);
  const rows = useMemo(() => layoutChart(chart.text, steps), [chart.text, steps]);
  return <View className="gap-3">
    <ActionGrid>
      <Action title={showChords ? 'Sakrij akorde' : 'Prikaži akorde'} expanded={showChords} icon="musical-notes"
        secondary onPress={() => setShowChords((current) => !current)} />
      {edit}
    </ActionGrid>
    <Text accessibilityRole="header" className="text-xl font-interface text-copy">{showChords ? 'Tekst i akordi' : 'Tekst'}</Text>
    {showChords && <>
      <Text className="font-sans text-sm text-dim">{chart.source ? 'Pesmarica · ' : ''}{chart.label}{chart.capo ? ` · Kapodaster: ${chart.capo}` : ''}</Text>
      <View className="flex-row flex-wrap items-center gap-2">
        <Choice title="−1 polustepen" selected={false} onPress={() => setSteps((current) => Math.max(-12, current - 1))} />
        <Choice title="+1 polustepen" selected={false} onPress={() => setSteps((current) => Math.min(12, current + 1))} />
        {base !== 0 && <Choice title="Tonalitet benda" selected={steps === base} onPress={() => setSteps(base)} />}
        <Choice title="Vrati akorde iz izvora" selected={steps === 0} onPress={() => setSteps(0)} />
      </View>
      <Text accessibilityLiveRegion="polite" className="font-sans text-sm text-dim">
        {chart.originalKey && `Početni akord: ${moveChord(chart.originalKey, steps)} · `}
        Pomak od izvora: {steps > 0 ? '+' : ''}{steps}
      </Text>
      {!!bandKey && automatic === null && <Text className="font-sans text-sm text-dim">
        Za automatsko transponovanje provjeri početni akord i tonalitet benda, npr. Dm.
      </Text>}
    </>}
    {!showChords && lyrics.trim()
      ? <Text selectable className="font-sans text-lg leading-8 text-copy">{lyrics}</Text>
      : <View testID={showChords ? 'guitar-chart' : 'guitar-lyrics'} className="min-w-0 gap-2 rounded-2xl border border-line bg-panel p-4">
      {rows.map((row, index) => {
        if (row.kind === 'space') return <View key={index} className="h-2" />;
        if (row.kind === 'section') return <Text key={index} accessibilityRole="header"
          className="mt-2 border-l-2 border-violet pl-2 text-sm font-interface text-violet">{row.text}</Text>;
        if (row.kind === 'plain') return <Text selectable key={index}
          className="font-sans min-w-0 text-base leading-6 text-copy web:break-words">{row.text}</Text>;
        if (!showChords && row.kind === 'music') {
          const text = row.words.map((word) => word.text).filter(Boolean).join(' ');
          return text ? <Text selectable key={index} className="font-sans min-w-0 text-base leading-6 text-copy web:break-words">{text}</Text> : null;
        }
        if (row.kind === 'music') return <View key={index} className="min-w-0 flex-row flex-wrap items-start gap-x-1.5 gap-y-2">
          {row.words.map(({ text, chords }, position) => <View key={position} className="max-w-full shrink-0">
            <Text selectable className="min-h-5 font-mono text-sm font-bold leading-5 text-violet web:break-words">{chords.join(' ')}</Text>
            {!!text && <Text selectable className="font-sans text-base leading-6 text-copy web:break-words">{text}</Text>}
          </View>)}
        </View>;
        return null;
      })}
    </View>}
  </View>;
}

export default function SongDetails() {
  const { id, zahtjev, dopuni, izListe } = useLocalSearchParams<{ id: string; zahtjev?: string; dopuni?: string; izListe?: string }>();
  const { songs, loading, busy, error, deleteSong } = useActivity();
  const [confirming, setConfirming] = useState(false);
  const [deleteFailed, setDeleteFailed] = useState(false);
  const song = songs.find((item) => item.id === id);
  const chart = useMemo(() => song && songChart(song), [song]);
  const edit = song && <Action title="Uredi pjesmu" secondary icon="pencil" disabled={busy || confirming}
    onPress={() => router.push({ pathname: '/repertoar/uredi', params: { id: song.id, repertoar: song.repertoireId } })} />;
  const close = () => closeSheet(izListe
      ? '/narudzbe' : zahtjev
      ? { pathname: '/narudzbe/[id]', params: { id: zahtjev } }
      : song
      ? { pathname: '/repertoar/lista', params: { repertoar: song.repertoireId } }
      : '/repertoar');
  return <SheetScreen onClose={close}>
    {song ? <>
      <Heading title={song.title} subtitle={song.artist} />
      {!!song.catalogTitle && song.catalogTitle !== song.title && <Text className="font-sans text-base text-dim">{song.catalogTitle}</Text>}
      {izListe && zahtjev && <Action title="Status narudžbe" secondary
        onPress={() => router.push({ pathname: '/narudzbe/[id]', params: { id: zahtjev } })} />}
      <View className="flex-row flex-wrap gap-2">
        <Pill label={song.rhythm} />{song.key && <Pill label={`Tonalitet benda: ${song.key}`} />}
        {!!song.section && <Pill label={song.section} />}
        {chart && <Pill label={`Originalni tonalitet: ${chart.originalKey || 'Nije naveden'}`} />}
      </View>
      {chart ? <GuitarChart key={JSON.stringify([song.id, chart.source, chart.originalKey, song.key])} chart={chart} bandKey={song.key} lyrics={chart.source ? song.lyrics : ''}
        edit={edit} /> : edit}
      {!chart && <RepertoireLyrics key={song.id} repertoire={song.repertoireId} songId={song.id} autoSearch={dopuni === '1'} />}
      {!chart && <View className="gap-3">
        <Text accessibilityRole="header" className="text-xl font-interface text-copy">Tekst</Text>
        <Text className="font-sans text-lg leading-8 text-dim">{song.lyrics || 'Tekst još nije dodat.'}</Text>
      </View>}
      <Action title="Obriši pjesmu" danger icon="trash" disabled={busy || confirming}
        onPress={() => { setDeleteFailed(false); setConfirming(true); }} />
      {confirming && <IslandModal title={`Obrisati pjesmu „${song.title}“?`} busy={busy} onClose={() => setConfirming(false)}>
        <Text className="font-sans text-base text-dim">Pjesma će biti trajno obrisana iz ovog repertoara.</Text>
        {deleteFailed && error && <Text accessibilityRole="alert" className="font-sans text-base text-dim">{error}</Text>}
        <ActionGrid>
          <Action title="Odustani" secondary disabled={busy} onPress={() => setConfirming(false)} />
          <Action title="Potvrdi brisanje" danger disabled={busy} onPress={async () => {
            const saved = await deleteSong(song.repertoireId, song.id);
            if (saved) { setConfirming(false); close(); }
            else setDeleteFailed(true);
          }} />
        </ActionGrid>
      </IslandModal>}
    </> : loading ? <LoadingLine label="Učitavamo pjesmu…" /> : <Heading title="Pjesma nije pronađena" />}
  </SheetScreen>;
}
