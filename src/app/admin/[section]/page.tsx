import { notFound } from 'next/navigation';
import { AdminScreen } from '../AdminScreen';
import { adminSections, type AdminSection } from '../sections';

export default async function AdminSectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (section === 'overview' || !Object.hasOwn(adminSections, section)) notFound();
  return <AdminScreen section={section as AdminSection} />;
}
