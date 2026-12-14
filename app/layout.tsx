import type { Metadata, Viewport } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import { loadCourse } from '@/lib/content';
import { THEME_SCRIPT } from '@/lib/theme';
import 'katex/dist/katex.min.css';
import './globals.css';

// Self-hosted by Next.js at build time: no render-blocking request to Google, no layout shift.
// headings use the monospace face: the app should read like a database console
const display = JetBrains_Mono({ weight: ['500', '700', '800'], subsets: ['latin'], display: 'swap', variable: '--font-display' });
const body = Inter({ weight: ['400', '500', '600', '700', '800'], subsets: ['latin'], display: 'swap', variable: '--font-body' });
const mono = JetBrains_Mono({ weight: ['400', '500', '700'], subsets: ['latin'], display: 'swap', variable: '--font-mono' });

export function generateMetadata(): Metadata {
  const c = loadCourse();
  return { title: c.title, description: c.tagline || c.subtitle || `Practice ${c.title}`, icons: { icon: "/icon.svg" } };
}

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#0b1422' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
