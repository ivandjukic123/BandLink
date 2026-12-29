import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { Membership } from './auth';
import { IslandModal } from './island-modal';
import { Avatar } from './present-avatars';
import { supabase } from './supabase';
import { Action, ActionGrid, colors, Icon, LoadingLine } from './ui';

type Member = {
  user_id: string;
  display_name: string;
  avatar: string | null;
  musical_role: string;
  role: Membership['role'];
};

export function BandMembers({ membership, userId, profile }: {
  membership: Membership;
  userId: string;
  profile: Pick<Member, 'avatar' | 'musical_role'> | null;
}) {
  const [members, setMembers] = useState<Member[] | null>(null);
  const [target, setTarget] = useState<Member | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [revision, setRevision] = useState(0);
  const bandId = membership.band_id;

  useEffect(() => {
    if (!supabase) return;
    const controller = new AbortController();
    setError('');
    void supabase.rpc('bandlink_members', { p_band: bandId })
      .abortSignal(controller.signal).returns<Member[]>().then(({ data, error }) => {
        if (controller.signal.aborted) return;
        if (error || !Array.isArray(data)) setError('Lista članova trenutno nije dostupna.');
        else setMembers(data);
      });
    return () => controller.abort();
  }, [bandId, revision]);

  async function remove() {
    if (!supabase || !target || busy) return;
    setBusy(true);
    setError('');
    try {
      const { data, error } = await supabase.rpc('bandlink_remove_member', { p_band: bandId, p_user: target.user_id });
      if (error) throw error;
      setMembers(current => current?.filter(member => member.user_id !== target.user_id) ?? null);
      setNotice(data ? 'Član je uklonjen iz benda.' : 'Član više nije na listi.');
      setTarget(null);
      setRevision(value => value + 1);
    } catch {
      setError('Uklanjanje nije uspjelo. Pokušaj ponovo.');
    } finally {
      setBusy(false);
    }
  }

  return <View className="gap-3 pt-2">
    <View className="flex-row items-center justify-between px-1">
      <Text accessibilityRole="header" className="font-interface text-lg text-copy">Članovi benda</Text>
      {members && <Text className="font-interface text-sm text-dim">{members.length}</Text>}
    </View>
    {!members && !error && <LoadingLine label="Učitavamo članove…" />}
    {!!members?.length && <View className="rounded-[23px] border border-line bg-panel px-4">
      {members.map((member, index) => {
        const self = member.user_id === userId;
        const current = self && profile ? { ...member, ...profile } : member;
        const removable = membership.role === 'owner' && !self && member.role === 'member';
        return <View key={member.user_id} className={`flex-row items-center gap-3 py-3 ${index ? 'border-t border-line' : ''}`}>
          <Avatar member={current} size={44} />
          <View className="min-w-0 flex-1 gap-0.5">
            <Text className="font-interface text-base text-copy">{member.display_name}{self ? ' (ti)' : ''}</Text>
            <Text className="font-sans text-sm text-dim">{current.musical_role || 'Uloga nije unesena'}</Text>
          </View>
          {removable && <Pressable accessibilityRole="button" accessibilityLabel={`Ukloni člana ${member.display_name}`}
            onPress={() => { setNotice(''); setError(''); setTarget(member); }}
            className="h-11 w-11 items-center justify-center rounded-xl active:bg-[#372127]">
            <Icon name="trash" size={19} color={colors.danger} />
          </Pressable>}
        </View>;
      })}
    </View>}
    {!!notice && <Text accessibilityLiveRegion="polite" style={{ color: colors.live }}>{notice}</Text>}
    {!target && !!error && <>
      <Text accessibilityRole="alert" style={{ color: colors.danger }}>{error}</Text>
      <Action title="Pokušaj ponovo" secondary onPress={() => setRevision(value => value + 1)} />
    </>}
    {target && <IslandModal title="Ukloni člana" busy={busy} onClose={() => { setTarget(null); setError(''); }}>
      <Text className="font-sans text-base leading-6 text-copy">
        Ukloniti {target.display_name} iz benda „{membership.bands.name}“? Član će izgubiti pristup bendu i svoj profil u njemu.
      </Text>
      {!!error && <Text accessibilityRole="alert" style={{ color: colors.danger }}>{error}</Text>}
      <ActionGrid>
        <Action title="Odustani" secondary disabled={busy} onPress={() => { setTarget(null); setError(''); }} />
        <Action title="Ukloni" danger loading={busy} onPress={() => void remove()} />
      </ActionGrid>
    </IslandModal>}
  </View>;
}
