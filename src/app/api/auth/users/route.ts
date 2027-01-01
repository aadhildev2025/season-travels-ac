import { connectToDatabase } from '@/lib/db';
import { User } from '@/models';
import { jsonSuccess, jsonError } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await connectToDatabase();
    const users = await User.find({ isActive: { $ne: false } })
      .select('name username role')
      .sort({ role: 1, name: 1 })
      .lean();

    const list = users.map((u: any) => ({
      _id: String(u._id),
      name: u.name || u.username,
      username: u.username || '',
      role: u.role || 'STAFF',
    }));

    return jsonSuccess(list);
  } catch (error: any) {
    return jsonError(error.message || 'Failed to load users', 500);
  }
}
