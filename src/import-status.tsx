import { useFocusEffect } from 'expo-router';
import { ArrowDownIcon } from 'phosphor-react-native/src/icons/ArrowDown';
import { CheckIcon } from 'phosphor-react-native/src/icons/Check';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { cancelAnimation, ReduceMotion, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { colors, fonts } from './theme';
import { useActivity } from './activity';
import { supabase } from './supabase';

type Status = { total: number; remaining: number; filled: number; seen: boolean; withText?: number };

export function useImportStatus(repertoire: string, opened = false) {
  const [status, setStatus] = useState<Status>();
  const { refresh } = useActivity();
  const reload = useRef(refresh);
  reload.current = refresh;
  useFocusEffect(useCallback(() => {
    if (!supabase) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let wasPending = false;
    async function check() {
      const { data, error } = await supabase!.rpc('bandlink_import_status', { p_repertoire: repertoire })
        .abortSignal(controller.signal);
      if (controller.signal.aborted) return;
      if (error || data?.remaining) timer = setTimeout(check, 5000);
      if (!data || !data.total) { if (!error) setStatus(undefined); return; }
      if (opened && !wasPending && !data.remaining && !data.seen) {
        await supabase!.rpc('bandlink_mark_import_read', { p_repertoire: repertoire });
        if (controller.signal.aborted) return;
      }
      setStatus(data);
      if (wasPending && !data.remaining) void reload.current?.();
      wasPending = data.remaining > 0;
    }
    void check();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [repertoire, opened]));
  return status && {
    ...status,
    percent: Math.floor(100 * (status.total - status.remaining) / status.total),
  };
}

export function ImportBadge({ complete }: { complete: boolean }) {
  const lift = useSharedValue(0);
  useEffect(() => {
    if (complete) return;
    lift.value = withRepeat(withTiming(1, { duration: 530, reduceMotion: ReduceMotion.Never }),
      -1, true, undefined, ReduceMotion.Never);
    return () => cancelAnimation(lift);
  }, [complete, lift]);
  const motion = useAnimatedStyle(() => ({ transform: [{ translateY: lift.value * 4 - 2 }] }));
  return <View aria-hidden pointerEvents="none" style={{
    position: 'absolute', right: -4, bottom: -4, width: 21, height: 21, borderRadius: 11,
    backgroundColor: complete ? colors.live : colors.violet, borderWidth: 2, borderColor: colors.panel,
    alignItems: 'center', justifyContent: 'center',
  }}>
    {complete ? <CheckIcon size={12} weight="bold" color={colors.stage} />
      : <Animated.View style={motion}><ArrowDownIcon size={12} weight="bold" color={colors.violetInk} /></Animated.View>}
  </View>;
}

export function ImportStatus({ repertoire, opened = false }: { repertoire: string; opened?: boolean }) {
  const status = useImportStatus(repertoire, opened);
  if (!status) return null;
  const done = !status.remaining;
  return <View className="gap-2">
    <View className="flex-row items-center justify-between gap-2">
      <Text accessibilityLiveRegion="polite" className="min-w-0 flex-1 font-sans text-sm text-dim">
        {done && status.withText !== undefined ? `Tekst ima ${status.withText} od ${status.total} pjesama`
          : done ? status.filled ? `Dopunjeno ${status.filled} od ${status.total} pjesama`
          : `Pregledano ${status.total} · bez novih podataka iz repertoara benda`
          : `Dopuna · pregledano ${status.total - status.remaining} od ${status.total}`}
      </Text>
      <Text style={{ color: done ? colors.live : colors.violet, fontFamily: fonts.medium }}>{status.percent}%</Text>
    </View>
    {!done && <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: status.percent }}
      className="h-1 overflow-hidden rounded-full bg-[#3D2C3B]">
      <View style={{ width: `${status.percent}%`, height: '100%', backgroundColor: colors.violet }} />
    </View>}
  </View>;
}
