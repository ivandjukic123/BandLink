import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { PresentMember } from './band-presence';
import { IslandModal } from './island-modal';
import { colors, fonts } from './theme';

export function Avatar({ member, size = 34 }: { member: PresentMember; size?: number }) {
  const [failedImage, setFailedImage] = useState<string>();
  const initials = member.display_name.trim().split(/\s+/).slice(0, 2)
    .map((word) => Array.from(word)[0]).join('').toLocaleUpperCase('sr-Latn') || '?';
  return <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2 }]}>
    {member.avatar && member.avatar !== failedImage
      ? <Image source={{ uri: member.avatar }} style={styles.photo} onError={() => setFailedImage(member.avatar ?? undefined)} />
      : <Text style={[styles.letters, { fontSize: Math.round(size / 3) }]}>{initials}</Text>}
  </View>;
}

export function PresentAvatars({ members }: { members: PresentMember[] }) {
  const [open, setOpen] = useState(false);
  const extra = members.length - 3;
  if (!members.length) return null;
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={`Trenutno prisutni (${members.length})`}
      onPress={() => setOpen(true)} style={styles.group}>
      {members.slice(0, 3).map((member, index) => <View key={member.user_id} style={index ? styles.overlap : undefined}>
        <Avatar member={member} />
      </View>)}
      {extra > 0 && <View style={[styles.avatar, styles.overlap]}>
        <Text style={styles.letters}>+{extra}</Text>
      </View>}
    </Pressable>
    {open && <IslandModal title="Trenutno prisutni" onClose={() => setOpen(false)}>
      {members.map((member) => <View key={member.user_id} style={styles.row}>
        <Avatar member={member} /><Text style={styles.name}>{member.display_name}</Text>
      </View>)}
    </IslandModal>}
  </>;
}

const styles = StyleSheet.create({
  group: { minHeight: 44, alignSelf: 'flex-end', flexDirection: 'row', alignItems: 'center' },
  avatar: { width: 34, height: 34, borderRadius: 17, borderWidth: 2, borderColor: '#4D294D',
    backgroundColor: colors.violetInk, overflow: 'hidden', justifyContent: 'center', alignItems: 'center' },
  overlap: { marginLeft: -9 },
  photo: { width: '100%', height: '100%' },
  letters: { color: colors.copy, fontFamily: fonts.medium, fontSize: 11 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  name: { flex: 1, color: colors.copy, fontFamily: fonts.medium, fontSize: 15 },
});
