import { cookies } from 'next/headers';
import Link from 'next/link';
import { ADMIN_COOKIE, adminEnabled, isValidSession } from '@/lib/admin-auth';
import { AdminLogin } from './AdminLogin';
import { AdminDashboard } from './AdminDashboard';
import { adminSections, type AdminSection } from './sections';

export async function AdminScreen({ section }: { section: AdminSection }) {
  const session = (await cookies()).get(ADMIN_COOKIE)?.value;

  if (!isValidSession(session)) {
    return (
      <main className="admin-sign-in">
        <Link className="admin-brand" href="/">Cholo Bangladesh</Link>
        <AdminLogin enabled={adminEnabled()} />
      </main>
    );
  }

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <Link className="admin-brand" href="/admin"><span>Cholo Bangladesh</span><small>Admin workspace</small></Link>
        <nav aria-label="Admin navigation">
          {Object.entries(adminSections).map(([key, item]) => (
            <Link key={key} href={item.href} aria-current={section === key ? 'page' : undefined}>{item.title}</Link>
          ))}
        </nav>
        <Link className="admin-public-link" href="/">View public site <span aria-hidden="true">↗</span></Link>
      </aside>
      <main className="admin-main">
        <AdminDashboard view={section} />
      </main>
    </div>
  );
}
