import { closeSheet, SheetScreen } from '../../../src/sheet-screen';
import { router } from 'expo-router';
import { Linking, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { useAuth } from '../../../src/auth';
import { bandGuestUrl } from '../../../src/supabase';
import { Action, Heading } from '../../../src/ui';

export default function BandQr() {
  const { membership } = useAuth();
  const url = membership ? bandGuestUrl(membership.bands.slug) : null;
  return <SheetScreen onClose={() => closeSheet('/pocetna')}>
    <Heading title="QR kod benda" subtitle={membership?.bands.name} />
    {url ? <>
      <View accessible accessibilityLabel="Trajni QR kod za naručivanje pjesama"
        className="self-center rounded-2xl bg-white p-5">
        <QRCode value={url} size={192} quietZone={12} color="#151021" backgroundColor="#FFFFFF" />
      </View>
      <Text className="font-sans text-base leading-6 text-copy">Isti QR kod koristi se na svakom nastupu benda.</Text>
      <Text selectable className="font-sans text-base leading-6 text-dim">{url}</Text>
      <Action title="Otvori portal za goste" onPress={() => void Linking.openURL(url)} />
    </> : <Text className="font-sans text-base leading-6 text-dim">QR kod će biti dostupan kad se podesi javna adresa portala za goste.</Text>}
  </SheetScreen>;
}
