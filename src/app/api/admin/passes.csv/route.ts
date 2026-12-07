import { databaseRoute } from '@/lib/mysql';
import { type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { db } from '@/lib/store';

export const dynamic = 'force-dynamic';

// GET /api/admin/passes.csv?day=1  (omit day for all nights)
function handleGET(req: NextRequest) {
  const denied = requireAdmin(req, 'operations');
  if (denied) return denied;

  const day = Number(req.nextUrl.searchParams.get('day')) || null;
  const rows = [...db.passes.values()]
    .filter((p) => !day || p.day === day)
    .sort((a, b) => a.createdAt - b.createdAt);

  // Quote every cell and neutralise leading = + - @ so spreadsheets don't run formulas.
  const cell = (v: string | number) => {
    let s = String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };
  const lines = [
    ['Pass ID', 'Day', 'Name', 'Contact no.', 'GP no.', 'Registered at'].map(cell).join(','),
    ...rows.map((p) => [p.id, p.day, p.name, p.phone, p.gp, new Date(p.createdAt).toISOString()].map(cell).join(',')),
  ];

  return new Response('﻿' + lines.join('\r\n'), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="passes-${day ? `day-${day}` : 'all'}.csv"`,
    },
  });
}

export const GET = databaseRoute(handleGET, false);
