import { closeSheet, SheetScreen } from '../../../src/sheet-screen';
import { LinearGradient } from 'expo-linear-gradient';
import { CameraIcon } from 'phosphor-react-native/src/icons/Camera';
import { SignOutIcon } from 'phosphor-react-native/src/icons/SignOut';
import { launchImageLibraryAsync } from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { useEffect, useState } from 'react';
import { Image, Pressable, Text, TextInput, View } from 'react-native';
import { useAuth } from '../../../src/auth';
import { supabase } from '../../../src/supabase';
import { MemberInvite } from '../../../src/member-invite';
import { BandMembers } from '../../../src/band-members';
import { IslandModal } from '../../../src/island-modal';
import { Action, ActionGrid, colors, fonts, Icon, LoadingLine, Row } from '../../../src/ui';

type Profile = { musical_role: string; avatar: string | null };

export default function MemberProfile() {
  const { user, membership, memberships, chooseAgain } = useAuth();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [savedProfile, setSavedProfile] = useState<Profile | null>(null);
  const [photoMenu, setPhotoMenu] = useState(false);
  const changed = profile?.avatar !== savedProfile?.avatar || profile?.musical_role !== savedProfile?.musical_role;
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const bandId = membership?.band_id;
  const userId = user?.id;
  const initialRole = membership?.role === 'owner' ? 'Pjevač' : '';

  useEffect(() => {
    if (!supabase || !bandId || !userId) { setLoading(false); return; }
    const controller = new AbortController();
    setLoading(true);
    void (async () => {
      const { data, error } = await supabase.from('band_member_profiles').select('musical_role,avatar')
        .eq('band_id', bandId).eq('user_id', userId).abortSignal(controller.signal).maybeSingle();
      if (controller.signal.aborted) return;
      if (error) setError('Profil trenutno nije dostupan.');
      else {
        const loaded = data ?? { musical_role: initialRole, avatar: null };
        setSavedProfile(loaded);
        setProfile(loaded);
      }
      setLoading(false);
    })();
    return () => controller.abort();
  }, [bandId, userId, initialRole]);

  async function choosePhoto() {
    if (!profile || busy) return;
    setPhotoMenu(false);
    setError('');
    setNotice('');
    try {
      // Open directly from the button click so web browsers allow the picker.
      const picked = await launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1] });
      if (picked.canceled) return;
      setBusy(true);
      const asset = picked.assets[0];
      const context = ImageManipulator.manipulate(asset.uri);
      context.resize(asset.width >= asset.height ? { width: 360 } : { height: 360 });
      const image = await context.renderAsync();
      const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.82, base64: true });
      if (!saved.base64) throw new Error();
      setProfile({ ...profile, avatar: `data:image/jpeg;base64,${saved.base64}` });
    } catch { setError('Fotografija se ne može učitati. Pokušaj sa drugom slikom.'); }
    finally { setBusy(false); }
  }

  async function save() {
    if (!supabase || !profile || !bandId || !userId || busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const updated = { ...profile, musical_role: profile.musical_role.trim() };
      const { error } = await supabase.from('band_member_profiles').upsert({
        band_id: bandId, user_id: userId, ...updated,
      });
      if (error) throw error;
      setSavedProfile(updated);
      setProfile(updated);
      setNotice('Profil je sačuvan.');
    } catch { setError('Profil nije sačuvan. Pokušaj ponovo.'); }
    finally { setBusy(false); }
  }

  async function signOut() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await supabase?.auth.signOut({ scope: 'local' });
      if (result?.error) throw result.error;
    } catch { setError('Odjava nije uspjela. Pokušaj ponovo.'); }
    finally { setBusy(false); }
  }

  const name = membership?.display_name ?? '';
  const initials = name.trim().split(/\s+/).slice(0, 2).map((word) => word[0]?.toLocaleUpperCase('sr-Latn')).join('');
  return <SheetScreen title="Profil" keyboard disabled={busy} onClose={() => closeSheet('/pocetna')}>
    <View className="items-center gap-1 pb-3 pt-2">
      <Pressable accessibilityRole="button" accessibilityLabel={profile?.avatar ? 'Uredi fotografiju' : 'Dodaj fotografiju'}
        disabled={!profile || busy} onPress={() => profile?.avatar ? setPhotoMenu(true) : void choosePhoto()}
        className="mb-2 active:opacity-80">
        <LinearGradient colors={['#F0B4D9', '#693D76', '#36203C']} style={{ padding: 3, borderRadius: 58 }}>
          <View className="h-[104px] w-[104px] items-center justify-center overflow-hidden rounded-full border-4 border-stage bg-[#36203C]">
            {profile?.avatar ? <Image source={{ uri: profile.avatar }} style={{ width: 96, height: 96 }} />
              : <Text className="font-interface text-3xl text-copy">{initials}</Text>}
          </View>
        </LinearGradient>
        {profile && <View className="absolute -bottom-1 -right-1 h-10 w-10 items-center justify-center rounded-full border-[3px] border-stage bg-[#F0B4D9]">
          <CameraIcon color={colors.violetInk} size={19} />
        </View>}
      </Pressable>
      <Text style={{ fontFamily: fonts.medium, fontSize: 26, letterSpacing: -0.8, textAlign: 'center', color: colors.copy }}>{name}</Text>
      {!!user?.email && <Text selectable className="text-center font-sans text-sm text-dim">{user.email}</Text>}
    </View>
    {loading && <LoadingLine label="Učitavamo profil…" />}
    <View className="rounded-[23px] border border-line bg-panel px-4">
      <View className="flex-row items-center gap-3 py-4">
        <Icon name="musical-notes" size={21} />
        <Text className="min-w-0 flex-1 font-interface text-base text-copy">{membership?.bands.name}</Text>
      </View>
      {profile && <View className="gap-1 border-t border-line py-3">
        <Text className="font-sans text-sm text-dim">Uloga u bendu</Text>
        <View className="flex-row items-center gap-2">
          <TextInput accessibilityLabel="Uloga u bendu" value={profile.musical_role} maxLength={60}
            editable={!busy} placeholder="Npr. Klavijaturista" placeholderTextColor={colors.dim}
            className="min-h-11 min-w-0 flex-1 font-interface text-base text-copy"
            onChangeText={(musical_role) => { setNotice(''); setProfile({ ...profile, musical_role }); }} />
          <Icon name="pencil" size={18} color={colors.dim} />
        </View>
      </View>}
    </View>
    {changed && profile && <ActionGrid>
      <Action title="Sačuvaj profil" loading={busy} onPress={() => void save()} />
      <Action title="Odustani" secondary disabled={busy} onPress={() => { setProfile(savedProfile); setError(''); }} />
    </ActionGrid>}
    {photoMenu && profile && <IslandModal title="Fotografija profila" onClose={() => setPhotoMenu(false)}>
      <ActionGrid>
        <Action title="Promijeni fotografiju" onPress={() => void choosePhoto()} />
        <Action title="Ukloni fotografiju" danger onPress={() => {
          setPhotoMenu(false);
          setNotice('');
          setProfile({ ...profile, avatar: null });
        }} />
      </ActionGrid>
    </IslandModal>}
    {!!notice && <Text accessibilityLiveRegion="polite" className="font-sans text-sm text-live">{notice}</Text>}
    {membership?.role === 'owner' && <MemberInvite bandId={membership.band_id} bandName={membership.bands.name} />}
    {membership && userId && <BandMembers key={membership.band_id} membership={membership} userId={userId} profile={savedProfile} />}
    {!!error && <Text accessibilityRole="alert" className="font-sans text-sm text-danger">{error}</Text>}
    {(memberships?.length ?? 0) > 1 && <Row title="Promijeni bend" icon="musical-notes" onPress={chooseAgain} />}
    <Pressable accessibilityRole="button" disabled={busy} onPress={() => void signOut()}
      className="mt-2 min-h-12 flex-row items-center justify-center gap-2 active:opacity-70">
      <SignOutIcon size={19} color={colors.danger} />
      <Text className="font-interface text-sm" style={{ color: colors.danger }}>Odjavi se</Text>
    </Pressable>
  </SheetScreen>;
}
