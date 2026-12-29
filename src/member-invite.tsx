import { useState } from 'react';
import { Platform, Share, Text, View } from 'react-native';
import { IslandModal } from './island-modal';
import { supabase } from './supabase';
import { Action, ActionGrid, Row } from './ui';

const bandLink = 'https://bandlink-bend.pages.dev/';

export function MemberInvite({ bandId, bandName }: { bandId: string; bandName: string }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function createInvite() {
    if (!supabase || busy) return;
    setMessage('');
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc('bandlink_invite_member', { p_band: bandId });
      if (error || typeof data !== 'string' || !data) throw new Error();
      setCode(data);
    } catch {
      setMessage('Pozivnica nije kreirana. Pokušaj ponovo.');
    } finally {
      setBusy(false);
    }
  }

  const invitation = [
    `Pridruži se bendu „${bandName}“ u BandLinku.`,
    `Otvori ${bandLink} i prijavi se preko Googlea ili e-poštom.`,
    'Izaberi „Pridruži se bendu“ i unesi svoje ime, poziciju i ovaj kod.',
    code,
    'Kod važi 24 sata i može se iskoristiti jednom.',
  ].join('\n');
  const canShare = Platform.OS !== 'web' || typeof navigator.share === 'function';

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setMessage(text === code ? 'Kod je kopiran.' : 'Pozivnica je kopirana. Zalijepi je u poruku.');
    } catch {
      setMessage('Označi kod i kopiraj ga ručno.');
    }
  }

  async function shareInvite() {
    setMessage('');
    if (!canShare) return copy(invitation);
    try {
      if (Platform.OS === 'web') await navigator.share({ text: invitation });
      else await Share.share({ message: invitation });
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return;
      if (Platform.OS === 'web') return copy(invitation);
      setMessage('Dijeljenje nije uspjelo. Pokušaj ponovo.');
    }
  }

  return <>
    <Row title="Pozovi člana" icon="plus" onPress={() => void createInvite()}
      trailing={busy ? <Text className="text-dim">…</Text> : undefined} />
    {!code && !!message && <Text accessibilityRole="alert" className="text-sm text-danger">{message}</Text>}
    {!!code && <IslandModal title="Pozovi člana" onClose={() => { setCode(''); setMessage(''); }}>
      <Text className="font-interface text-lg text-copy">{bandName}</Text>
      <Text className="font-sans text-base text-dim">Pošalji svakom članu poseban kod. Važi 24 sata i može se iskoristiti jednom.</Text>
      <View className="rounded-xl bg-stage p-4">
        <Text selectable className="font-interface text-base text-copy" style={{ textAlign: 'center' }}>{code}</Text>
      </View>
      <ActionGrid>
        <Action title={canShare ? 'Podijeli pozivnicu' : 'Kopiraj pozivnicu'} onPress={() => void shareInvite()} />
        {Platform.OS === 'web' && <Action title="Kopiraj kod" secondary onPress={() => void copy(code)} />}
      </ActionGrid>
      <Action title="Novi kod" secondary loading={busy} onPress={() => void createInvite()} />
      {!!message && <Text accessibilityLiveRegion="polite" className="text-sm text-dim">{message}</Text>}
    </IslandModal>}
  </>;
}
