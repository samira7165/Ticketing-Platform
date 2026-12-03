import { Nav } from '@/components/Nav';
import { Footer } from '@/components/Footer';
import { ScrollFx } from '@/components/ScrollFx';
import { DevPass } from '@/components/DevPass';
import { devSkipRegistration, devTestGp } from '@/lib/dev';

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Nav />
      <main>{children}</main>
      <Footer />
      <ScrollFx />
      {devSkipRegistration() && <DevPass defaultGp={devTestGp()} />}
    </>
  );
}
