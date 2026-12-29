import { useIsFocused } from '@react-navigation/native';
import { motion } from 'motion/react';
import { useEffect, useRef, type ReactNode } from 'react';

export function SheetMotion({ children, disabled, onClose }: { children: ReactNode; disabled: boolean; onClose: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  const focused = useIsFocused();
  const close = useRef(onClose);
  const closeDisabled = useRef(disabled);
  close.current = onClose;
  closeDisabled.current = disabled;

  useEffect(() => {
    if (!focused) return;
    const node = panel.current;
    if (!node) return;
    const previous = document.activeElement;
    (node.querySelector<HTMLElement>('[data-testid="sheet-close"]') ?? node).focus({ preventScroll: true });
    const keyDown = (event: KeyboardEvent) => {
      if (document.querySelector('[data-testid="band-island"]')) return;
      if (event.key === 'Escape' && !closeDisabled.current) {
        event.preventDefault();
        close.current();
      }
      if (event.key !== 'Tab') return;
      const focusable = Array.from(node.querySelectorAll<HTMLElement>('a[href], button, input, textarea, select, [tabindex="0"]'))
        .filter((element) => !element.matches(':disabled,[aria-disabled="true"]') && element.getClientRects().length);
      const first = focusable[0];
      const last = focusable.at(-1);
      if (!first || !node.contains(document.activeElement)
        || (event.shiftKey ? document.activeElement === first : document.activeElement === last)) {
        event.preventDefault();
        (event.shiftKey ? last ?? node : first ?? node).focus();
      }
    };
    document.addEventListener('keydown', keyDown);
    return () => {
      document.removeEventListener('keydown', keyDown);
      if (previous instanceof HTMLElement && previous.isConnected && node.contains(document.activeElement)) previous.focus({ preventScroll: true });
    };
  }, [focused]);

  return <motion.div ref={panel} role="dialog" aria-modal="true" aria-label="BandLink" tabIndex={-1}
    initial={{ y: 36 }} animate={{ y: 0 }}
    transition={{ duration: 0.24, ease: 'easeOut' }}
    style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', outline: 'none' }}>
    {children}
  </motion.div>;
}
