import type { Metadata } from 'next';
import './globals.css';
import { Nav } from '@/components/Nav';
import { Footer } from '@/components/Footer';
import { ScrollFx } from '@/components/ScrollFx';

export const metadata: Metadata = {
  title: 'Cholo Bangladesh — Get your pass',
  description: 'Free concert passes for Grameenphone customers. Register, verify by OTP, and get your digital ticket.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Nav />
        <main>{children}</main>
        <Footer />
        <ScrollFx />
      </body>
    </html>
  );
}
