import './admin.css';

export const metadata = { title: 'Cholo Admin', robots: { index: false, follow: false } };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <div className="admin-workspace">{children}</div>;
}
