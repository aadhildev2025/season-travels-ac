import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { User } from '@/models';
import { verifyApiAuth } from '@/lib/auth';

// GET /api/users - List team users for selection as salesperson
export async function GET(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) {
      return NextResponse.json({ success: false, error: 'Unauthorized.' }, { status: 401 });
    }

    await connectToDatabase();
    const users = await User.find({})
      .select('name username email role status')
      .sort({ name: 1 })
      .lean();

    return NextResponse.json({
      success: true,
      data: users,
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
