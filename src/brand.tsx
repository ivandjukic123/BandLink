import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Defs, LinearGradient as SvgGradient, Path, Rect, Stop } from 'react-native-svg';

const marks = {
  brand: 'M3 12h3l2.1-5.5L12 18l3.5-11 2.3 5H21',
  home: 'M3.5 10.6 12 4l8.5 6.6v8a1.6 1.6 0 0 1-1.6 1.6H5.1a1.6 1.6 0 0 1-1.6-1.6zm6.2 9.1v-5.4h4.6v5.4',
  library: 'M4.5 5.5h3.8a1 1 0 0 1 1 1v12h-3.8a1 1 0 0 1-1-1zm4.8 13h4.6V5.5h-3.6a1 1 0 0 0-1 1zm4.6-11.8 3.6-1a1 1 0 0 1 1.2.7l3 10.7-4.6 1.3z',
  orders: 'M6 4.5h8.5l4 4v10a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-13a1 1 0 0 1 1-1zm8 0v4.8h4.5M8 13h7m-7 3.5h4',
  signals: 'M3 12h3l2-3.8 3.3 7.6 3.3-9.1 2.8 5.3H21M5 6.3l1.2-1.2M18.3 17.5l1.2-1.2',
} as const;

export type BrandGlyph = keyof typeof marks;

export function BandGlyph({ name, color, size = 24, strokeWidth = 1.65 }: { name: BrandGlyph; color: string; size?: number; strokeWidth?: number }) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
    <Path d={marks[name]} stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    {name === 'brand' && <><Circle cx={3} cy={12} r={1.25} fill={color} /><Circle cx={21} cy={12} r={1.25} fill={color} /></>}
  </Svg>;
}

export function BrandMark({ size = 44 }: { size?: number }) {
  return <LinearGradient colors={['#6D3A69', '#301B39']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
    style={{ width: size, height: size, borderRadius: size * 0.34, borderWidth: 1, borderColor: '#935B89', alignItems: 'center', justifyContent: 'center' }}>
    <BandGlyph name="brand" color="#FFF0FA" size={size * 0.58} />
  </LinearGradient>;
}

const bars = [11, 19, 31, 26, 48, 39, 22, 34, 59, 73, 44, 63, 99, 79, 62, 89, 104, 68, 50, 75, 90, 59, 34, 47, 67, 48, 31, 18, 27, 13, 8];

export function StageWave() {
  return <Svg viewBox="0 0 310 120" width="100%" height={100} preserveAspectRatio="none" aria-hidden>
    <Defs><SvgGradient id="bandlink-wave" x1="0%" y1="0%" x2="0%" y2="100%">
      <Stop offset="0" stopColor="#FFD9F5" stopOpacity={0.65} />
      <Stop offset="1" stopColor="#F7BCE6" stopOpacity={0.12} />
    </SvgGradient></Defs>
    {bars.map((bar, index) => <Rect key={index} x={index * 10 + 2} y={114 - bar} width={5} height={bar} rx={2.5} fill="url(#bandlink-wave)" />)}
  </Svg>;
}
