import { Suspense } from 'react';
import { RegisterFlow } from './RegisterFlow';

export const metadata = { title: 'Get your pass — Cholo Bangladesh' };

export default function RegisterPage() {
  return (
    <section style={{ minHeight: 'calc(100vh - 72px)', padding: '48px 20px 96px', display: 'flex', justifyContent: 'center' }}>
      <Suspense fallback={null}>
        <RegisterFlow />
      </Suspense>
    </section>
  );
}
