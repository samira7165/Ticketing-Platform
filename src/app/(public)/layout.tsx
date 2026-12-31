import { Nav } from '@/components/Nav';
import { Footer } from '@/components/Footer';
import { ScrollFx } from '@/components/ScrollFx';
import { DevPass } from '@/components/DevPass';
import { PageWipe } from '@/components/motion/PageWipe';
import { SmoothScroll } from '@/components/motion/SmoothScroll';
import { devSkipRegistration, devTestGp } from '@/lib/dev';

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Nav />
      <main><PageWipe>{children}</PageWipe></main>
      <Footer />
      <ScrollFx />
      <SmoothScroll />
      {devSkipRegistration() && <DevPass defaultGp={devTestGp()} />}
    </>
  );
}
