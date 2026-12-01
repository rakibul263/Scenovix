import '@/styles/globals.css';

import { APP_NAME, APP_TAGLINE } from '@scenovix/shared';
import type { Metadata, Viewport } from 'next';
import { JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import type { ReactNode } from 'react';

import { ToastProvider } from '@/components/ui/toast';
import { publicEnv } from '@/lib/env';
import { AuthProvider } from '@/providers/auth-provider';
import { BranchPreferenceProvider } from '@/providers/branch-preference-provider';
import { QueryProvider } from '@/providers/query-provider';
import { RealtimeProvider } from '@/providers/realtime-provider';

const fontSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-sans',
  display: 'swap',
});

const fontMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    default: `${publicEnv.NEXT_PUBLIC_APP_NAME} — ${APP_TAGLINE}`,
    template: `%s | ${APP_NAME}`,
  },
  description:
    'Discover films, explore cinema branches, view live local showtimes, and reserve seats online with Scenovix.',
  openGraph: {
    type: 'website',
    siteName: APP_NAME,
    title: `${publicEnv.NEXT_PUBLIC_APP_NAME} — ${APP_TAGLINE}`,
    description:
      'Discover films, explore cinema branches, view live local showtimes, and reserve seats online with Scenovix.',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#09090b',
};

interface RootLayoutProps {
  children: ReactNode;
}

export default function RootLayout({ children }: RootLayoutProps) {
  return (
    <html lang="en" className={`${fontSans.variable} ${fontMono.variable} dark`}>
      <body className="bg-background text-foreground min-h-screen font-sans">
        <QueryProvider>
          <ToastProvider>
            <AuthProvider>
              <RealtimeProvider>
                <BranchPreferenceProvider>{children}</BranchPreferenceProvider>
              </RealtimeProvider>
            </AuthProvider>
          </ToastProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
