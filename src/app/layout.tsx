import type { Metadata } from 'next';
import { Funnel_Display, Funnel_Sans, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import './daylight.css';
import { Tooltips } from '@/components/ui/Tooltips';
import { OfflineNotice } from '@/components/OfflineNotice';
import { THEME_SCRIPT } from '@/components/theme';

const display = Funnel_Display({ subsets: ['latin'], variable: '--font-funnel-display' });
const sans = Funnel_Sans({ subsets: ['latin'], variable: '--font-funnel-sans' });
const name = Plus_Jakarta_Sans({ subsets: ['latin'], weight: '700', variable: '--font-name' });

export const metadata: Metadata = {
  title: { default: 'Pinned', template: '%s · Pinned' },
  description: 'Keeps the dates of the events you care about, and emails you before they pass.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable} ${name.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        {children}
        <OfflineNotice />
        <Tooltips />
      </body>
    </html>
  );
}
