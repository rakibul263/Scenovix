import type { ReactNode } from 'react';

import { PublicFooter } from '@/components/catalogue/public-footer';
import { PublicHeader } from '@/components/catalogue/public-header';

export function CustomerShell({ children }: { children: ReactNode }) {
  return (
    <div className="bg-background text-foreground flex min-h-screen flex-col">
      <PublicHeader />
      <div className="flex-1">{children}</div>
      <PublicFooter />
    </div>
  );
}
