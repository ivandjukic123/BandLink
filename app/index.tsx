import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { Action, Heading, Row, Screen } from '../src/ui';
import { BrandMark, StageWave } from '../src/brand';
import { useAuth } from '../src/auth';
import { supabase } from '../src/supabase';
import { AccountForm } from '../src/account-form';
import { BandSetup } from '../src/band-setup';

export default function Welcome() {
  const auth = useAuth();
  const [error, setError] = useState('');
  const { code, reset, error: callbackError, error_code, notice } = useLocalSearchParams<{
    code?: string; reset?: string; error?: string; error_code?: string; notice?: string;
  }>();
  // Supabase can return expired links in the URL fragment, outside the router's query parameters.
  const fragment = Platform.OS === 'web' && !notice ? new URLSearchParams(window.location.hash.slice(1)) : null;
  const linkError = !notice && (error_code || fragment?.get('error_code') || callbackError || fragment?.get('error'));

  if (auth.enabled && (!auth.ready || code || linkError || (reset === '1' && auth.user))) {
    return <AccountForm code={code} callbackError={linkError || undefined} recovery={reset === '1'} ready={auth.ready} />;
  }
  if (auth.user && notice === 'existing-session') return <Screen>
    <Heading title="Prijava nije završena" />
    <Text className="font-sans text-base text-dim">Link nije otvorio novu sesiju. Trenutno si prijavljen kao {auth.user.email}.</Text>
    <Action title="Nastavi sa ovim nalogom" onPress={() => router.replace('/')} />
    <Action title="Odjavi se" secondary onPress={async () => {
      const result = await supabase?.auth.signOut({ scope: 'local' });
      if (result?.error) setError('Odjava nije uspjela. Pokušaj ponovo.');
    }} />
    {!!error && <Text accessibilityRole="alert" className="text-danger">{error}</Text>}
  </Screen>;
  if (auth.enabled && auth.membership) return <Redirect href="/pocetna" />;
  if (auth.user && auth.memberships?.length === 0 && !auth.membershipError) return <BandSetup key={auth.user.id} confirmed={notice === 'confirmed' && !!auth.user.email_confirmed_at} />;
  if (auth.user) return <Screen>
    <Heading title="Moji bendovi" />
    {!auth.memberships ? <Text className="font-sans text-base text-dim">Učitavamo bendove…</Text>
      : auth.memberships.length === 0 ? <Text className="font-sans text-base leading-6 text-dim">
        {auth.membershipError ?? 'Tvoj nalog još nije povezan s bendom.'}
      </Text>
        : auth.memberships.map((row) =>
          <Row key={row.band_id} title={row.bands.name} icon="musical-notes-outline" onPress={() => auth.choose(row.band_id)} />,
        )}
    {auth.memberships?.length === 0 && <Action title="Pokušaj ponovo" onPress={auth.reload} />}
    <Action title="Odjavi se" secondary onPress={async () => {
      try {
        const result = await supabase?.auth.signOut({ scope: 'local' });
        if (result?.error) throw result.error;
      } catch { setError('Odjava nije uspjela. Pokušaj ponovo.'); }
    }} />
    {error && <Text className="font-sans text-base text-dim" accessibilityRole="alert">{error}</Text>}
  </Screen>;

  if (auth.enabled) return <AccountForm ready notice={notice} />;
  return <Screen>
    <View className="mt-4 gap-7">
      <LinearGradient colors={['#291837', '#663456', '#8A466D']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
        style={{ borderRadius: 30, borderWidth: 1, borderColor: '#694060', padding: 20, gap: 18, overflow: 'hidden' }}>
        <View className="flex-row items-center gap-3">
          <BrandMark size={50} />
          <Text className="font-interface text-2xl tracking-tight text-copy">BandLink</Text>
        </View>
        <StageWave />
      </LinearGradient>
      <Text accessibilityRole="header" className="text-5xl font-interface tracking-tight text-copy">Sve za bend, na bini.</Text>
      <Text className="font-sans text-lg leading-7 text-dim">Pratite narudžbe, pronađite pjesmu i pošaljite signal timu tokom nastupa.</Text>
      <Action title="Otvori demonstraciju" onPress={() => router.replace('/pocetna')} />
    </View>
  </Screen>;
}
