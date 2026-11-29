import { NextResponse } from 'next/server';
import { daysWithStatus } from '@/lib/store';

export const dynamic = 'force-dynamic';

export function GET() {
  return NextResponse.json({ days: daysWithStatus() });
}
