import type { Metadata } from 'next';
import './globals.css';

// Every page reads live content (line-up, event details, lyrics) that admins can change at any time.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Cholo Bangladesh — Get your pass',
  description: 'Free concert passes for Grameenphone customers. Register, verify by OTP, and get your digital ticket.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
