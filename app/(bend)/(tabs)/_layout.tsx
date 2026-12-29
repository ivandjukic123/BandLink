import { BottomTabBar } from '@react-navigation/bottom-tabs';
import { Tabs } from 'expo-router';
import { createContext, useContext, useEffect, useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, fonts, SelectionMotion } from '../../../src/ui';
import { BandGlyph, type BrandGlyph } from '../../../src/brand';
import { TabTrack, webMotion } from '../../../src/motion';
import { useActivity } from '../../../src/activity';

const tabs: { name: string; title: string; icon: BrandGlyph }[] = [
  { name: 'pocetna', title: 'Početna', icon: 'home' },
  { name: 'repertoar', title: 'Repertoar', icon: 'library' },
  { name: 'narudzbe', title: 'Narudžbe', icon: 'orders' },
  { name: 'signali', title: 'Signali', icon: 'signals' },
];
const FocusedTab = createContext({ name: '', index: 0, unreadOrders: false, unreadSignals: false });

function useUnreadIndicator<T extends { id: string | number }>(
  showId: string | undefined, entries: T[], viewing: boolean, isNew: (entry: T) => boolean,
) {
  const [seen, setSeen] = useState<{ showId: string; ids: Set<string | number> }>();
  useEffect(() => {
    if (!showId || !viewing) return;
    setSeen((previous) => {
      const ids = previous?.showId === showId ? previous.ids : new Set<string | number>();
      if (previous?.showId === showId && entries.every(({ id }) => ids.has(id))) return previous;
      return { showId, ids: new Set([...ids, ...entries.map(({ id }) => id)]) };
    });
  }, [entries, viewing, showId]);
  return Boolean(showId && !viewing && entries.some((entry) =>
    isNew(entry) && (seen?.showId !== showId || !seen.ids.has(entry.id))));
}

function TransitionTabBar(props: React.ComponentProps<typeof BottomTabBar>) {
  const index = props.state.index;
  const name = props.state.routes[index].name;
  const { orders, signals, performance } = useActivity();
  const showId = performance?.id;
  const unreadOrders = useUnreadIndicator(showId, orders, name === 'narudzbe', (order) => order.status === 'new');
  const unreadSignals = useUnreadIndicator(showId, signals, name === 'signali', () => true);
  const bar = <BottomTabBar {...props} />;
  return <FocusedTab.Provider value={{ name, index, unreadOrders, unreadSignals }}>
    <View testID="band-tab-host" style={{ backgroundColor: colors.stage }}>{bar}</View>
  </FocusedTab.Provider>;
}

function NavigationTrack() {
  return <TabTrack index={useContext(FocusedTab).index} />;
}

function TabGlyph({ name, icon, color, focused }: {
  name: string; icon: BrandGlyph; color: string; focused: boolean;
}) {
  const currentTab = useContext(FocusedTab);
  const active = currentTab.name === name;
  const ordersDot = name === 'narudzbe' && currentTab.unreadOrders;
  const signalsDot = name === 'signali' && currentTab.unreadSignals;
  const glyph = <View style={{
      width: 56, height: 30, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
      backgroundColor: !webMotion && active && focused ? colors.raisin : 'transparent',
    }} testID="band-tab-glyph">
      <BandGlyph name={icon} color={color} size={21} />
      {(ordersDot || signalsDot) && <View pointerEvents="none" testID={ordersDot ? 'unread-orders-dot' : 'unread-signals-dot'}
        style={{ position: 'absolute', top: 2, right: 13, width: 10, height: 10,
          borderRadius: 5, borderWidth: 1, borderColor: colors.panel, backgroundColor: ordersDot ? colors.live : '#F5CB67' }} />}
    </View>;
  return webMotion ? glyph : <SelectionMotion selected={active}>{glyph}</SelectionMotion>;
}
export default function BandTabs() {
  const { bottom } = useSafeAreaInsets();
  return <Tabs tabBar={(props) => <TransitionTabBar {...props} />} screenOptions={{
    headerShown: false,
    animation: webMotion ? 'none' : 'fade',
    tabBarActiveTintColor: colors.violet,
    tabBarInactiveTintColor: colors.dim,
    tabBarBackground: webMotion ? NavigationTrack : undefined,
    tabBarLabelStyle: { fontSize: 11, fontFamily: fonts.medium, paddingBottom: 4 },
    tabBarItemStyle: { minHeight: 58 },
    tabBarStyle: {
      height: 72 + bottom, backgroundColor: colors.panel, borderColor: colors.line, borderWidth: 1,
      borderRadius: 24, paddingTop: 5, width: '94%', maxWidth: 568, marginBottom: 7, alignSelf: 'center',
    },
    sceneStyle: { backgroundColor: colors.stage },
  }}>
    {tabs.map((tab) => <Tabs.Screen key={tab.name} name={tab.name} options={{
      title: tab.title, tabBarIcon: ({ color, focused }) =>
        <TabGlyph name={tab.name} icon={tab.icon} color={color} focused={focused} />,
    }} />)}
  </Tabs>;
}
