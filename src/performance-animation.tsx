import { useIsFocused } from '@react-navigation/native';
import LottieView from 'lottie-react-native';
import { View } from 'react-native';

const musicGroup = require('../assets/music-group.bandlink.json');
const musicAtRest = require('../assets/music-at-rest.bandlink.json');

export function PerformanceAnimation({ active }: { active: boolean }) {
  const focused = useIsFocused();
  return <View aria-hidden pointerEvents="none" style={{ position: 'absolute', alignSelf: 'center', bottom: 0,
    width: '100%', maxWidth: 356, aspectRatio: 1, transform: [{ translateY: active ? '17%' : '13%' }] }}>
    {focused && <LottieView key={String(active)} source={active ? musicGroup : musicAtRest}
      autoPlay loop resizeMode="contain" style={{ width: '100%', height: '100%' }} />}
  </View>;
}
