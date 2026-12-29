import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { validateTitle } from '../../../../../packages/domain/model';
import { useActivity } from '../../../src/activity';
import { IslandModal } from '../../../src/island-modal';
import { matchOrderSongs } from '../../../src/order-song';
import { OrderStatus, orderTitleColor } from '../../../src/order-status';
import { Action, ActionGrid, colors, Heading, Icon, LoadingLine, Row, Screen } from '../../../src/ui';

export default function Orders() {
  const { orders, songs, repertoires, connectedDemo, connected, performance, loading, busy, error, addManualOrder } = useActivity();
  const [editingShow, setEditingShow] = useState<string>();
  const [title, setTitle] = useState('');
  const editing = Boolean(performance && editingShow === performance.id);
  const clean = validateTitle(title);
  const canAdd = !!addManualOrder;

  function close() {
    setEditingShow(undefined);
    setTitle('');
  }

  async function save() {
    if (!clean || busy || !editing) return;
    if (await addManualOrder?.(clean)) close();
  }

  return <Screen>
    <View className="flex-row items-start justify-between gap-2">
      <View className="min-w-0 flex-1"><Heading title="Narudžbe" subtitle="Pregledaj zahtjeve i ažuriraj njihov status." /></View>
      {canAdd && <Pressable accessibilityRole="button" accessibilityLabel="Dodaj narudžbu"
        accessibilityState={{ disabled: !performance || editing, expanded: editing }}
        disabled={!performance || editing} onPress={() => { setTitle(''); setEditingShow(performance?.id); }}
        className={`h-11 w-11 items-center justify-center rounded-xl border border-line bg-panel ${!performance ? 'opacity-50' : ''}`}>
        <Icon name="plus" size={22} />
      </Pressable>}
    </View>
    {editing && <IslandModal title="Dodaj narudžbu" busy={busy} onClose={close}>
      <Text className="font-interface text-base text-copy">Naziv pjesme</Text>
      <TextInput accessibilityLabel="Naziv pjesme" autoFocus value={title} editable={!busy} maxLength={120}
        placeholder="Npr. Noćni valcer" placeholderTextColor={colors.dim} onChangeText={setTitle}
        onSubmitEditing={() => void save()} className="min-h-12 rounded-xl border border-line bg-stage px-3 font-sans text-base text-copy" />
      {!!error && <Text accessibilityRole="alert" className="font-sans text-sm text-danger">{error}</Text>}
      <ActionGrid>
        <Action title="Sačuvaj narudžbu" loading={busy} disabled={!clean} onPress={() => void save()} />
        <Action title="Odustani" secondary disabled={busy} onPress={close} />
      </ActionGrid>
    </IslandModal>}
    {!editing && !!error && <Text accessibilityRole="alert" className="font-sans text-sm text-danger">{error}</Text>}
    <View className="gap-3">
      {(loading || (connectedDemo && !connected)) && <LoadingLine label="Učitavamo narudžbe…" />}
      {!loading && (!performance || (orders.length === 0 && (!connectedDemo || connected))) && <View className="gap-3 rounded-[24px] border border-line bg-panel p-5">
        <Icon name="file-tray-outline" size={25} />
        <Text className="font-sans text-base text-dim">{performance ? 'Još nema narudžbi.' : 'Trenutno nema aktivnog nastupa.'}</Text>
      </View>}
      {orders.map((order) => {
        const match = matchOrderSongs(order.title, songs, repertoires)[0];
        return <Row key={order.id} icon={order.source === 'Uživo' ? 'microphone-stage' : 'musical-note-outline'}
          title={order.title} titleColor={orderTitleColor(order.status)} subtitle={order.time} trailing={<OrderStatus status={order.status} />}
          onPress={() => match
            ? router.push({ pathname: '/repertoar/[id]', params: { id: match.id, zahtjev: order.id, izListe: '1' } })
            : router.push({ pathname: '/narudzbe/[id]', params: { id: order.id } })} />;
      })}
    </View>
  </Screen>;
}
