import { useCallback, useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, PanResponder, Platform, useWindowDimensions, type ScrollView, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';

const nativeDriver = Platform.OS !== 'web';

export function useSheetDrag(onClose: () => void, disabled: boolean, distance: number) {
  const position = useRef(new Animated.Value(0)).current;
  const { height } = useWindowDimensions();
  const options = useRef({ onClose, disabled, distance, height });
  options.current = { onClose, disabled, distance, height };
  const closing = useRef(false);

  useEffect(() => () => position.stopAnimation(), [position]);

  const responder = useMemo(() => {
    const reset = () => {
      Animated.spring(position, {
        toValue: 0, damping: 24, stiffness: 280, mass: 0.85, useNativeDriver: nativeDriver,
      }).start();
    };
    return PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, { dx, dy, numberActiveTouches }) =>
        !options.current.disabled && !closing.current && numberActiveTouches === 1
        && dy > 5 && dy > Math.abs(dx),
      onPanResponderGrant: () => position.stopAnimation(),
      onPanResponderMove: (_, { dy }) => position.setValue(Math.max(0, dy)),
      onPanResponderTerminate: reset,
      onPanResponderRelease: (_, { dy, vy }) => {
        const { disabled, distance, height } = options.current;
        if (disabled || (dy < distance && !(dy > 28 && vy > 0.65))) {
          reset();
          return;
        }
        closing.current = true;
        Animated.timing(position, {
          toValue: height + 24, duration: 210, easing: Easing.out(Easing.cubic), useNativeDriver: nativeDriver,
        }).start(({ finished }) => {
          if (!finished) return;
          if (options.current.disabled) {
            closing.current = false;
            reset();
          } else {
            options.current.onClose();
          }
        });
      },
    });
  }, [position]);

  return {
    handle: responder.panHandlers,
    translateY: position,
    backdropOpacity: position.interpolate({ inputRange: [0, distance * 2.4], outputRange: [1, 0], extrapolate: 'clamp' }),
    dismiss: () => { if (!options.current.disabled && !closing.current) options.current.onClose(); },
  };
}

export function useSheetScroll(handle: ReturnType<typeof useSheetDrag>['handle']) {
  const offset = useRef(0);
  const startedAtTop = useRef(true);
  const cleanup = useRef<() => void>(undefined);
  const scrollRef = useCallback((scroll: ScrollView | null) => {
    cleanup.current?.();
    if (Platform.OS !== 'web' || !scroll) return;
    const node = scroll.getScrollableNode() as unknown as HTMLElement;
    let x = 0;
    let y = 0;
    let atTop = false;
    const start = (event: TouchEvent) => {
      const touch = event.touches[0];
      x = touch.clientX;
      y = touch.clientY;
      atTop = node.scrollTop <= 1;
    };
    const move = (event: TouchEvent) => {
      const touch = event.touches[0];
      const delta = touch.clientY - y;
      if (event.cancelable && atTop && event.touches.length === 1 && delta > 5 && delta > Math.abs(touch.clientX - x)) event.preventDefault();
    };
    node.addEventListener('touchstart', start, { passive: true });
    node.addEventListener('touchmove', move, { passive: false });
    cleanup.current = () => {
      node.removeEventListener('touchstart', start);
      node.removeEventListener('touchmove', move);
    };
  }, []);
  return {
    responder: {
      ...handle,
      onStartShouldSetResponderCapture: () => {
        startedAtTop.current = offset.current <= 1;
        return false;
      },
      onMoveShouldSetResponderCapture: (event: Parameters<NonNullable<typeof handle.onMoveShouldSetResponderCapture>>[0]) =>
        startedAtTop.current && offset.current <= 1 && (handle.onMoveShouldSetResponderCapture?.(event) ?? false),
    },
    scroll: {
      ref: scrollRef,
      scrollEventThrottle: 16,
      bounces: false,
      onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => { offset.current = event.nativeEvent.contentOffset.y; },
    },
  };
}
