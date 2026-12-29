import '../global.css';
import { DarkTheme, ThemeProvider } from '@react-navigation/native';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { DemoProvider } from '../src/demo';
import { AuthProvider } from '../src/auth';
import { colors } from '../src/ui';

const navigationTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: colors.stage,
    card: colors.panel,
    border: colors.line,
    text: colors.copy,
    primary: colors.violet,
  },
};

export default function RootLayout() {
  const [fontsReady, fontError] = useFonts({
    GeistLight: require('../assets/fonts/Geist-Light.ttf'),
    GeistRegular: require('../assets/fonts/Geist-Regular.ttf'),
    GeistMedium: require('../assets/fonts/Geist-Medium.ttf'),
  });
  if (!fontsReady && !fontError) return null;
  return <ThemeProvider value={navigationTheme}><AuthProvider><DemoProvider>
    <StatusBar style="light" />
    <Stack screenOptions={{ headerShown: false, animation: 'fade', contentStyle: { backgroundColor: colors.stage } }} />
  </DemoProvider></AuthProvider></ThemeProvider>;
}
