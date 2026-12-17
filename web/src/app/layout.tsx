import type { Metadata } from 'next';
import './globals.css';
import './gno.css';
import './editorial.css';
import { ClientLayout } from '@/components/ClientLayout';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Fossil — A record of collective belief',
  description: 'An archive of what a community believed at a moment in time.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" suppressHydrationWarning><head>
    <link rel="icon" href="/identity/fossil-favicon-light.svg" type="image/svg+xml" />
    <link rel="preload" href="/fonts/MartianMono-variable.ttf" as="font" type="font/ttf" crossOrigin="anonymous" />
  </head><body><ClientLayout>{children}</ClientLayout></body></html>;
}
