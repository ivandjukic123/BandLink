import { closeSheet, SheetScreen } from '../../../src/sheet-screen';
import { router, useLocalSearchParams } from 'expo-router';
import { Text, View } from 'react-native';
import { nextStatuses } from '../../../../../packages/domain/model';
import { useActivity } from '../../../src/activity';
import { OrderStatus, orderTitleColor } from '../../../src/order-status';
import { matchOrderSongs } from '../../../src/order-song';
import { Action, ActionGrid, Heading, Row } from '../../../src/ui';

const actions = { new: 'Na čekanje', accepted: 'Prihvati', played: 'Prihvaćena', rejected: 'Odbij' };

export default function OrderDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { orders, songs, repertoires, update, connectedDemo, connected, busy, error, loading } = useActivity();
  const order = orders.find((item) => item.id === id);
  const orderedMatches = order ? matchOrderSongs(order.title, songs, repertoires) : [];
  const openSong = (songId: string) => router.push({ pathname: '/repertoar/[id]', params: { id: songId, zahtjev: id } });
  return <SheetScreen onClose={() => closeSheet('/narudzbe')}>
    {order ? <>
      <Heading title={order.title} titleColor={orderTitleColor(order.status)} subtitle={order.time} />
      <OrderStatus status={order.status} />
      <ActionGrid>
        {nextStatuses(order.status).map((status) =>
          <Action key={status} title={actions[status]} secondary={status === 'rejected'}
            disabled={busy || (connectedDemo && !connected)} onPress={() => update(order.id, status)} />,
        )}
        {orderedMatches.length === 1 && <Action title="Otvori pjesmu iz repertoara" secondary icon="musical-note-outline"
          onPress={() => openSong(orderedMatches[0].id)} />}
      </ActionGrid>
      {orderedMatches.length > 1 && <View className="gap-3">
        <Text accessibilityRole="header" className="text-xl font-interface text-copy">Pjesme u repertoaru</Text>
        {orderedMatches.map((song) => <Row key={song.id} title={song.artist || song.title}
          subtitle={repertoires.find((item) => item.id === song.repertoireId)?.name}
          icon="musical-note-outline" onPress={() => openSong(song.id)} />)}
      </View>}
      {error && <Text accessibilityRole="alert" className="font-sans text-base text-dim">{error}</Text>}
    </> : <Heading title={loading || (connectedDemo && !connected) ? 'Učitavanje narudžbe…' : 'Narudžba nije pronađena'} />}
  </SheetScreen>;
}
