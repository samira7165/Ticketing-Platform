import { Nav } from '@/components/Nav';
import { Footer } from '@/components/Footer';
import { ScrollFx } from '@/components/ScrollFx';
import { DevPass } from '@/components/DevPass';
import { Magnetic } from '@/components/motion/Magnetic';
import { PageWipe } from '@/components/motion/PageWipe';
import { devSkipRegistration, devTestGp } from '@/lib/dev';

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Nav />
      <main><PageWipe>{children}</PageWipe></main>
      <Footer />
      <ScrollFx />
      <Magnetic />
      {devSkipRegistration() && <DevPass defaultGp={devTestGp()} />}
    </>
  );
}
