import { Text, View } from 'react-native';
import { statusLabels, type Status } from '../../../packages/domain/model';
import { colors } from './theme';

const tones = {
  new: { text: '#F9D28F', background: '#392D1E' },
  accepted: { text: colors.live, background: '#1D3028' },
  played: { text: colors.live, background: '#1D3028' },
  rejected: { text: colors.danger, background: '#392229' },
};

export const orderTitleColor = (status: Status) => tones[status].text;

export function OrderStatus({ status }: { status: Status }) {
  const tone = tones[status];
  return <View className="self-start rounded-full px-3 py-1.5" style={{ backgroundColor: tone.background }}>
    <Text className="font-interface text-sm" style={{ color: tone.text }}>{statusLabels[status]}</Text>
  </View>;
}
