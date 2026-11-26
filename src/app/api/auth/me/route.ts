import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import { connectToDatabase } from '@/lib/db';
import { User, Company } from '@/models';
import { verifyApiAuth, hashPassword } from '@/lib/auth';

export async function GET(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) {
      return NextResponse.json({ success: false, error: 'Unauthorized.' }, { status: 401 });
    }

    await connectToDatabase();
    const user = await User.findById(auth.userId).select('-password');
    if (!user) {
      return NextResponse.json({ success: false, error: 'User not found.' }, { status: 404 });
    }

    // Fetch accessible companies
    let companiesQuery: any = {};
    if (user.role !== 'SUPER_ADMIN' && !user.assignedCompanies.includes('*')) {
      const validObjectIds = (user.assignedCompanies || [])
        .filter((id: string) => mongoose.Types.ObjectId.isValid(id))
        .map((id: string) => new mongoose.Types.ObjectId(id));

      companiesQuery = { _id: { $in: validObjectIds } };
    }

    const rawCompanies = await Company.find(companiesQuery).sort({ name: 1 });
    // Prioritize Sweden (SEK) at the top as primary headquarters
    const companies = [...rawCompanies].sort((a, b) => {
      const aIsSE = a.code === 'SE' || a.defaultCurrency === 'SEK' || a.country === 'Sweden';
      const bIsSE = b.code === 'SE' || b.defaultCurrency === 'SEK' || b.country === 'Sweden';
      if (aIsSE && !bIsSE) return -1;
      if (!aIsSE && bIsSE) return 1;
      return a.name.localeCompare(b.name);
    });

    return NextResponse.json({
      success: true,
      user,
      companies,
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) {
      return NextResponse.json({ success: false, error: 'Unauthorized.' }, { status: 401 });
    }

    await connectToDatabase();
    const user = await User.findById(auth.userId);
    if (!user) {
      return NextResponse.json({ success: false, error: 'User not found.' }, { status: 404 });
    }

    const body = await req.json();
    if (body.name !== undefined) {
      const trimmed = body.name.trim();
      if (!trimmed) {
        return NextResponse.json({ success: false, error: 'Name cannot be empty.' }, { status: 400 });
      }
      user.name = trimmed;
    }

    if (body.password && body.password.trim()) {
      user.password = await hashPassword(body.password.trim());
    }

    await user.save();

    return NextResponse.json({
      success: true,
      message: 'Profile updated successfully.',
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        assignedCompanies: user.assignedCompanies,
      },
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
