import { useState } from 'react';
import type { SignalTitle } from '../../../../../packages/domain/demo';
import { Pressable, Text, TextInput, View } from 'react-native';
import { signalOptions } from '../../../src/demo';
import { useActivity, type SignalPreset } from '../../../src/activity';
import { IslandModal } from '../../../src/island-modal';
import { Action, ActionGrid, colors, Heading, Icon, LoadingLine, Row, Screen, SignalCard, type IconName } from '../../../src/ui';

const availableIcons: { icon: IconName; label: string }[] = [
  { icon: 'cafe-outline', label: 'Pauza' },
  { icon: 'volume-high-outline', label: 'Glasnije' },
  { icon: 'volume-low-outline', label: 'Tiše' },
  { icon: 'flag-outline', label: 'Zastava' },
  { icon: 'bell', label: 'Zvono' },
  { icon: 'microphone', label: 'Mikrofon' },
  { icon: 'hand', label: 'Ruka' },
  { icon: 'music-stop', label: 'Zaustavi' },
  { icon: 'lightning', label: 'Munja' },
  { icon: 'clock-outline', label: 'Sat' },
];

export default function Signals() {
  const { signals, signal, signalPresets, saveSignalPreset, connectedDemo, connected, busy, error, performance, loading } = useActivity();
  const [selected, setSelected] = useState<SignalTitle>(signalOptions[0].title);
  const [draft, setDraft] = useState<SignalPreset | null>(null);
  const [notice, setNotice] = useState('');
  const options = signalOptions.map(({ title, icon }) => signalPresets?.find((row) => row.slot === title)
    ?? { slot: title, title, icon });
  const activeOption = options.find((option) => option.slot === selected) ?? options[0];
  return <Screen>
    <Heading title="Signali" subtitle="Kratke poruke za dogovor tokom nastupa." />
    <View className="flex-row flex-wrap gap-2">
      {options.map(({ slot, title, icon }) => <SignalCard key={slot} title={title} icon={icon} selected={selected === slot}
        onPress={() => { if (!draft) { setSelected(slot); setNotice(''); } }} />)}
    </View>
    <ActionGrid>
      <Action title="Pošalji signal timu" loading={busy && !draft}
        disabled={!!draft || !performance || (connectedDemo && !connected)} onPress={() => signal(selected)} />
      {saveSignalPreset && <Action title="Uredi signal" secondary icon="pencil" disabled={!!draft || loading || busy}
        onPress={() => { setNotice(''); setDraft(activeOption); }} />}
    </ActionGrid>
    {draft && <IslandModal title="Uredi signal" busy={busy} onClose={() => setDraft(null)}>
      <Text className="text-base font-interface text-copy">Naziv signala</Text>
      <TextInput accessibilityLabel="Naziv signala" value={draft.title} maxLength={40} editable={!busy}
        className="min-h-12 rounded-xl border border-line bg-stage px-3 font-sans text-base text-copy"
        onChangeText={(title) => setDraft({ ...draft, title })} />
      <Text className="text-base font-interface text-copy">Ikonica signala</Text>
      <View className="flex-row flex-wrap gap-2">
        {availableIcons.map(({ icon, label }) => <Pressable key={icon} accessibilityRole="button" accessibilityLabel={label}
          accessibilityState={{ selected: draft.icon === icon }} disabled={busy}
          className={`h-12 w-12 items-center justify-center rounded-xl border ${draft.icon === icon ? 'border-violet bg-[#36203C]' : 'border-line bg-stage'}`}
          onPress={() => setDraft({ ...draft, icon })}>
          <Icon name={icon} color={draft.icon === icon ? colors.violet : colors.copy} size={22} />
        </Pressable>)}
      </View>
      {error && <Text accessibilityRole="alert" className="font-sans text-base text-dim">{error}</Text>}
      <ActionGrid>
        <Action title="Sačuvaj signal" loading={busy} disabled={!draft.title.trim()} onPress={async () => {
          if (await saveSignalPreset?.({ ...draft, title: draft.title.trim() })) {
            setDraft(null);
            setNotice('Signal je ažuriran za cijeli bend.');
          }
        }} />
        <Action title="Odustani" secondary disabled={busy} onPress={() => setDraft(null)} />
      </ActionGrid>
    </IslandModal>}
    {!!notice && <Text accessibilityLiveRegion="polite" className="font-sans text-sm text-live">{notice}</Text>}
    {!loading && !performance && <Text className="font-sans text-base text-dim">Signali se šalju tokom aktivnog nastupa.</Text>}
    {!draft && error && <Text accessibilityRole="alert" className="font-sans text-base text-dim">{error}</Text>}
    <View className="gap-3">
      <Text accessibilityRole="header" className="text-xl font-interface text-copy">Nedavni signali</Text>
      {loading && <LoadingLine label="Učitavamo signale…" />}
      {signals.length === 0 && !!performance && <Text className="font-sans text-base text-dim">Još nema signala.</Text>}
      {signals.map((item) => <Row key={item.id} title={item.title}
        subtitle={[item.by.replace(/\s*·\s*test\s*$/i, ''), item.time].filter(Boolean).join(' · ')}
        icon={item.icon ?? signalOptions.find((option) => option.title === item.title)?.icon ?? 'radio-outline'} />)}
    </View>
  </Screen>;
}
