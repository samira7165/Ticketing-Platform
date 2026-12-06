import { databaseRoute } from '@/lib/mysql';
import { NextResponse } from 'next/server';
import { daysWithStatus } from '@/lib/store';

export const dynamic = 'force-dynamic';

function handleGET() {
  return NextResponse.json({ days: daysWithStatus() });
}

export const GET = databaseRoute(handleGET, false);
