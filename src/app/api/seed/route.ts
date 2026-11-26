import { NextRequest, NextResponse } from 'next/server';
import { runSeed } from '@/scripts/seed';

export async function POST(req: NextRequest) {
  try {
    await runSeed();
    return NextResponse.json({ success: true, message: 'Database successfully seeded with demo data!' });
  } catch (error: any) {
    console.error('Seed endpoint error:', error);
    return NextResponse.json({ success: false, error: error.message || 'Seeding failed' }, { status: 500 });
  }
}
