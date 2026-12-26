import { withDatabase } from '@/lib/mysql';
export const dynamic = 'force-dynamic';

import { Suspense } from 'react';
import { getContent } from '@/lib/content';
import { RegisterFlow } from './RegisterFlow';

export const metadata = { title: 'Get your pass — Cholo Bangladesh' };

function renderRegisterPage() {
  return (
    <section className="stage reg-page">
      <Suspense fallback={null}>
        <RegisterFlow venue={getContent().event.venue} bands={getContent().nights[0]?.bands ?? []} />
      </Suspense>
    </section>
  );
}

export default async function RegisterPage() {
  return withDatabase(renderRegisterPage);
}
