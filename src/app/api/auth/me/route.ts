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
    const user = await User.findById(auth.userId).select('-password').lean();
    if (!user) {
      return NextResponse.json({ success: false, error: 'User not found.' }, { status: 404 });
    }

    // Fetch accessible companies
    let companiesQuery: any = {};
    if (user.role !== 'SUPER_ADMIN' && !user.assignedCompanies?.includes('*')) {
      const validObjectIds = (user.assignedCompanies || [])
        .filter((id: string) => mongoose.Types.ObjectId.isValid(id))
        .map((id: string) => new mongoose.Types.ObjectId(id));

      companiesQuery = { _id: { $in: validObjectIds } };
    }

    const rawCompanies = await Company.find(companiesQuery).sort({ name: 1 }).lean();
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

    if (body.username !== undefined) {
      const normalizedUsername = body.username.trim().toLowerCase();
      if (!normalizedUsername) {
        return NextResponse.json({ success: false, error: 'Username cannot be empty.' }, { status: 400 });
      }
      const usernameRegex = /^[a-zA-Z0-9._-]+$/;
      if (!usernameRegex.test(normalizedUsername)) {
        return NextResponse.json({
          success: false,
          error: 'Username can only contain letters, numbers, dots, hyphens, and underscores.',
        }, { status: 400 });
      }
      const existing = await User.findOne({ username: normalizedUsername, _id: { $ne: user._id } });
      if (existing) {
        return NextResponse.json({
          success: false,
          error: `Username "${normalizedUsername}" is already taken by another user.`,
        }, { status: 400 });
      }
      user.username = normalizedUsername;
    }

    if (body.email !== undefined) {
      const normalizedEmail = body.email.trim().toLowerCase();
      if (!normalizedEmail) {
        return NextResponse.json({ success: false, error: 'Email cannot be empty.' }, { status: 400 });
      }
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(normalizedEmail)) {
        return NextResponse.json({ success: false, error: 'Please enter a valid email address.' }, { status: 400 });
      }
      const existing = await User.findOne({ email: normalizedEmail, _id: { $ne: user._id } });
      if (existing) {
        return NextResponse.json({
          success: false,
          error: `Email "${normalizedEmail}" is already registered to another account.`,
        }, { status: 400 });
      }
      user.email = normalizedEmail;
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
        username: user.username,
        email: user.email,
        role: user.role,
        assignedCompanies: user.assignedCompanies,
      },
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
