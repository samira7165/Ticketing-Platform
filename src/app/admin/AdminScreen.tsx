import { cookies } from 'next/headers';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ADMIN_COOKIE, adminEnabled, adminSession, bootstrapAvailable } from '@/lib/admin-auth';
import { adminRoles, canAdmin } from '@/lib/admin-roles';
import { withDatabase } from '@/lib/mysql';
import { AdminLogin } from './AdminLogin';
import { AdminDashboard } from './AdminDashboard';
import { adminSections, type AdminSection } from './sections';

export async function AdminScreen({ section }: { section: AdminSection }) {
  const token = (await cookies()).get(ADMIN_COOKIE)?.value;
  const { session, enabled, setup } = await withDatabase(() => ({
    session: adminSession(token), enabled: adminEnabled(), setup: bootstrapAvailable(),
  }));

  if (!session) {
    return (
      <main className="admin-sign-in">
        <Link className="admin-brand" href="/">Cholo Bangladesh</Link>
        <AdminLogin enabled={enabled} setup={setup} />
      </main>
    );
  }

  const allowed = Object.entries(adminSections).filter(([, item]) => canAdmin(session.role, item.permission));
  if (!canAdmin(session.role, adminSections[section].permission)) redirect(allowed[0][1].href);

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <Link className="admin-brand" href="/admin"><span>Cholo Bangladesh</span><small>Admin workspace</small></Link>
        <nav aria-label="Admin navigation">
          {allowed.map(([key, item]) => (
            <Link key={key} href={item.href} aria-current={section === key ? 'page' : undefined}>{item.title}</Link>
          ))}
        </nav>
        <Link className="admin-public-link" href="/">View public site <span aria-hidden="true">↗</span></Link>
      </aside>
      <main className="admin-main">
        <AdminDashboard view={section} identity={{ username: session.username, roleLabel: adminRoles[session.role].label, setup: session.bootstrap }} />
      </main>
    </div>
  );
}
