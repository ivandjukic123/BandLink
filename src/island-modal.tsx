import type { ReactNode } from 'react';
import { Animated, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSheetDrag, useSheetScroll } from './sheet-drag';
import { colors, fonts, Icon } from './ui';

export function IslandModal({ title, children, onClose, busy = false }: {
  title: string; children: ReactNode; onClose: () => void; busy?: boolean;
}) {
  const { top, bottom } = useSafeAreaInsets();
  const drag = useSheetDrag(onClose, busy, 74);
  const content = useSheetScroll(drag.handle);

  return <Modal visible transparent animationType="slide" presentationStyle="overFullScreen"
    statusBarTranslucent navigationBarTranslucent onRequestClose={drag.dismiss} accessibilityLabel={title}>
    <View style={styles.overlay} testID="band-island">
      <Animated.View pointerEvents="none" style={[styles.backdrop, { opacity: drag.backdropOpacity }]} />
      <Pressable accessible={false} importantForAccessibility="no" tabIndex={-1}
        style={StyleSheet.absoluteFill} onPress={drag.dismiss} />
      <KeyboardAvoidingView pointerEvents="box-none" behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[styles.anchor, { paddingTop: top + 12, paddingBottom: bottom + 12 }]}>
        <Animated.View accessibilityViewIsModal style={[styles.island, { transform: [{ translateY: drag.translateY }] }]}>
          <View style={styles.heading} testID="island-drag-handle" {...drag.handle}>
            <View pointerEvents="none" style={styles.grip} />
            <Text accessibilityRole="header" style={styles.title}>{title}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Zatvori"
              disabled={busy} onPress={drag.dismiss} style={({ pressed }) => [styles.close, (pressed || busy) && styles.dimmed]}>
              <Icon name="close" size={20} color={colors.copy} />
            </Pressable>
          </View>
          <View style={{ flexShrink: 1 }} {...content.responder}><ScrollView {...content.scroll} keyboardShouldPersistTaps="handled" style={styles.scroll} contentContainerStyle={styles.body}>
            {children}
          </ScrollView></View>
        </Animated.View>
      </KeyboardAvoidingView>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  overlay: { flex: 1 },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(6, 4, 8, 0.62)' },
  anchor: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', paddingHorizontal: 12 },
  island: { width: '100%', maxWidth: 480, maxHeight: '100%', flexShrink: 1, overflow: 'hidden',
    borderRadius: 26, backgroundColor: colors.panel, borderWidth: 1, borderColor: colors.line },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8 },
  grip: { position: 'absolute', top: 7, left: '50%', marginLeft: -16, width: 32, height: 4,
    borderRadius: 2, backgroundColor: colors.line },
  title: { flex: 1, color: colors.copy, fontFamily: fonts.medium, fontSize: 19, lineHeight: 25 },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.stage, borderRadius: 14 },
  dimmed: { opacity: 0.55 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  body: { gap: 12, paddingHorizontal: 16, paddingBottom: 16 },
});
