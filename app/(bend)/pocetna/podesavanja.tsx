import { closeSheet, SheetScreen } from '../../../src/sheet-screen';
import { router } from 'expo-router';
import { Heading, Row } from '../../../src/ui';

export default function Settings() {
  return <SheetScreen onClose={() => closeSheet('/pocetna')}>
    <Heading title="Podešavanja" />
    <Row title="Trajni QR kod benda" subtitle="Prikaži ili kopiraj link za goste"
      icon="qr-code" onPress={() => router.push('/pocetna/qr')} />
  </SheetScreen>;
}
