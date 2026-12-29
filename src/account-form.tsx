import { router } from 'expo-router';
import { openAuthSessionAsync } from 'expo-web-browser';
import { EyeIcon } from 'phosphor-react-native/src/icons/Eye';
import { EyeSlashIcon } from 'phosphor-react-native/src/icons/EyeSlash';
import { GoogleLogoIcon } from 'phosphor-react-native/src/icons/GoogleLogo';
import { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BrandMark } from './brand';
import { AccountBackdrop } from './account-backdrop';
import { useAuth } from './auth';
import { googleEnabled, supabase } from './supabase';
import { colors, fonts } from './theme';
import { LoadingLine } from './ui';

type Mode = 'login' | 'signup' | 'forgot' | 'reset';
const titles = {
  login: 'Prijavi se na svoj nalog',
  signup: 'Kreiraj nalog',
  forgot: 'Zaboravljena lozinka',
  reset: 'Nova lozinka',
};
const actions = { login: 'Prijavi se', signup: 'Registruj se', forgot: 'Pošalji link', reset: 'Sačuvaj lozinku' };

function redirectUrl(recovery = false) {
  const base = Platform.OS === 'web' ? window.location.origin + '/' : 'bandlink://';
  return recovery ? base + '?reset=1' : base;
}

const linkMessages: Record<string, string> = {
  browser: 'Prijavu nije moguće završiti u ovom pregledaču. Ako si potvrdio e-poštu, prijavi se adresom i lozinkom. Za Google prijavu izaberi Google ponovo.',
  expired: 'Link je istekao ili je već iskorišćen. Ako si potvrdio e-poštu, prijavi se. U suprotnom zatraži novi link.',
  recovery: 'Za promjenu lozinke zatraži novi link i otvori ga u istom pregledaču.',
  failed: 'Prijava preko linka nije uspjela. Pokušaj da se prijaviš ponovo.',
};

export function AccountForm({ code, callbackError, recovery, ready, notice }: {
  code?: string; callbackError?: string; recovery?: boolean; ready: boolean; notice?: string;
}) {
  const { height } = useWindowDimensions();
  const { user } = useAuth();
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [showNotice, setShowNotice] = useState(true);
  const [canResend, setCanResend] = useState(false);
  const handled = useRef<string | undefined>(undefined);
  const passwordField = useRef<TextInput>(null);
  const signup = mode === 'signup';
  const social = mode === 'login' || signup;
  const current = recovery ? 'reset' : mode;

  useEffect(() => {
    if (!ready || !supabase || (!code && !callbackError) || handled.current === (code ?? callbackError)) return;
    handled.current = code ?? callbackError;
    const client = supabase;
    void (async () => {
      try {
        if (!code || callbackError) {
          if (Platform.OS === 'web' && window.location.hash) {
            window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
          }
          const notice = recovery ? 'recovery' : callbackError === 'otp_expired' ? 'expired' : 'failed';
          router.replace({ pathname: '/', params: { notice: user ? 'existing-session' : notice } });
          return;
        }
        const { data, error } = await client.auth.exchangeCodeForSession(code);
        if (error) throw error;
        if (recovery) router.replace({ pathname: '/', params: { reset: '1' } });
        else if (data.user?.app_metadata.provider === 'email') router.replace({ pathname: '/', params: { notice: 'confirmed' } });
        else router.replace('/');
      } catch (failure) {
        const reason = (failure as { code?: string }).code;
        const notice = recovery ? 'recovery' : reason === 'pkce_code_verifier_not_found' ? 'browser' : 'expired';
        router.replace({ pathname: '/', params: { notice: user ? 'existing-session' : notice } });
      }
    })();
  }, [code, callbackError, recovery, ready, user]);

  function changeMode(next: Mode) {
    setShowNotice(false);
    setCanResend(false);
    setMode(next);
    setPassword('');
    setVisible(false);
    setError('');
    setMessage('');
  }

  async function submit(google = false, resend = false) {
    if (!supabase || busy) return;
    setError('');
    setMessage('');
    setShowNotice(false);
    const address = email.trim();
    if (!google && current !== 'reset' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      setError('Unesi ispravnu adresu e-pošte.');
      return;
    }
    if (!google && !resend && (signup || current === 'reset') && password.length < 8) {
      setError('Lozinka mora imati najmanje 8 znakova.');
      return;
    }
    setBusy(true);
    try {
      if (google) {
        if (!await googleEnabled()) throw new Error('Google authentication unavailable');
        const redirectTo = redirectUrl();
        const { data, error } = await supabase.auth.signInWithOAuth({
          provider: 'google', options: { redirectTo, skipBrowserRedirect: true },
        });
        if (error || !data.url) throw error ?? new Error();
        if (Platform.OS === 'web') {
          window.location.assign(data.url);
          return;
        }
        const result = await openAuthSessionAsync(data.url, redirectTo);
        if (result.type !== 'success') return;
        const authCode = new URL(result.url).searchParams.get('code');
        if (!authCode) throw new Error();
        router.replace({ pathname: '/', params: { code: authCode } });
      } else if (resend) {
        const { error } = await supabase.auth.resend({
          type: 'signup', email: address, options: { emailRedirectTo: redirectUrl() },
        });
        if (error) throw error;
        setMessage('Ako adresa još čeka potvrdu, stići će novi link. Otvori ga u ovom pregledaču.');
      } else if (mode === 'forgot') {
        const { error } = await supabase.auth.resetPasswordForEmail(address, { redirectTo: redirectUrl(true) });
        if (error) throw error;
        setMessage('Ako nalog postoji, dobićeš link za promjenu lozinke. Otvori ga na ovom uređaju.');
      } else if (current === 'reset') {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        router.replace('/');
      } else if (signup) {
        const { data, error } = await supabase.auth.signUp({
          email: address, password, options: { emailRedirectTo: redirectUrl() },
        });
        if (error) throw error;
        if (!data.session) {
          setMode('login');
          setPassword('');
          setVisible(false);
          setCanResend(true);
          setMessage('Otvori link iz mejla u ovom pregledaču. Ako ga otvoriš na drugom uređaju, nakon potvrde se prijavi e-poštom i lozinkom.');
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: address, password });
        if (error) throw error;
      }
    } catch (failure) {
      const reason = (failure as { code?: string }).code;
      if (reason === 'email_not_confirmed') setCanResend(true);
      setError(reason === 'invalid_credentials' ? 'Provjeri adresu e-pošte i lozinku.'
        : reason === 'email_not_confirmed' ? 'Prvo potvrdi adresu e-pošte.'
        : reason === 'over_email_send_rate_limit' ? 'Sačekaj malo prije slanja novog linka.'
        : google ? 'Google prijava trenutno nije dostupna. Koristi e-poštu i lozinku.'
        : 'Zahtjev nije uspio. Provjeri podatke i pokušaj ponovo.');
    } finally {
      setBusy(false);
    }
  }

  if (!ready || code || callbackError) return <View style={styles.center}><LoadingLine label="Provjeravamo nalog…" /></View>;
  const reset = current === 'reset';
  const toggle = visible ? 'Sakrij lozinku' : 'Prikaži lozinku';

  return <SafeAreaView style={styles.page}>
    <AccountBackdrop />
    <KeyboardAvoidingView style={styles.content} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.scroll, { paddingTop: Math.max(52, Math.min(120, height * 0.12)) }]}>
        <View style={styles.form}>
          <View style={styles.brand}><BrandMark size={36} /><Text style={styles.wordmark}>BandLink</Text></View>
          <Text accessibilityRole="header" style={styles.heading}>{titles[current]}</Text>
          {showNotice && notice && Object.hasOwn(linkMessages, notice) && <Text accessibilityRole="alert" style={styles.message}>
            {linkMessages[notice]}
          </Text>}
          {current !== 'reset' && <View style={styles.field}>
            <Text style={styles.label}>E-pošta</Text>
            <TextInput style={styles.input} accessibilityLabel="E-pošta" keyboardType="email-address" autoCapitalize="none"
              autoCorrect={false} autoComplete="email" placeholder="ime@primjer.me" placeholderTextColor={colors.dim}
              value={email} editable={!busy} onChangeText={setEmail} returnKeyType={mode === 'forgot' ? 'send' : 'next'}
              onSubmitEditing={() => mode === 'forgot' ? void submit() : passwordField.current?.focus()} />
          </View>}
          {current !== 'forgot' && <View style={styles.field}>
            <Text style={styles.label}>{reset ? 'Nova lozinka' : 'Lozinka'}</Text>
            <View>
              <TextInput ref={passwordField} style={[styles.input, styles.secret]} accessibilityLabel="Lozinka"
                autoCapitalize="none" autoCorrect={false} secureTextEntry={!visible}
                autoComplete={signup || reset ? 'new-password' : 'current-password'}
                placeholder={signup || reset ? 'Najmanje 8 znakova' : 'Unesi lozinku'} placeholderTextColor={colors.dim}
                value={password} editable={!busy} onChangeText={setPassword} onSubmitEditing={() => void submit()} />
              <Pressable accessibilityRole="button" accessibilityLabel={toggle} style={styles.eye} onPress={() => setVisible(!visible)}>
                {visible ? <EyeIcon color={colors.violet} size={22} /> : <EyeSlashIcon color={colors.dim} size={22} />}
              </Pressable>
            </View>
          </View>}
          {current === 'login' && <Pressable accessibilityRole="button" disabled={busy} onPress={() => changeMode('forgot')} style={styles.link}>
            <Text style={styles.linkText}>Zaboravljena lozinka?</Text>
          </Pressable>}
          {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
          {!!message && <Text accessibilityLiveRegion="polite" style={styles.message}>{message}</Text>}
          {current === 'login' && (canResend || (showNotice && notice === 'expired')) &&
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => void submit(false, true)} style={styles.link}>
              <Text style={styles.linkText}>Pošalji novi link za potvrdu</Text>
            </Pressable>}
          <Pressable accessibilityRole="button" disabled={busy} style={[styles.button, styles.primary, busy && styles.busy]} onPress={() => void submit()}>
            <Text style={styles.primaryText}>{busy ? 'Sačekaj…' : actions[current]}</Text>
          </Pressable>
          {social && !reset && <>
            <View style={styles.divider}><View style={styles.line} /><Text style={styles.muted}>ili</Text><View style={styles.line} /></View>
            <Pressable accessibilityRole="button" disabled={busy} style={[styles.button, styles.google]} onPress={() => void submit(true)}>
              <GoogleLogoIcon size={22} weight="bold" color={colors.copy} />
              <Text style={styles.label}>{signup ? 'Registruj se preko Googlea' : 'Nastavi preko Googlea'}</Text>
            </Pressable>
          </>}
          {!reset && <Pressable accessibilityRole="button" disabled={busy} onPress={() => changeMode(mode === 'login' ? 'signup' : 'login')} style={styles.link}>
            <Text style={styles.muted}>{mode === 'login' ? 'Nemaš nalog? ' : signup ? 'Već imaš nalog? ' : ''}
              <Text style={styles.linkText}>{mode === 'login' ? 'Registruj se' : 'Prijavi se'}</Text>
            </Text>
          </Pressable>}
          <View style={styles.infoLinks}>
            {[
              ['O BandLinku', 'o-bandlinku'],
              ['Privatnost', 'privatnost'],
              ['Uslovi korišćenja', 'uslovi'],
            ].map(([label, page]) => {
              const url = `https://bandlink-bend.pages.dev/${page}.html`;
              return <Text key={page} accessibilityRole="link" style={styles.infoLink}
                onPress={() => Platform.OS === 'web' ? window.open(url, '_blank', 'noopener,noreferrer') : Linking.openURL(url)}>
                {label}
              </Text>;
            })}
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.stage },
  content: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  scroll: { paddingHorizontal: 24, paddingBottom: 36, alignItems: 'center' },
  form: { width: '100%', maxWidth: 400, gap: 20 },
  infoLinks: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 16 },
  infoLink: { color: colors.copy, fontFamily: fonts.regular, fontSize: 13, lineHeight: 40, textDecorationLine: 'underline' },
  brand: { flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center' },
  wordmark: { color: colors.copy, fontFamily: fonts.medium, fontSize: 21, letterSpacing: -0.7 },
  heading: { color: colors.copy, fontFamily: fonts.medium, fontSize: 27, lineHeight: 34, letterSpacing: -1,
    textAlign: 'center', marginBottom: 12 },
  field: { gap: 8 },
  label: { color: colors.copy, fontFamily: fonts.medium, fontSize: 16 },
  input: { minHeight: 56, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: colors.panel,
    color: colors.copy, borderWidth: 1, borderColor: '#413844', borderRadius: 14, fontSize: 16, fontFamily: fonts.regular },
  secret: { paddingRight: 54 },
  eye: { position: 'absolute', right: 4, top: 0, bottom: 0, width: 48, alignItems: 'center', justifyContent: 'center' },
  button: { minHeight: 54, paddingHorizontal: 12, borderRadius: 14, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'center', gap: 10 },
  primary: { backgroundColor: colors.violet },
  primaryText: { fontFamily: fonts.medium, fontSize: 17, color: colors.violetInk },
  google: { borderColor: '#413844', borderWidth: 1, backgroundColor: colors.panel },
  busy: { opacity: 0.62 },
  link: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', marginVertical: -8 },
  linkText: { fontFamily: fonts.medium, color: '#FFE0F4', fontSize: 15 },
  muted: { color: colors.copy, fontSize: 15, fontFamily: fonts.regular, textAlign: 'center' },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  line: { height: 1, flex: 1, backgroundColor: '#F6D4EC70' },
  error: { fontSize: 15, lineHeight: 21, color: colors.danger, textAlign: 'center' },
  message: { fontSize: 15, lineHeight: 21, color: colors.live, textAlign: 'center' },
});
