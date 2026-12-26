import type { Metadata } from 'next';
import { Bricolage_Grotesque, Hind_Siliguri, Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';

// Every page reads live content (line-up, event details, lyrics) that admins can change at any time.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Cholo Bangladesh — Get your pass',
  description: 'Free concert passes for Grameenphone customers. Register, verify by OTP, and get your digital ticket.',
};

const display = Bricolage_Grotesque({ subsets: ['latin'], weight: ['500', '700', '800'], variable: '--font-display', display: 'swap' });
const body = Inter({ subsets: ['latin'], variable: '--font-body', display: 'swap' });
const bangla = Hind_Siliguri({ subsets: ['bengali', 'latin'], weight: ['500', '700'], variable: '--font-bn', display: 'swap', preload: false });
const mono = JetBrains_Mono({ subsets: ['latin'], weight: ['500'], variable: '--font-mono', display: 'swap', preload: false });

// Runs before first paint: marks that JavaScript is on (so scroll-driven pieces can start in their
// "before" state without a flash) and decides whether the landing intro plays. It plays once per
// session and never with reduced motion. Without JavaScript none of this runs and everything shows.
const boot = `(function(d){var h=d.documentElement;h.classList.add('js');try{var r=matchMedia('(prefers-reduced-motion: reduce)').matches,f=matchMedia('(min-width: 900px) and (hover: hover) and (pointer: fine)').matches;if(!r&&f&&!sessionStorage.getItem('gpc-intro'))h.dataset.intro='play';}catch(e){}})(document);`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // The boot script adds a class and a data attribute to <html> before React hydrates.
    <html lang="en" className={`${display.variable} ${body.variable} ${bangla.variable} ${mono.variable}`} suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: boot }} />
        {children}
      </body>
    </html>
  );
}
