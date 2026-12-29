import { closeSheet, SheetScreen } from '../../../src/sheet-screen';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { cleanSong, emptySong, songLimits, type RepertoireSong, type SongFields } from '../../../../../packages/domain/repertoire';
import { useActivity } from '../../../src/activity';
import { Action, ActionGrid, colors, Heading, LoadingLine } from '../../../src/ui';

const fields: { name: keyof SongFields; label: string; placeholder: string }[] = [
  { name: 'title', label: 'Naziv pjesme', placeholder: 'Npr. Noćni valcer' },
  { name: 'artist', label: 'Izvođač', placeholder: 'Upiši izvođača' },
  { name: 'rhythm', label: 'Ritam', placeholder: 'Npr. Valcer, Rumba ili Kolo' },
  { name: 'key', label: 'Tonalitet benda', placeholder: 'Npr. Am ili Dm' },
  { name: 'lyrics', label: 'Tekst pjesme', placeholder: 'Upiši ili nalijepi tekst pjesme' },
];

export default function SongEditor() {
  const { id, repertoar } = useLocalSearchParams<{ id?: string; repertoar?: string }>();
  const { songs, repertoires, loading } = useActivity();
  const [saving, setSaving] = useState(false);
  const song = id ? songs.find((item) => item.id === id) : undefined;
  const repertoireId = song?.repertoireId ?? repertoar;
  const missingSong = Boolean(id && !song);
  const close = () => closeSheet('/repertoar');
  return <SheetScreen keyboard disabled={saving} onClose={close}>
    {!missingSong && repertoireId && repertoires.some((list) => list.id === repertoireId)
      ? <SongForm key={id ?? repertoireId} song={song} repertoireId={repertoireId}
        saving={saving} setSaving={setSaving} onClose={close} />
      : loading ? <LoadingLine label={missingSong ? 'Učitavamo pjesmu…' : 'Učitavamo repertoar…'} />
      : <Heading title={missingSong ? 'Pjesma nije pronađena' : 'Prvo izaberi repertoar'} />}
  </SheetScreen>;
}

function SongForm({ song, repertoireId, saving, setSaving, onClose }: {
  song?: RepertoireSong; repertoireId: string; saving: boolean;
  setSaving: (saving: boolean) => void; onClose: () => void;
}) {
  const { saveSong, busy } = useActivity();
  const [draft, setDraft] = useState<SongFields>(song ?? emptySong);
  const [error, setError] = useState('');
  const pending = useRef(false);

  async function save() {
    if (pending.current || busy) return;
    const clean = cleanSong(draft);
    if (!clean.title) {
      setError('Upiši naziv pjesme.');
      return;
    }
    const overLimit = fields.find(({ name }) => [...(clean[name] || '')].length > songLimits[name]);
    if (overLimit) {
      setError(`${overLimit.label} može imati najviše ${songLimits[overLimit.name]} znakova.`);
      return;
    }
    pending.current = true;
    setSaving(true);
    setError('');
    try {
      const result = await saveSong(repertoireId, song?.id ?? null, clean);
      if (result.ok) {
        router.dismissTo({ pathname: '/repertoar/[id]', params: { id: result.id, ...(song ? {} : { dopuni: '1' }) } });
      } else setError(result.error);
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  return <>
      <Heading title={song ? 'Uredi pjesmu' : 'Dodaj pjesmu'} subtitle="Naziv pjesme je obavezan. Ostala polja možeš popuniti kasnije." />
      <View className="gap-5">
        {fields.map(({ name, label, placeholder }) => {
          const multiline = name === 'lyrics';
          return <View key={name} className="gap-2">
            <Text className="text-base font-interface text-copy">{label}</Text>
            <TextInput accessibilityLabel={label} value={draft[name]} maxLength={songLimits[name]}
              onChangeText={(value) => setDraft((current) => ({ ...current, [name]: value }))}
              multiline={multiline} textAlignVertical={multiline ? 'top' : 'center'}
              placeholder={placeholder} placeholderTextColor={colors.dim} editable={!saving}
              className={`rounded-xl border border-line bg-panel px-4 py-3 text-base text-copy ${multiline ? 'min-h-36' : 'min-h-14'}`} />
          </View>;
        })}
      </View>
      {error && <Text className="font-sans text-base leading-6 text-dim" accessibilityRole="alert">{error}</Text>}
      <ActionGrid>
        <Action title={saving ? 'Čuvamo pjesmu…' : 'Sačuvaj pjesmu'} loading={saving} disabled={busy || saving} onPress={() => void save()} />
        <Action title="Odustani" secondary disabled={saving} onPress={onClose} />
      </ActionGrid>
    </>;
}
