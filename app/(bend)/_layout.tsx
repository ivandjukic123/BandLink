import { Redirect, Stack } from 'expo-router';
import { useAuth } from '../../src/auth';
import { LiveProvider } from '../../src/live';
import { sheetOptions } from '../../src/sheet-screen';
import { LoadingLine, Screen } from '../../src/ui';

export const unstable_settings = { initialRouteName: '(tabs)' };

const sheets = [
  'pocetna/profil',
  'pocetna/podesavanja',
  'pocetna/qr',
  'repertoar/lista',
  'repertoar/[id]',
  'repertoar/novi',
  'repertoar/uredi',
  'repertoar/uvoz',
  'narudzbe/[id]',
];

export default function BandLayout() {
  const auth = useAuth();
  if (!auth.enabled) return <BandStack />;
  if (!auth.ready || (auth.user && auth.memberships === null)) {
    return <Screen><LoadingLine label="Učitavamo BandLink…" /></Screen>;
  }
  if (!auth.membership) return <Redirect href="/" />;
  return <LiveProvider key={auth.membership.band_id} bandId={auth.membership.band_id}>
    <BandStack />
  </LiveProvider>;
}

function BandStack() {
  return <Stack initialRouteName="(tabs)" screenOptions={{ headerShown: false }}>
    <Stack.Screen name="(tabs)" />
    {sheets.map((name) => <Stack.Screen key={name} name={name} options={sheetOptions} />)}
  </Stack>;
}
