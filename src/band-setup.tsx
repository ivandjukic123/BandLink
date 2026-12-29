import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from './auth';
import { BrandMark } from './brand';
import { supabase } from './supabase';
import { colors, fonts } from './theme';


export function BandSetup({ confirmed = false }: { confirmed?: boolean }) {
  const { user, reload } = useAuth();
  const [joining, setJoining] = useState(false);
  const [band, setBand] = useState('');
  const [invite, setInvite] = useState('');
  const [name, setName] = useState<string>(typeof user?.user_metadata.full_name === 'string' ? user.user_metadata.full_name.slice(0, 80) : '');
  const [position, setPosition] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);
  const missing = !(joining ? invite.trim() : band.trim()) || !name.trim() || !position.trim();

  async function save() {
    if (!supabase || missing || pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await supabase.rpc('bandlink_setup_member', {
        p_band_name: joining ? null : band.trim(), p_invite: joining ? invite.trim() : null,
        p_name: name.trim(), p_position: position.trim(),
      });
      if (result.error?.code === 'PT409') { reload(); return; }
      if (result.error?.code === 'PT404') {
        setError('Kod je nevažeći, istekao je ili je već iskorišćen. Zatraži novi kod od benda.');
        return;
      }
      if (result.error || !result.data) throw result.error;
      reload();
    } catch {
      setError('Podaci nijesu sačuvani. Provjeri vezu i pokušaj ponovo.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  async function signOut() {
    if (busy) return;
    const result = await supabase?.auth.signOut({ scope: 'local' });
    if (result?.error) setError('Odjava nije uspjela. Pokušaj ponovo.');
  }

  return <SafeAreaView style={styles.page}>
    <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.form}>
          <View style={styles.brand}><BrandMark size={36} /><Text style={styles.brandName}>BandLink</Text></View>
          <Text accessibilityRole="header" style={styles.title}>Tvoj bend</Text>
          {confirmed && <Text accessibilityLiveRegion="polite" style={[styles.hint, { color: colors.live }]}>
            E-pošta je potvrđena. Kreiraj bend ili se pridruži ekipi.
          </Text>}
          <View style={styles.options}>
            {['Kreiraj bend', 'Pridruži se bendu'].map((label, index) => {
              const selected = joining === Boolean(index);
              return <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected }} disabled={busy}
                onPress={() => { setJoining(Boolean(index)); setError(''); }}
                style={[styles.option, selected && styles.selected]}>
                <Text style={[styles.optionLabel, selected && styles.active]}>{label}</Text>
              </Pressable>;
            })}
          </View>
          <Text style={styles.hint}>{joining
            ? 'Zatraži jednokratni kod od vlasnika benda.'
            : 'Ako je tvoja ekipa već kreirala bend, pridruži se pomoću koda.'}</Text>
          <Field label={joining ? 'Kod benda' : 'Ime benda'} value={joining ? invite : band}
            onChange={joining ? setInvite : setBand} disabled={busy} max={joining ? 48 : 120}
            placeholder={joining ? 'Zalijepi kod iz pozivnice' : 'Npr. Harmonika CG'} />
          <Field label="Tvoje ime" value={name} onChange={setName} disabled={busy} max={80} placeholder="Ime i prezime" />
          <Field label="Pozicija u bendu" value={position} onChange={setPosition} disabled={busy}
            max={60} placeholder="Npr. Klavijaturista" />
          {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
          <Pressable accessibilityRole="button" disabled={busy || missing} onPress={() => void save()}
            style={[styles.submit, (busy || missing) && styles.disabled]}>
            <Text style={styles.submitLabel}>{busy ? 'Čuvamo…' : joining ? 'Pridruži se' : 'Kreiraj bend'}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" disabled={busy} onPress={() => void signOut()} style={styles.logout}>
            <Text style={styles.hint}>Odjavi se</Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

function Field({ label, value, onChange, disabled, max, placeholder }: {
  label: string; value: string; onChange: (value: string) => void; disabled: boolean; max: number; placeholder: string;
}) {
  return <View style={{ gap: 8 }}>
    <Text style={styles.label}>{label}</Text>
    <TextInput accessibilityLabel={label} value={value} onChangeText={onChange} editable={!disabled}
      placeholder={placeholder} placeholderTextColor={colors.dim} maxLength={max} style={styles.input}
      autoCorrect={false} autoCapitalize={label === 'Kod benda' ? 'none' : 'words'} />
  </View>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.stage },
  scroll: { paddingTop: 54, paddingBottom: 30, paddingHorizontal: 22, alignItems: 'center' },
  form: { width: '100%', maxWidth: 400, gap: 18 },
  brand: { flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center' },
  brandName: { color: colors.copy, fontFamily: fonts.medium, fontSize: 21 },
  title: { fontFamily: fonts.medium, fontSize: 30, color: colors.copy, letterSpacing: -1, textAlign: 'center' },
  options: { flexDirection: 'row', backgroundColor: colors.panel, borderRadius: 16, padding: 4 },
  option: { flex: 1, paddingHorizontal: 5, minHeight: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  selected: { backgroundColor: colors.raisin },
  optionLabel: { fontSize: 14, fontFamily: fonts.medium, color: colors.dim, textAlign: 'center' },
  active: { color: colors.violet },
  hint: { fontSize: 15, color: colors.dim, lineHeight: 22, fontFamily: fonts.regular, textAlign: 'center' },
  label: { fontSize: 16, color: colors.copy, fontFamily: fonts.medium },
  input: { minHeight: 54, backgroundColor: colors.panel, borderWidth: 1, borderColor: '#413844', borderRadius: 14,
    fontFamily: fonts.regular, color: colors.copy, fontSize: 16, paddingHorizontal: 16 },
  submit: { minHeight: 54, backgroundColor: colors.violet, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  submitLabel: { fontFamily: fonts.medium, color: colors.violetInk, fontSize: 17 },
  error: { color: colors.danger, fontFamily: fonts.regular, fontSize: 15, lineHeight: 21 },
  disabled: { opacity: 0.55 },
  logout: { minHeight: 44, alignSelf: 'center', justifyContent: 'center' },
});
