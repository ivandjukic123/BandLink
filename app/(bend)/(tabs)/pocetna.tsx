import { PresentAvatars } from '../../../src/present-avatars';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { cancelAnimation, Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { band } from '../../../../../packages/domain/demo';
import { useActivity } from '../../../src/activity';
import { useAuth } from '../../../src/auth';
import { Action, ActionGrid, colors, fonts, Heading, Icon, Screen } from '../../../src/ui';
import { BandGlyph, BrandMark, type BrandGlyph } from '../../../src/brand';
import { PerformanceAnimation } from '../../../src/performance-animation';

const showTime = new Intl.DateTimeFormat('sr-Latn-ME', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Podgorica' });

function LiveIndicator() {
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = withRepeat(withTiming(1, { duration: 1250, easing: Easing.out(Easing.cubic),
      reduceMotion: ReduceMotion.Never }), -1, false, undefined, ReduceMotion.Never);
    return () => cancelAnimation(progress);
  }, [progress]);
  const pulse = useAnimatedStyle(() => ({
    opacity: 0.55 * (1 - progress.value),
    transform: [{ scale: 1 + progress.value * 1.15 }],
  }));
  return <View aria-hidden className="h-2 w-2 rounded-full bg-live">
    <Animated.View testID="active-performance-pulse"
      style={[StyleSheet.absoluteFillObject, { backgroundColor: colors.live, borderRadius: 4 }, pulse]} />
  </View>;
}

function Metric({ title, value, icon, onPress }: {
  title: string; value?: number; icon: BrandGlyph | 'qr-code'; onPress: () => void;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={value === undefined ? title : `${title}, ${value}`} onPress={onPress}
    className="min-h-[132px] min-w-0 flex-1 justify-between overflow-hidden rounded-[23px] border border-line bg-panel p-3 active:opacity-75">
    <View pointerEvents="none" aria-hidden testID="home-metric-art"
      style={{ position: 'absolute', right: -26, bottom: -32, opacity: 0.65 }}>
      {icon === 'qr-code' ? <Icon name={icon} size={122} weight="thin" />
        : <BandGlyph name={icon} color={colors.violet} size={122} strokeWidth={0.72} />}
    </View>
    <Text className="font-interface text-sm leading-[18px] text-copy">{title}</Text>
    {value === undefined
      ? <View className="h-8 w-8 items-center justify-center rounded-full bg-[#342046]"><Icon name="chevron-forward" color={colors.copy} size={15} /></View>
      : <Text style={{ alignSelf: 'flex-start', fontFamily: fonts.display, fontSize: 34, lineHeight: 36, letterSpacing: -1.3, color: colors.copy,
        backgroundColor: colors.panel, borderRadius: 6 }}>{value}</Text>}
  </Pressable>;
}

export default function Home() {
  const activity = useActivity();
  const { orders, signals, songs, performance, mode, loading, busy, error, start, end } = activity;
  const { membership } = useAuth();
  const [venue, setVenue] = useState('');
  const [confirmEnd, setConfirmEnd] = useState(false);
  const online = orders.filter((order) => order.source === 'Online' && order.status === 'new').length;
  const isLive = mode === 'supabase';
  const avatars = activity.presentMembers?.length
    ? <PresentAvatars members={activity.presentMembers} /> : null;
  const presenceSpace = avatars ? 44 + 25 * (Math.min(activity.presentMembers?.length ?? 0, 4) - 1) : 0;

  return <Screen>
    <View className="flex-row items-center gap-3">
      <BrandMark />
      <View className="min-w-0 flex-1">
        <Text className="font-sans text-xs text-dim">BandLink</Text>
        <Text className="font-interface text-lg text-copy">{membership?.bands.name ?? band}</Text>
      </View>
      {isLive && <View className="flex-row gap-1.5">
        <Pressable accessibilityRole="button" accessibilityLabel="Profil" onPress={() => router.push('/pocetna/profil')}
          className="h-11 w-11 items-center justify-center rounded-xl border border-line bg-panel active:opacity-70">
          <Icon name="profile" color={colors.copy} size={21} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Podešavanja" onPress={() => router.push('/pocetna/podesavanja')}
          className="h-11 w-11 items-center justify-center rounded-xl border border-line bg-panel active:opacity-70">
          <Icon name="settings" color={colors.copy} size={21} />
        </Pressable>
      </View>}
    </View>
    <Heading title="Početna" subtitle={isLive ? `Zdravo, ${membership?.display_name ?? ''}` : 'Dobro veče, Marko'} />
    <LinearGradient colors={['#2A1639', '#582D59', '#93486F']} start={{ x: 0.05, y: 0 }} end={{ x: 1, y: 1 }}
      style={{ minHeight: performance ? 246 : 214, borderRadius: 30, borderWidth: 1, borderColor: '#684360', paddingHorizontal: 19,
        paddingTop: 19, paddingBottom: 16, gap: 6, overflow: 'hidden' }}>
      {(!loading || !!performance) && <PerformanceAnimation active={!!performance} />}
      <LinearGradient pointerEvents="none" colors={['#2A1639F2', '#462348D9', '#54284E38', '#54284E00']}
        locations={[0, 0.33, 0.62, 0.84]} style={StyleSheet.absoluteFillObject} />
      <View className="flex-row flex-wrap items-center justify-between gap-2">
        <Text className="font-interface text-sm text-[#FBE7F5]">Nastup</Text>
        {performance && <View className="flex-row items-center gap-2 self-start rounded-full bg-[#351E39] px-3 py-2">
          <LiveIndicator />
          <Text className="font-interface text-xs text-[#FBE7F5]">Aktivni nastup</Text>
        </View>}
      </View>
      <Text accessibilityRole="header" style={{ fontFamily: fonts.display, fontSize: 32, lineHeight: 36, letterSpacing: -1.2, color: colors.copy }}>
        {performance?.venue ?? (loading ? 'Učitavanje nastupa…' : 'Nema aktivnog nastupa')}
      </Text>
      {performance && <View className="flex-row items-center gap-2"><Icon name="time-outline" color={colors.onHero} size={16} />
        <Text className="font-sans text-sm text-[#FBE7F5]">{performance.startedAt ? `Počeo u ${showTime.format(new Date(performance.startedAt))}` : '21:00 – 01:00'}</Text>
      </View>}
      <View style={{ flex: 1 }} />
      {performance ? <>
      {end && (confirmEnd ? <>
        <Text className="font-sans text-base leading-6 text-copy">Završetkom nastupa zatvaraš primanje narudžbi i slanje signala.</Text>
        <ActionGrid>
          <Action title="Potvrdi završetak" disabled={busy} onPress={async () => { if (await end?.()) setConfirmEnd(false); }} />
          <Action title="Odustani" secondary disabled={busy} onPress={() => setConfirmEnd(false)} />
        </ActionGrid>
      </> : null)}
      </> : <View className="gap-3">
      {!loading && start && <>
        <Text className="text-base font-interface text-copy">Naziv lokacije</Text>
        <TextInput accessibilityLabel="Naziv lokacije" value={venue} onChangeText={setVenue} maxLength={120}
          placeholder="Npr. Restoran Stari Grad" placeholderTextColor={colors.dim}
          className="min-h-14 rounded-[19px] border border-[#AD729E] bg-[#291A32]/[0.62] px-4 font-sans text-base text-copy" />
        <View style={{ position: 'relative', paddingRight: presenceSpace }}>
          <Action title="Pokreni nastup" disabledOpacity={0.8} disabled={busy || !venue.trim()} onPress={async () => { if (await start?.(venue.trim())) setVenue(''); }} />
          {avatars && <View style={{ position: 'absolute', right: 0, bottom: 2 }}>{avatars}</View>}
        </View>
      </>}
      </View>}
      {performance && end && !confirmEnd ? <View className="flex-row flex-wrap items-end justify-between gap-2">
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy }} disabled={busy}
          onPress={() => setConfirmEnd(true)}
          className={`min-h-11 shrink items-center justify-center rounded-[16px] border border-[#DAA2E2]/50 bg-[#66327B]/[0.68] px-4 py-2 active:bg-[#7E4299]/[0.82] ${busy ? 'opacity-55' : ''}`}>
          <Text className="font-interface text-sm text-copy">Završi nastup</Text>
        </Pressable>
        {avatars}
      </View> : (performance || loading || !start) ? avatars : null}
    </LinearGradient>
    {error && <View className="gap-3">
      <Text accessibilityRole="alert" className="font-sans text-base text-dim">{error}</Text>
      {activity.refresh && <Action title="Osvježi podatke" secondary onPress={activity.refresh} />}
    </View>}
    <View className="gap-2.5">
      <View className="flex-row gap-2.5">
        <Metric title="Naručene (online)" value={online} icon="orders" onPress={() => router.navigate('/narudzbe')} />
        <Metric title="Repertoar" value={songs.length} icon="library" onPress={() => router.navigate('/repertoar')} />
      </View>
      <View className="flex-row gap-2.5">
        <Metric title="Nedavni signali" value={signals.length} icon="signals" onPress={() => router.navigate('/signali')} />
        {isLive && <Metric title="QR kod benda" icon="qr-code" onPress={() => router.push('/pocetna/qr')} />}
      </View>
    </View>
    <Text className="font-sans text-sm text-dim" accessibilityLiveRegion="polite">
      {isLive ? (activity.connected ? 'Ažuriranje u stvarnom vremenu je uključeno.' : 'Povezivanje za ažuriranja uživo…')
        : (activity.connectedDemo && !activity.connected ? 'Povezivanje s demonstracionim nastupom…' : 'Demonstracioni nastup')}
    </Text>
  </Screen>;
}
