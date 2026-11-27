import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { User } from '@/models';
import { verifyPassword, signToken } from '@/lib/auth';

export async function POST(req: NextRequest) {
  try {
    await connectToDatabase();
    const body = await req.json();
    const identifier = (body.username || body.email || '').trim().toLowerCase();
    const password = body.password;

    if (!identifier || !password) {
      return NextResponse.json({ success: false, error: 'Username/email and password are required.' }, { status: 400 });
    }

    const user = await User.findOne({
      $or: [
        { username: identifier },
        { email: identifier },
      ],
    });
    if (!user || !user.password || !user.isActive) {
      return NextResponse.json({ success: false, error: 'Invalid credentials or inactive account.' }, { status: 401 });
    }

    const isValid = await verifyPassword(password, user.password);
    if (!isValid) {
      return NextResponse.json({ success: false, error: 'Invalid username or password.' }, { status: 401 });
    }

    const tokenPayload = {
      userId: user._id.toString(),
      username: user.username,
      email: user.email,
      role: user.role,
      assignedCompanies: user.assignedCompanies,
      permissions: user.permissions || {},
    };

    const token = signToken(tokenPayload);

    const response = NextResponse.json({
      success: true,
      token,
      user: {
        id: user._id.toString(),
        name: user.name,
        username: user.username,
        email: user.email,
        role: user.role,
        assignedCompanies: user.assignedCompanies,
        permissions: user.permissions,
      },
    });

    response.cookies.set('token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      maxAge: 7 * 24 * 60 * 60, // 7 days
      path: '/',
    });

    return response;
  } catch (error: any) {
    console.error('Login error:', error);
    return NextResponse.json({ success: false, error: 'Internal server error during login.' }, { status: 500 });
  }
}
