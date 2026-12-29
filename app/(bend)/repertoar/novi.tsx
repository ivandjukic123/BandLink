import { closeSheet, SheetScreen } from '../../../src/sheet-screen';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { useActivity } from '../../../src/activity';
import { Action, ActionGrid, colors, Heading } from '../../../src/ui';

export default function NewRepertoire() {
  const { createRepertoire, busy } = useActivity();
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const pending = useRef(false);

  async function save() {
    const clean = name.trim().replace(/\s+/g, ' ');
    if (!clean || busy || pending.current) return;
    pending.current = true;
    setError('');
    try {
      const result = await createRepertoire(clean);
      if (result.ok) router.replace({ pathname: '/repertoar/lista', params: { repertoar: result.id } });
      else setError(result.error);
    } finally { pending.current = false; }
  }

  return <SheetScreen disabled={busy} onClose={() => closeSheet('/repertoar')}>
    <Heading title="Novi repertoar" subtitle="Daj mu naziv pa dodaj pjesme." />
    <View className="gap-2">
      <Text className="text-base font-interface text-copy">Naziv repertoara</Text>
      <TextInput accessibilityLabel="Naziv repertoara" maxLength={100} value={name} onChangeText={setName}
        placeholder="Npr. Svadbeni repertoar" placeholderTextColor={colors.dim} onSubmitEditing={() => void save()}
        className="min-h-14 rounded-xl border border-line bg-panel px-4 text-base text-copy" />
    </View>
    {error && <Text accessibilityRole="alert" className="font-sans text-base text-dim">{error}</Text>}
    <ActionGrid>
      <Action title="Napravi repertoar" disabled={busy || !name.trim()} onPress={() => void save()} />
      <Action title="Odustani" secondary disabled={busy} onPress={() => closeSheet('/repertoar')} />
    </ActionGrid>
  </SheetScreen>;
}
