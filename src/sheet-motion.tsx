import type { ReactNode } from 'react';

export function SheetMotion({ children }: { children: ReactNode; disabled: boolean; onClose: () => void }) {
  return <>{children}</>;
}
