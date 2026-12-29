import { createButton } from '@gluestack-ui/button';
import { BroadcastIcon } from 'phosphor-react-native/src/icons/Broadcast';
import { CaretRightIcon } from 'phosphor-react-native/src/icons/CaretRight';
import { ClockIcon } from 'phosphor-react-native/src/icons/Clock';
import { CoffeeIcon } from 'phosphor-react-native/src/icons/Coffee';
import { FlagIcon } from 'phosphor-react-native/src/icons/Flag';
import { HouseIcon } from 'phosphor-react-native/src/icons/House';
import { MagnifyingGlassIcon } from 'phosphor-react-native/src/icons/MagnifyingGlass';
import { MusicNoteIcon } from 'phosphor-react-native/src/icons/MusicNote';
import { MusicNotesIcon } from 'phosphor-react-native/src/icons/MusicNotes';
import { PaperPlaneTiltIcon } from 'phosphor-react-native/src/icons/PaperPlaneTilt';
import { PencilSimpleIcon } from 'phosphor-react-native/src/icons/PencilSimple';
import { PlusIcon } from 'phosphor-react-native/src/icons/Plus';
import { QrCodeIcon } from 'phosphor-react-native/src/icons/QrCode';
import { SpeakerHighIcon } from 'phosphor-react-native/src/icons/SpeakerHigh';
import { SpeakerLowIcon } from 'phosphor-react-native/src/icons/SpeakerLow';
import { TrayIcon } from 'phosphor-react-native/src/icons/Tray';
import { FilesIcon } from 'phosphor-react-native/src/icons/Files';
import { TrashIcon } from 'phosphor-react-native/src/icons/Trash';
import { StarIcon } from 'phosphor-react-native/src/icons/Star';
import { BellIcon } from 'phosphor-react-native/src/icons/Bell';
import { MicrophoneIcon } from 'phosphor-react-native/src/icons/Microphone';
import { HandIcon } from 'phosphor-react-native/src/icons/Hand';
import { StopIcon } from 'phosphor-react-native/src/icons/Stop';
import { UserCircleIcon } from 'phosphor-react-native/src/icons/UserCircle';
import { GearSixIcon } from 'phosphor-react-native/src/icons/GearSix';
import { LightningIcon } from 'phosphor-react-native/src/icons/Lightning';
import { MicrophoneStageIcon } from 'phosphor-react-native/src/icons/MicrophoneStage';
import { XIcon } from 'phosphor-react-native/src/icons/X';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Children, createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, ReduceMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { colors, fonts } from './theme';
import { PageMotion } from './motion';

export { SelectionMotion } from './motion';

export { colors, fonts } from './theme';
const icons = {
  close: XIcon,
  bell: BellIcon,
  microphone: MicrophoneIcon,
  hand: HandIcon,
  'music-stop': StopIcon,
  profile: UserCircleIcon,
  settings: GearSixIcon,
  lightning: LightningIcon,
  'clock-outline': ClockIcon,
  'microphone-stage': MicrophoneStageIcon,
  'cafe-outline': CoffeeIcon,
  'chevron-forward': CaretRightIcon,
  'file-tray-outline': TrayIcon,
  files: FilesIcon,
  'flag-outline': FlagIcon,
  'home-outline': HouseIcon,
  'musical-note-outline': MusicNoteIcon,
  'musical-notes': MusicNotesIcon,
  'musical-notes-outline': MusicNotesIcon,
  'paper-plane': PaperPlaneTiltIcon,
  'pencil': PencilSimpleIcon,
  'plus': PlusIcon,
  'qr-code': QrCodeIcon,
  'radio-outline': BroadcastIcon,
  'search-outline': MagnifyingGlassIcon,
  'star': StarIcon,
  'time-outline': ClockIcon,
  'trash': TrashIcon,
  'volume-high-outline': SpeakerHighIcon,
  'volume-low-outline': SpeakerLowIcon,
};
export type IconName = keyof typeof icons;

const Button = createButton({ Root: Pressable, Text, Group: View, Spinner: ActivityIndicator, Icon: MusicNoteIcon });
const ActionGridContext = createContext(false);

export function ActionGrid({ children }: { children: ReactNode }) {
  const actions = Children.toArray(children);
  if (!actions.length) return null;
  return <ActionGridContext.Provider value>
    <View className="gap-2">
      {Array.from({ length: Math.ceil(actions.length / 2) }, (_, index) => {
        const [left, right] = actions.slice(index * 2, index * 2 + 2);
        return <View key={index} className="flex-row gap-2">
          <View className="min-w-0 flex-1">{left}</View>
          <View className="min-w-0 flex-1">{right}</View>
        </View>;
      })}
    </View>
  </ActionGridContext.Provider>;
}

export function Icon({ name, color = colors.violet, size = 22, weight = 'regular' }: {
  name: IconName; color?: string; size?: number; weight?: 'regular' | 'fill' | 'thin';
}) {
  const Glyph = icons[name];
  return <View accessible={false} aria-hidden importantForAccessibility="no-hide-descendants">
    <Glyph color={color} size={size} weight={weight} />
  </View>;
}

export function Action({ title, onPress, secondary = false, disabled = false, disabledOpacity = 0.5, danger = false, icon, expanded, loading = false }: {
  disabledOpacity?: number;
  title: string; onPress: () => void; secondary?: boolean; disabled?: boolean; danger?: boolean; icon?: IconName; expanded?: boolean; loading?: boolean;
}) {
  const inGrid = useContext(ActionGridContext);
  const scale = useSharedValue(1);
  const motion = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const tone = danger ? 'border border-[#713842] bg-[#241518]' : secondary ? 'border border-line bg-panel' : 'bg-copy';
  const foreground = danger ? colors.danger : secondary ? colors.copy : colors.stage;
  return (
    <Animated.View style={[inGrid ? styles.fillAction : styles.fitAction, motion]}>
    <Button onPress={onPress} disabled={disabled || loading} accessibilityLabel={title}
      accessibilityState={{ disabled: disabled || loading, expanded, busy: loading }}
      onPressIn={() => { scale.value = withTiming(0.95, { duration: 85, reduceMotion: ReduceMotion.Never }); }}
      onPressOut={() => { scale.value = withTiming(1, { duration: 160, reduceMotion: ReduceMotion.Never }); }}
      style={disabled ? { opacity: disabledOpacity } : undefined}
      className={`min-h-12 grow flex-row items-center justify-center gap-1.5 rounded-[15px] px-3 py-2 active:opacity-80 ${tone}`}>
      {loading ? <ActivityIndicator size="small" color={foreground} /> : icon && <Icon name={icon} size={16} color={foreground} />}
      <Button.Text className="shrink text-center text-sm leading-[17px]" style={{ color: foreground, fontFamily: fonts.medium }}>{title}</Button.Text>
    </Button>
    </Animated.View>
  );
}

export function LoadingLine({ label }: { label: string }) {
  return <View accessibilityLiveRegion="polite" accessibilityState={{ busy: true }} className="flex-row items-center gap-2.5 py-2">
    <ActivityIndicator color={colors.violet} />
    <Text className="font-sans text-sm text-dim">{label}</Text>
  </View>;
}

export function ImportProgress({ label }: { label: string }) {
  const [width, setWidth] = useState(0);
  const offset = useSharedValue(0);
  useEffect(() => {
    if (width) {
      offset.value = withRepeat(withTiming(1, { duration: 1350, easing: Easing.inOut(Easing.sin), reduceMotion: ReduceMotion.Never }), -1, true, undefined, ReduceMotion.Never);
    }
    return () => { cancelAnimation(offset); offset.value = 0; };
  }, [offset, width]);
  const motion = useAnimatedStyle(() => ({ transform: [{ translateX: offset.value * width * 0.68 }] }));
  return <View accessibilityRole="progressbar" accessibilityLabel={label} accessibilityState={{ busy: true }}
    className="gap-2 rounded-2xl border border-line bg-panel p-3">
    <Text className="font-interface text-sm text-copy">{label}</Text>
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)} className="h-1.5 overflow-hidden rounded-full bg-[#3D2C3B]">
      <Animated.View className="h-full rounded-full bg-violet" style={[{ width: '32%' }, motion]} />
    </View>
    <Text className="font-sans text-xs text-dim">Pregled će se otvoriti čim obrada završi.</Text>
  </View>;
}

export function Screen({ children }: { children: ReactNode }) {
  return (
    <SafeAreaView edges={['top', 'left', 'right']} className="flex-1 bg-stage">
      <PageMotion>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.page}>
          {children}
        </ScrollView>
      </PageMotion>
    </SafeAreaView>
  );
}

export function Heading({ title, subtitle, titleColor }: { title: string; subtitle?: string; titleColor?: string }) {
  return <View className="gap-2">
    <Text accessibilityRole="header" style={[styles.heading, titleColor && { color: titleColor }]}>{title}</Text>
    {subtitle && <Text className="font-sans text-base leading-6 text-dim">{subtitle}</Text>}
  </View>;
}

export function Row({ title, titleColor, subtitle, icon, iconOverlay, onPress, trailing, highlighted = false, compact = false }: {
  iconOverlay?: ReactNode;
  title: string; titleColor?: string; subtitle?: string; icon: IconName; onPress?: () => void; trailing?: ReactNode; highlighted?: boolean; compact?: boolean;
}) {
  const content = <>
    <View className={`items-center justify-center bg-[#241F25] ${compact ? 'h-9 w-9 rounded-[12px]' : 'h-12 w-12 rounded-[17px]'}`}>
      <Icon name={icon} size={compact ? 18 : 22} />
      {iconOverlay}
    </View>
    <View className={`min-w-0 flex-1 ${compact ? 'gap-0.5' : 'gap-1'}`}>
      <Text style={titleColor ? { color: titleColor } : undefined} className={`font-interface text-base text-copy ${compact ? 'leading-5' : ''}`}>{title}</Text>
      {subtitle && <Text className={`font-sans text-sm text-dim ${compact ? 'leading-[17px]' : 'leading-5'}`}>{subtitle}</Text>}
    </View>
    {trailing ?? (onPress && <Icon name="chevron-forward" size={17} color={colors.dim} />)}
  </>;
  const rowStyle = [styles.row, compact && styles.rowCompact, highlighted && styles.rowHighlighted];
  return onPress
    ? <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [...rowStyle, pressed && styles.pressed]}>{content}</Pressable>
    : <View style={rowStyle}>{content}</View>;
}

export function Choice({ title, selected, onPress, icon }: {
  title: string; selected: boolean; onPress: () => void; icon?: IconName;
}) {
  return <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress}
    style={({ pressed }) => [styles.choice, selected && styles.choiceSelected, pressed && styles.pressed]}>
    {icon && <Icon name={icon} size={18} color={selected ? colors.violetInk : colors.violet} />}
    <Text style={{ color: selected ? colors.violetInk : colors.copy, fontFamily: fonts.medium }}>{title}</Text>
  </Pressable>;
}

export function Pill({ label, active = false }: { label: string; active?: boolean }) {
  return <View className={active ? 'self-start rounded-full bg-[#1D3028] px-3 py-1.5' : 'self-start rounded-full bg-[#31232E] px-3 py-1.5'}>
    <Text className={active ? 'font-interface text-sm text-live' : 'font-interface text-sm text-violet'}>{label}</Text>
  </View>;
}

export function SignalCard({ title, icon, selected, onPress }: {
  title: string; icon: IconName; selected: boolean; onPress: () => void;
}) {
  return <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress}
    style={({ pressed }) => [styles.signal, selected && styles.choiceSelected, pressed && styles.pressed]}>
    <Icon name={icon} size={28} color={selected ? colors.violetInk : colors.violet} />
    <Text style={{ color: selected ? colors.violetInk : colors.copy, fontSize: 17, fontFamily: fonts.medium }}>{title}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  page: { gap: 16, paddingHorizontal: 16, paddingTop: 18, paddingBottom: 30, maxWidth: 600, width: '100%', alignSelf: 'center' },
  fillAction: { minWidth: 0, flexGrow: 1 },
  fitAction: { alignSelf: 'flex-start', maxWidth: '100%' },
  heading: { fontFamily: fonts.display, fontSize: 42, lineHeight: 47, letterSpacing: -2.2, color: colors.copy },
  row: { minHeight: 82, padding: 14, gap: 12, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.panel, borderColor: colors.line, borderWidth: 1, borderRadius: 23 },
  rowCompact: { minHeight: 57, paddingHorizontal: 10, paddingVertical: 7, gap: 9, borderRadius: 15 },
  rowHighlighted: { backgroundColor: '#281A2A', borderColor: '#604057' },
  choice: { minHeight: 48, borderWidth: 1, borderColor: colors.line, borderRadius: 17, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.panel },
  choiceSelected: { backgroundColor: colors.violet, borderColor: colors.violet },
  signal: { flexBasis: '46%', flexGrow: 1, minHeight: 114, padding: 16, gap: 14, justifyContent: 'center', borderRadius: 25, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.panel },
  pressed: { opacity: 0.73 },
});
