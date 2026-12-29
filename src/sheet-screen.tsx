import { router, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { Animated, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { SheetMotion } from './sheet-motion';
import { useSheetDrag, useSheetScroll } from './sheet-drag';
import { colors, fonts, Icon } from './ui';

export const sheetOptions = {
  presentation: 'transparentModal',
  animation: Platform.OS === 'web' ? 'none' : 'slide_from_bottom',
  contentStyle: { backgroundColor: 'transparent' },
  gestureEnabled: false,
} as const;

export function closeSheet(fallback: Href) {
  if (router.canDismiss()) router.back();
  else router.replace(fallback);
}

export function SheetScreen({ children, onClose, title, disabled = false, keyboard = false }: {
  title?: string;
  children: ReactNode; onClose: () => void; disabled?: boolean; keyboard?: boolean;
}) {
  const { bottom } = useSafeAreaInsets();
  const drag = useSheetDrag(onClose, disabled, 100);
  const content = useSheetScroll(drag.handle);
  return <SafeAreaView edges={['top', 'left', 'right']} style={styles.overlay}>
    <Animated.View pointerEvents="none" style={[styles.backdrop, { opacity: drag.backdropOpacity }]} />
    <KeyboardAvoidingView style={styles.avoidance} behavior={keyboard && Platform.OS === 'ios' ? 'padding' : undefined}>
      <SheetMotion disabled={disabled} onClose={drag.dismiss}>
        <Animated.View accessibilityViewIsModal style={[styles.panel, { transform: [{ translateY: drag.translateY }] }]}>
          <View style={styles.header} testID="sheet-drag-handle" {...drag.handle}>
            <View pointerEvents="none" style={styles.grip} />
            {title && <Text accessibilityRole="header" style={styles.title}>{title}</Text>}
            <Pressable testID="sheet-close" accessibilityRole="button" accessibilityLabel="Zatvori"
              accessibilityState={{ disabled }} disabled={disabled} onPress={drag.dismiss}
              style={({ pressed }) => [styles.close, pressed && styles.pressed, disabled && styles.disabled]}>
              <Icon name="close" size={22} color={colors.copy} />
            </Pressable>
          </View>
          <View style={{ flex: 1 }} {...content.responder}><ScrollView {...content.scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.body, { paddingBottom: 30 + bottom }]}>
            {children}
          </ScrollView></View>
        </Animated.View>
      </SheetMotion>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  overlay: { flex: 1, paddingTop: 18 },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(28, 16, 33, 0.54)' },
  avoidance: { flex: 1 },
  panel: { flex: 1, backgroundColor: colors.stage, borderTopLeftRadius: 28, borderTopRightRadius: 28,
    borderColor: colors.line, borderWidth: 1, borderBottomWidth: 0, overflow: 'hidden' },
  header: { width: '100%', maxWidth: 600, alignSelf: 'center', paddingHorizontal: 16,
    paddingTop: 10, paddingBottom: 4, alignItems: 'flex-end' },
  grip: { position: 'absolute', top: 13, alignSelf: 'center', width: 34, height: 4,
    borderRadius: 2, backgroundColor: colors.line },
  title: { position: 'absolute', left: 20, top: 20, color: colors.copy, fontFamily: fonts.medium, fontSize: 20 },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center',
    borderRadius: 14, backgroundColor: colors.panel, borderWidth: 1, borderColor: colors.line },
  pressed: { opacity: 0.68 },
  disabled: { opacity: 0.5 },
  body: { gap: 16, paddingHorizontal: 16, paddingTop: 4,
    width: '100%', maxWidth: 600, alignSelf: 'center' },
});
