import { cookies } from 'next/headers';
import { ADMIN_COOKIE, adminEnabled, isValidSession } from '@/lib/admin-auth';
import { AdminLogin } from './AdminLogin';
import { AdminDashboard } from './AdminDashboard';

export const metadata = { title: 'Admin — Cholo Bangladesh', robots: { index: false, follow: false } };

export default async function AdminPage() {
  const session = (await cookies()).get(ADMIN_COOKIE)?.value;
  const loggedIn = isValidSession(session);

  return (
    <section style={{ minHeight: 'calc(100vh - 72px)', padding: '40px 0 96px' }}>
      <div className="wrap">
        {loggedIn ? <AdminDashboard /> : <AdminLogin enabled={adminEnabled()} />}
      </div>
    </section>
  );
}
