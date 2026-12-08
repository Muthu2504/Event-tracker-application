import type { Metadata } from 'next';
import { Inter, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import { Tooltips } from '@/components/ui/Tooltips';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });
// The name only; everything else stays in Inter.
const brand = Plus_Jakarta_Sans({ subsets: ['latin'], weight: '700', variable: '--font-brand' });

export const metadata: Metadata = {
  title: 'Eventry',
  description: 'Never miss a design event again.',
};

// Sets the theme before first paint, following the system preference.
const themeScript = `document.documentElement.dataset.theme=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${brand.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        {children}
        <Tooltips />
      </body>
    </html>
  );
}
