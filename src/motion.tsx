import { useEffect, useRef, type ReactNode } from 'react';
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';

export function SelectionMotion({ selected, children }: { selected: boolean; children: ReactNode }) {
  const previous = useRef(selected);
  const scale = useSharedValue(1);
  useEffect(() => {
    if (selected !== previous.current) {
      scale.value = withSequence(ReduceMotion.Never,
        withTiming(selected ? 1.22 : 0.88, { duration: 100, reduceMotion: ReduceMotion.Never }),
        withTiming(1, { duration: 160, reduceMotion: ReduceMotion.Never }));
    }
    previous.current = selected;
  }, [selected, scale]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

export function TabTrack(_props: { index: number }) {
  return null;
}

export function PageMotion({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

export const webMotion = false;
