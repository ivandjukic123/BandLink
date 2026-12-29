import { useIsFocused } from '@react-navigation/native';
import { motion, useAnimate } from 'motion/react';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { colors } from './theme';

export function SelectionMotion({ selected, children }: { selected: boolean; children: ReactNode }) {
  const [scope, animate] = useAnimate<HTMLDivElement>();
  const previous = useRef(selected);
  useEffect(() => {
    if (previous.current === selected) return;
    previous.current = selected;
    const playback = animate(scope.current, {
      scale: [1, selected ? 1.2 : 0.92, 1],
      rotate: [0, selected ? -6 : 0, 0],
    }, { duration: 0.28, times: [0, 0.38, 1], ease: 'easeOut' });
    return () => playback.stop();
  }, [selected, animate, scope]);
  return <div ref={scope} style={{ display: 'flex' }}>{children}</div>;
}

export function TabTrack({ index }: { index: number }) {
  const track = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ x: number; y: number }>();
  useLayoutEffect(() => {
    const container = track.current;
    const tab = container?.closest('[data-testid="band-tab-host"]')?.querySelectorAll('[role="tab"]')[index];
    const glyph = tab?.querySelector('[data-testid="band-tab-glyph"]');
    if (!container || !tab || !glyph) return;
    const measure = () => {
      const origin = container.getBoundingClientRect();
      const target = glyph.getBoundingClientRect();
      const x = target.x - origin.x;
      const y = target.y - origin.y;
      setPosition(previous => previous?.x === x && previous.y === y ? previous : { x, y });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    observer.observe(tab);
    return () => observer.disconnect();
  }, [index]);
  return <div ref={track} aria-hidden="true" style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
    {position && <motion.div initial={false} animate={position} data-tab-indicator
      transition={{ type: 'spring', stiffness: 520, damping: 42 }}
      style={{ position: 'absolute', width: 56, height: 30, borderRadius: 12, background: colors.raisin }} />}
  </div>;
}

export function PageMotion({ children }: { children: ReactNode }) {
  const focused = useIsFocused();
  return <motion.div initial={{ opacity: 0.7, y: 7 }}
    animate={focused ? { opacity: 1, y: 0 } : { opacity: 0.7, y: 7 }}
    transition={{ duration: 0.19, ease: 'easeOut' }}
    style={{ display: 'flex', flex: 1, flexDirection: 'column', minHeight: 0 }}>
    {children}
  </motion.div>;
}

export const webMotion = true;
