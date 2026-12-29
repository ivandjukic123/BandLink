import { closeSheet, SheetScreen } from '../../../src/sheet-screen';
import * as DocumentPicker from 'expo-document-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Platform, Text, TextInput, View } from 'react-native';
import { cleanSong, songLimits, type SongFields } from '../../../../../packages/domain/repertoire';

import { useActivity } from '../../../src/activity';
import { ImportStatus } from '../../../src/import-status';
import { useAuth } from '../../../src/auth';
import { supabase } from '../../../src/supabase';
import { Action, ActionGrid, colors, Heading, ImportProgress, Pill, Row } from '../../../src/ui';

const documentTypes = ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
const labels = {
  title: 'Naziv pjesme', artist: 'Izvođač', rhythm: 'Ritam', section: 'Sekcija', key: 'Tonalitet', lyrics: 'Tekst pjesme',
};
const fields = Object.keys(labels) as (keyof typeof labels)[];
type Draft = { songs: SongFields[]; hasMore: boolean; offset: number };
type RowDraft = { fields: SongFields; included: boolean };
type ImportSession = { id: string; songs: SongFields[] };
type Summary = { id: string; inserted: number; skipped: number };

type PreviewRow = { id: string; original: string; title: string; artist: string; existing: boolean };

function ArtistPreview({ repertoire, band }: { repertoire: string; band: string }) {
  const [rows, setRows] = useState<PreviewRow[]>([]);
  const [total, setTotal] = useState<number>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const complete = total === rows.length;
  async function analyze() {
    if (!supabase || busy) return;
    setBusy(true);
    setError(false);
    const current = [...rows];
    try {
      do {
        const { data, error } = await supabase.functions.invoke<{ total: number; rows: PreviewRow[] }>('import-repertoire?preview=1', {
          body: { band, repertoire, offset: current.length },
        });
        if (error || !data || (data.total !== 0 && !data.rows.length) || (total !== undefined && data.total !== total)) throw new Error();
        current.push(...data.rows);
        if (new Set(current.map(row => row.id)).size !== current.length) throw new Error();
        setRows([...current]);
        setTotal(data.total);
        if (current.length === data.total) break;
      } while (true);
    } catch { setError(true); }
    finally { setBusy(false); }
  }
  return <SheetScreen disabled={busy} onClose={() => closeSheet('/repertoar')}>
    <Heading title="Pregled izvođača" subtitle="Probna obrada bez upisa u repertoar." />
    {!complete && <Action title={busy ? 'Obrađujemo…' : rows.length ? 'Nastavi pregled' : 'Napravi pregled'}
      loading={busy} disabled={busy} onPress={() => void analyze()} />}
    {error && <Text className="text-copy">Pregled je prekinut. Nastavi od posljednje grupe.</Text>}
    {total !== undefined && <Text className="text-copy">Pregledano {rows.length} od {total}</Text>}
    {complete && <>
      <Text className="text-copy">Novi izvođači {rows.filter(row => row.artist && !row.existing).length} · Poznati {rows.filter(row => row.existing).length}</Text>
      {rows.map((row, i) => <Text key={row.id} className="text-copy">
        {i + 1}. {row.original}{row.original !== row.title ? ' → ' + row.title : ''} · {row.artist || 'Bez izvođača'}
      </Text>)}
    </>}
  </SheetScreen>;
}

export default function ImportRepertoire() {
  const { membership } = useAuth();
  const { repertoar, pregled } = useLocalSearchParams<{ repertoar?: string; pregled?: string }>();
  const { refresh, repertoires } = useActivity();
  const existing = repertoires.find(list => list.id === repertoar);
  const [file, setFile] = useState<DocumentPicker.DocumentPickerAsset>();
  const [draft, setDraft] = useState<RowDraft[] | null>(null);
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<number | null>(null);
  const [state, setState] = useState<'idle' | 'analyzing' | 'saving'>('idle');
  const [error, setError] = useState('');
  const [summary, setSummary] = useState<Summary | null>(null);
  const working = useRef(false);
  const session = useRef<ImportSession | null>(null);
  const [readCount, setReadCount] = useState(0);
  const [retry, setRetry] = useState(0);
  const selectedCount = draft?.filter((song) => song.included).length ?? 0;
  const busy = state !== 'idle';

  if (pregled === '1' && repertoar && membership) {
    return <ArtistPreview repertoire={repertoar} band={membership.band_id} />;
  }

  async function pickFile() {
    if (working.current) return;
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: documentTypes, multiple: false, copyToCacheDirectory: true });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (!asset || !/\.(pdf|docx)$/i.test(asset.name) || (asset.size ?? 0) > 3 * 1024 * 1024) {
        setError('Izaberi PDF ili DOCX dokument do 3 MB.');
        return;
      }
      session.current = null;
      setReadCount(0);
      setFile(asset);
      setName(asset.name.replace(/\.(pdf|docx)$/i, '').trim().slice(0, 100));
      setDraft(null);
      setSummary(null);
      setEditing(null);
      setError('');
    } catch { setError('Dokument nije moguće izabrati.'); }
  }

  async function analyze() {
    if (!supabase || !membership || !file || working.current) return;
    working.current = true;
    setState('analyzing');
    setError('');
    try {
      const job = session.current ??= {
        id: Platform.OS === 'web' ? crypto.randomUUID() : globalThis.expo.uuidv4(), songs: [],
      };
      let retries = 0;
      for (;;) {
        const body = new FormData();
        body.append('band', membership.band_id);
        body.append('importId', job.id);
        body.append('offset', String(job.songs.length));
        if (Platform.OS === 'web' && file.file) body.append('document', file.file, file.name);
        else body.append('document', {
          uri: file.uri, name: file.name, type: /\.pdf$/i.test(file.name) ? documentTypes[0] : documentTypes[1],
        } as unknown as Blob);
        const { data, error } = await supabase.functions.invoke<Draft>('import-repertoire', { body });
        if (error) {
          const context = 'context' in error ? error.context : undefined;
          const status = context instanceof Response ? context.status : 0;
          if ([0, 422, 502, 504, 546].includes(status) && retries < 2) {
            retries++;
            setRetry(retries);
            await new Promise(resolve => setTimeout(resolve, retries * 1500));
            continue;
          }
          const json = context instanceof Response ? await context.json().catch(() => null) : null;
          if (status === 409) { session.current = null; setReadCount(0); }
          setError(status === 422 ? `Grupa od pjesme ${job.songs.length + 1} nije obrađena ni nakon dva ponavljanja. ${job.songs.length ? 'Izaberi „Nastavi obradu“ za novi pokušaj.' : 'Pokušaj ponovo.'}`
            : status === 401 ? 'Prijavi se ponovo i pokušaj uvoz.'
            : json?.error || 'Obrada je prekinuta. Pokušaj ponovo da nastaviš od posljednje grupe.');
          return;
        }
        if (!data || data.offset !== job.songs.length || !Array.isArray(data.songs)
          || (data.hasMore && !data.songs.length)) throw new Error();
        job.songs.push(...data.songs);
        setRetry(0);
        setReadCount(job.songs.length);
        if (!data.hasMore) break;
        retries = 0;
      }
      if (!job.songs.length) { setError('U dokumentu nisu pronađene pjesme za uvoz.'); return; }
      setDraft(job.songs.map(fields => ({ fields: cleanSong(fields), included: true })));
      session.current = null;
    } catch { setError('Obrada dokumenta trenutno nije dostupna.'); }
    finally { working.current = false; setState('idle'); setRetry(0); }
  }

  async function confirm() {
    if (!supabase || !membership || !draft || working.current) return;
    const title = name.trim().replace(/\s+/g, ' ');
    if (!title) { setError('Upiši naziv novog repertoara.'); return; }
    const songs = draft.filter((row) => row.included).map((row) => cleanSong(row.fields));
    if (!songs.length) return;
    if (songs.some((song) => !song.title)) { setError('Upiši naziv svake izabrane pjesme ili je izostavi.'); return; }
    working.current = true;
    setState('saving');
    setError('');
    try {
      const { data, error } = existing
        ? await supabase.rpc('bandlink_sync_import', { p_repertoire: existing.id, p_songs: songs })
        : await supabase.rpc('bandlink_confirm_import', { p_band: membership.band_id, p_name: title, p_songs: songs });
      if (error) {
        setError(error.code === '42501' ? 'Nemaš pristup repertoaru ovog benda.'
          : error.code === 'PT409' ? 'Repertoar s tim nazivom već postoji. Izaberi drugi naziv.'
          : 'Repertoar nije sačuvan. Pokušaj ponovo.');
        return;
      }
      setSummary(data as Summary);
      setDraft(null);
      setFile(undefined);
      await refresh?.();
    } catch { setError('Upis nije potvrđen. Provjeri listu repertoara prije ponovnog pokušaja.'); }
    finally { working.current = false; setState('idle'); }
  }

  function toggle(i: number) {
    setDraft((current) => current?.map((row, n) => n === i ? { ...row, included: !row.included } : row) ?? null);
  }

  function change(i: number, field: keyof SongFields, text: string) {
    setDraft(current => current?.map((row, n) => n === i
      ? { ...row, fields: { ...row.fields, [field]: text } } : row) ?? null);
  }
  return <SheetScreen keyboard disabled={busy} onClose={() => closeSheet('/repertoar')}>
      <Heading title={existing ? 'Uskladi s dokumentom' : 'Uvezi repertoar'} subtitle={existing
        ? `Izaberi izvorni dokument za „${existing.name}“. Usklađuju se samo prepoznate pjesme. Ručne izmjene teksta, izvođača i tonaliteta imaju prednost.`
        : draft ? 'Pregledaj predloge, ispravi ih i izostavi pjesme koje ne želiš uvesti.'
        : 'Izaberi PDF ili DOCX dokument do 3 MB.'} />
      {!membership && <Text className="font-sans text-base text-dim">Prijavi se u svoj bend da bi uvezao repertoar.</Text>}
      {membership && !draft && !summary && <>
        {!file && <Action title="Izaberi PDF ili DOCX" disabled={busy} onPress={() => void pickFile()} />}
        {file && <View className="gap-4 rounded-2xl border border-line bg-panel p-4">
          <Text className="text-base font-interface text-copy">{file.name}</Text>
          <Text className="font-sans text-base leading-6 text-dim">Dokument će biti poslat OpenAI servisu na obradu. Repertoar se mijenja tek poslije tvoje potvrde.</Text>
          <ActionGrid>
            <Action title="Izaberi drugi dokument" secondary disabled={busy} onPress={() => void pickFile()} />
            <Action title={state === 'analyzing' ? 'Obrađujemo dokument…' : readCount ? 'Nastavi obradu' : 'Napravi nacrt'} disabled={busy} onPress={() => void analyze()} />
          </ActionGrid>
          {state === 'analyzing' && <ImportProgress label={retry
            ? `Ponavljamo obradu od pjesme ${readCount + 1} · pokušaj ${retry} od 2`
            : readCount ? `AI čita dokument · ${readCount} pjesama obrađeno` : 'AI čita dokument…'} />}
        </View>}
      </>}
      {draft && <>
        {!existing && <View className="gap-2">
          <Text className="text-base font-interface text-copy">Naziv novog repertoara</Text>
          <TextInput accessibilityLabel="Naziv novog repertoara" maxLength={100} value={name} onChangeText={setName}
            placeholder="Npr. Svadbeni repertoar" placeholderTextColor={colors.dim} editable={!busy}
            className="font-sans min-h-14 rounded-xl border border-line bg-panel px-4 text-base text-copy" />
        </View>}
        <Text className="font-sans text-sm text-dim">Nakon potvrde BandLink traži tekstove i akorde u svim repertoarima benda, uključujući ovaj uvoz.</Text>
        <Pill label={`Za uvoz: ${selectedCount} od ${draft.length}`} />
        {draft.map((row, i) => <View key={i} className="gap-3">
          <Row title={row.fields.title || 'Pjesma bez naziva'} subtitle={row.included
            ? [row.fields.catalogTitle, row.fields.artist, row.fields.rhythm, row.fields.section, row.fields.key].filter(Boolean).join(' · ') || 'Uključi detalje dodirom'
            : 'Izostavljena iz uvoza'} icon="musical-note-outline"
            onPress={busy ? undefined : () => setEditing(editing === i ? null : i)}
            trailing={<Pill label={row.included ? (editing === i ? 'Zatvori' : 'Uredi') : 'Izostavljena'} />} />
          {editing === i && <View className="gap-4 rounded-2xl border border-line bg-panel p-4">
            {fields.map((field) => <View key={field} className="gap-2">
              <Text className="text-base font-interface text-copy">{labels[field]}</Text>
              <TextInput accessibilityLabel={labels[field]} value={row.fields[field]} editable={!busy}
                onChangeText={(text) => change(i, field, text)} multiline={field === 'lyrics'}
                textAlignVertical={field === 'lyrics' ? 'top' : 'center'} maxLength={songLimits[field]}
                className={`rounded-xl border border-line bg-stage px-4 py-3 text-base text-copy ${field === 'lyrics' ? 'min-h-32' : 'min-h-14'}`} />
            </View>)}
            <Action title={row.included ? 'Izostavi pjesmu' : 'Uključi pjesmu'} secondary disabled={busy} onPress={() => toggle(i)} />
          </View>}
        </View>)}
        <Action title={state === 'saving' ? 'Čuvamo repertoar…' : `${existing ? 'Potvrdi usklađivanje' : 'Potvrdi uvoz'} (${selectedCount})`}
          loading={state === 'saving'} disabled={!selectedCount || busy} onPress={() => void confirm()} />
      </>}
      {summary && <View accessibilityLiveRegion="polite" className="gap-3 rounded-2xl border border-line bg-panel p-5">
        <Heading title="Repertoar je sačuvan" />
        <ImportStatus repertoire={summary.id} />
        <Text className="font-sans text-base text-copy">{existing ? 'Usklađeno' : 'Dodato'}: {summary.inserted} · Preskočeno: {summary.skipped}</Text>
        <Action title="Otvori repertoar" onPress={() => router.replace({ pathname: '/repertoar/lista', params: { repertoar: summary.id } })} />
      </View>}
      {error && <Text className="font-sans text-base leading-6 text-dim" accessibilityRole="alert">{error}</Text>}
    </SheetScreen>;
}
