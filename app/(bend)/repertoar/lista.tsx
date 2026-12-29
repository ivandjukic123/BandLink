import { closeSheet, SheetScreen } from '../../../src/sheet-screen';
import { IslandModal } from '../../../src/island-modal';
import { router, useLocalSearchParams } from 'expo-router';
import { Text, TextInput, View } from 'react-native';
import { useState } from 'react';
import { groupSongs, type GroupBy } from '../../../../../packages/domain/model';
import { songChart } from '../../../../../packages/domain/chords';
import { useActivity } from '../../../src/activity';
import { RepertoireLyrics } from '../../../src/repertoire-lyrics';
import { ImportStatus } from '../../../src/import-status';
import { Action, ActionGrid, Choice, colors, Heading, Icon, LoadingLine, Pill, Row } from '../../../src/ui';

const views: { label: string; key: GroupBy }[] = [
  { label: 'Sve', key: 'all' }, { label: 'Po ritmu', key: 'rhythm' }, { label: 'Po izvođaču', key: 'artist' },
];

export default function RepertoireSongs() {
  const { repertoar } = useLocalSearchParams<{ repertoar: string }>();
  const [by, setBy] = useState<GroupBy>('all');
  const [query, setQuery] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [name, setName] = useState<string | null>(null);
  const [renameFailed, setRenameFailed] = useState(false);
  const { songs, repertoires, loading, busy, error, deleteRepertoire, renameRepertoire } = useActivity();
  const repertoire = repertoires.find((list) => list.id === repertoar);
  const groups = groupSongs(songs.filter((song) => song.repertoireId === repertoar), by, query);

  if (!repertoire) return <SheetScreen onClose={() => closeSheet('/repertoar')}>
    {loading ? <LoadingLine label="Učitavamo repertoar…" /> : <Heading title="Repertoar nije pronađen" />}
  </SheetScreen>;

  const cleanName = name?.trim().replace(/\s+/g, ' ');
  const repertoireId = repertoire.id;
  async function saveName() {
    if (!cleanName || busy) return;
    const saved = await renameRepertoire(repertoireId, cleanName);
    setRenameFailed(!saved);
    if (saved) setName(null);
  }

  return <SheetScreen onClose={() => closeSheet('/repertoar')}>
    <Heading title={repertoire.name} subtitle={repertoire.isMain && repertoire.name !== 'Glavni repertoar' ? 'Glavni repertoar' : undefined} />
    <ImportStatus key={repertoireId} repertoire={repertoireId} opened />
    {songs.some(song => song.repertoireId === repertoireId && !song.sourceOrder) && <Action
      title="Uskladi s dokumentom" secondary icon="files"
      onPress={() => router.push({ pathname: '/repertoar/uvoz', params: { repertoar: repertoireId } })} />}
    <RepertoireLyrics key={repertoireId} repertoire={repertoireId}
      add={<Action title="Dodaj pjesmu" icon="plus"
        onPress={() => router.push({ pathname: '/repertoar/uredi', params: { repertoar } })} />}
      manage={[
        <Action key="rename" title="Preimenuj repertoar" secondary icon="pencil" disabled={busy || confirming}
          onPress={() => { setRenameFailed(false); setName(repertoire.name); }} />,
        <Action key="delete" title="Obriši repertoar" danger icon="trash" disabled={busy || name !== null}
          onPress={() => setConfirming(true)} />,
      ]} />
    {name !== null && <IslandModal title="Preimenuj repertoar" busy={busy} onClose={() => setName(null)}>
      <Text className="text-base font-interface text-copy">Novi naziv repertoara</Text>
      <TextInput accessibilityLabel="Novi naziv repertoara" maxLength={100} value={name} editable={!busy}
        onChangeText={(value) => { setName(value); setRenameFailed(false); }}
        onSubmitEditing={() => void saveName()}
        className="min-h-14 rounded-xl border border-line bg-stage px-4 text-base text-copy" />
      {renameFailed && error && <Text accessibilityRole="alert" className="font-sans text-base text-dim">{error}</Text>}
      <ActionGrid>
        <Action title="Sačuvaj naziv" disabled={busy || !cleanName} onPress={() => void saveName()} />
        <Action title="Odustani" secondary disabled={busy} onPress={() => setName(null)} />
      </ActionGrid>
    </IslandModal>}
    {confirming && <IslandModal title={`Obrisati repertoar „${repertoire.name}“?`} busy={busy} onClose={() => setConfirming(false)}>
      <Text className="font-sans text-base text-dim">Brisanjem repertoara trajno se brišu i pjesme koje su u njemu.</Text>
      {repertoire.isMain && repertoires.length > 1 && <Text className="font-sans text-base text-dim">
        Najstariji preostali repertoar postaće glavni.
      </Text>}
      {error && <Text accessibilityRole="alert" className="font-sans text-base text-dim">{error}</Text>}
      <ActionGrid>
        <Action title="Odustani" secondary disabled={busy} onPress={() => setConfirming(false)} />
        <Action title="Potvrdi brisanje" danger disabled={busy} onPress={async () => {
          if (await deleteRepertoire(repertoire.id)) {
            setConfirming(false);
            closeSheet('/repertoar');
          }
        }} />
      </ActionGrid>
    </IslandModal>}
    <View className="flex-row items-center gap-3 rounded-xl border border-line bg-panel px-3">
      <Icon name="search-outline" />
      <TextInput accessibilityLabel="Pretraga repertoara" className="font-sans min-h-12 flex-1 text-base text-copy" placeholder="Pjesma, izvođač ili ritam" placeholderTextColor={colors.dim} value={query} onChangeText={setQuery} />
    </View>
    <View className="flex-row flex-wrap gap-2">{views.map((view) =>
      <Choice key={view.key} title={view.label} selected={by === view.key} onPress={() => setBy(view.key)} />,
    )}</View>
    {groups.length === 0 && (loading ? <LoadingLine label="Učitavamo pjesme…" />
      : <Text className="font-sans text-base text-dim">Nema pjesama za ovaj prikaz.</Text>)}
    {groups.map((group) => <View className="gap-1.5" key={group.label + group.section}>
      <View className="flex-row items-center justify-between">
        <View className="min-w-0 flex-1">
          <Text accessibilityRole="header" className="text-xl font-interface text-copy">{group.label}</Text>
          {!!group.section && <Text className="font-interface text-base text-violet">{group.section}</Text>}
        </View>
        <Pill label={String(group.songs.length)} />
      </View>
      {group.songs.map((song, index) => {
        const original = songChart(song)?.originalKey;
        const key = song.key || original;
        const subtitle = [song.artist, original && song.key && original !== song.key ? `Izvor: ${original}` : ''].filter(Boolean).join(' · ');
        const section = by === 'all' && song.section && group.songs[index - 1]?.section !== song.section;
        return <View key={song.id} className="gap-1.5">
          {section && <View className="mt-3 gap-1">
            {song.rhythm === 'Nepoznat ritam' && <Text className="font-interface text-lg text-copy">Nepoznat ritam</Text>}
            <Text className="font-interface text-base text-violet">{song.section}</Text>
          </View>}
          <Row compact title={song.title} subtitle={subtitle}
          icon="musical-note-outline" trailing={key ? <Pill label={key} /> : undefined}
          onPress={() => router.push({ pathname: '/repertoar/[id]', params: { id: song.id } })} />
        </View>;
      })}
    </View>)}
  </SheetScreen>;
}
