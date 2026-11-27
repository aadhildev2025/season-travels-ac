import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { User, AuditLog, Company } from '@/models';
import { verifyApiAuth, hashPassword } from '@/lib/auth';

// GET /api/admin/users - List all users (Super Admin only)
export async function GET(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) {
      return NextResponse.json({ success: false, error: 'Unauthorized.' }, { status: 401 });
    }

    if (auth.role !== 'SUPER_ADMIN' && !auth.permissions?.manageUsers) {
      return NextResponse.json({ success: false, error: 'Access denied. Super Admin privileges required.' }, { status: 403 });
    }

    await connectToDatabase();
    const users = await User.find({}).select('-password').sort({ createdAt: -1 }).lean();

    return NextResponse.json({
      success: true,
      data: users,
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

// POST /api/admin/users - Create a new user with country / company access
export async function POST(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) {
      return NextResponse.json({ success: false, error: 'Unauthorized.' }, { status: 401 });
    }

    if (auth.role !== 'SUPER_ADMIN' && !auth.permissions?.manageUsers) {
      return NextResponse.json({ success: false, error: 'Access denied. Super Admin privileges required.' }, { status: 403 });
    }

    await connectToDatabase();
    const body = await req.json();
    const { name, username, email, password, role, assignedCompanies } = body;

    if (!name || !name.trim()) {
      return NextResponse.json({ success: false, error: 'Full Name is required.' }, { status: 400 });
    }

    if (!username || !username.trim()) {
      return NextResponse.json({ success: false, error: 'Username is required.' }, { status: 400 });
    }

    const normalizedUsername = username.trim().toLowerCase();
    const usernameRegex = /^[a-zA-Z0-9._-]+$/;
    if (!usernameRegex.test(normalizedUsername)) {
      return NextResponse.json({
        success: false,
        error: 'Username can only contain letters, numbers, dots, hyphens, and underscores.',
      }, { status: 400 });
    }

    if (!email || !email.trim()) {
      return NextResponse.json({ success: false, error: 'Email Address is required.' }, { status: 400 });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(normalizedEmail)) {
      return NextResponse.json({ success: false, error: 'Please enter a valid email address.' }, { status: 400 });
    }

    if (!password || password.length < 6) {
      return NextResponse.json({ success: false, error: 'Password must be at least 6 characters.' }, { status: 400 });
    }

    const validRoles = ['SUPER_ADMIN', 'COMPANY_ADMIN', 'ACCOUNTANT', 'STAFF'];
    const assignedRole = validRoles.includes(role) ? role : 'STAFF';

    // Verify company / country selection
    let companiesList: string[] = Array.isArray(assignedCompanies) ? assignedCompanies : [];
    if (assignedRole === 'SUPER_ADMIN') {
      companiesList = ['*'];
    } else if (companiesList.length === 0) {
      return NextResponse.json({
        success: false,
        error: 'Please select at least one country for this user to access.',
      }, { status: 400 });
    }

    // Check duplicate username
    const existingUser = await User.findOne({ username: normalizedUsername });
    if (existingUser) {
      return NextResponse.json({
        success: false,
        error: `User with username "${normalizedUsername}" already exists.`,
      }, { status: 400 });
    }

    // Check duplicate email
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return NextResponse.json({
        success: false,
        error: `User with email "${normalizedEmail}" already exists.`,
      }, { status: 400 });
    }

    const hashedPassword = await hashPassword(password);
    const newUser = await User.create({
      name: name.trim(),
      username: normalizedUsername,
      email: normalizedEmail,
      password: hashedPassword,
      role: assignedRole,
      assignedCompanies: companiesList,
      permissions: {
        manageUsers: assignedRole === 'SUPER_ADMIN',
        manageCompanies: assignedRole === 'SUPER_ADMIN',
        manageSettings: assignedRole === 'SUPER_ADMIN' || assignedRole === 'COMPANY_ADMIN',
        manageAccounting: assignedRole !== 'STAFF',
        viewReports: true,
      },
      isActive: true,
    });

    // Create Audit Log entry
    try {
      await AuditLog.create({
        userId: auth.userId,
        userName: auth.email,
        companyId: companiesList[0] || 'GLOBAL',
        action: 'CREATE_USER',
        module: 'USER_MANAGEMENT',
        recordId: newUser._id.toString(),
        newValues: {
          name: newUser.name,
          username: newUser.username,
          email: newUser.email,
          role: newUser.role,
          assignedCompanies: newUser.assignedCompanies,
        },
        timestamp: new Date().toISOString(),
      });
    } catch (auditErr) {
      // non-fatal
    }

    return NextResponse.json({
      success: true,
      data: {
        _id: newUser._id.toString(),
        name: newUser.name,
        username: newUser.username,
        email: newUser.email,
        role: newUser.role,
        assignedCompanies: newUser.assignedCompanies,
        isActive: newUser.isActive,
        createdAt: newUser.createdAt,
      },
    }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

// PATCH /api/admin/users - Update user role, countries, status, or reset password
export async function PATCH(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) {
      return NextResponse.json({ success: false, error: 'Unauthorized.' }, { status: 401 });
    }

    if (auth.role !== 'SUPER_ADMIN' && !auth.permissions?.manageUsers) {
      return NextResponse.json({ success: false, error: 'Access denied. Super Admin privileges required.' }, { status: 403 });
    }

    await connectToDatabase();
    const body = await req.json();
    const { userId, name, username, email, role, assignedCompanies, isActive, newPassword } = body;

    if (!userId) {
      return NextResponse.json({ success: false, error: 'User ID is required.' }, { status: 400 });
    }

    const targetUser = await User.findById(userId);
    if (!targetUser) {
      return NextResponse.json({ success: false, error: 'User not found.' }, { status: 404 });
    }

    if (name && name.trim()) {
      targetUser.name = name.trim();
    }

    if (username && username.trim()) {
      const normalizedUsername = username.trim().toLowerCase();
      const usernameRegex = /^[a-zA-Z0-9._-]+$/;
      if (!usernameRegex.test(normalizedUsername)) {
        return NextResponse.json({
          success: false,
          error: 'Username can only contain letters, numbers, dots, hyphens, and underscores.',
        }, { status: 400 });
      }
      const existingUser = await User.findOne({ username: normalizedUsername, _id: { $ne: userId } });
      if (existingUser) {
        return NextResponse.json({
          success: false,
          error: `Username "${normalizedUsername}" is already taken by another user.`,
        }, { status: 400 });
      }
      targetUser.username = normalizedUsername;
    }

    if (email && email.trim()) {
      const normalizedEmail = email.trim().toLowerCase();
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(normalizedEmail)) {
        return NextResponse.json({ success: false, error: 'Please enter a valid email address.' }, { status: 400 });
      }
      const existingEmail = await User.findOne({ email: normalizedEmail, _id: { $ne: userId } });
      if (existingEmail) {
        return NextResponse.json({
          success: false,
          error: `Email "${normalizedEmail}" is already registered to another user.`,
        }, { status: 400 });
      }
      targetUser.email = normalizedEmail;
    }

    if (role) {
      const validRoles = ['SUPER_ADMIN', 'COMPANY_ADMIN', 'ACCOUNTANT', 'STAFF'];
      if (validRoles.includes(role)) {
        targetUser.role = role;
        if (role === 'SUPER_ADMIN') {
          targetUser.assignedCompanies = ['*'];
        }
      }
    }

    if (Array.isArray(assignedCompanies) && targetUser.role !== 'SUPER_ADMIN') {
      if (assignedCompanies.length === 0) {
        return NextResponse.json({ success: false, error: 'User must have at least one country assigned.' }, { status: 400 });
      }
      targetUser.assignedCompanies = assignedCompanies;
    }

    if (typeof isActive === 'boolean') {
      // Prevent self-deactivation
      if (userId === auth.userId && !isActive) {
        return NextResponse.json({ success: false, error: 'You cannot deactivate your own Super Admin account.' }, { status: 400 });
      }
      targetUser.isActive = isActive;
    }

    if (newPassword && newPassword.trim()) {
      if (newPassword.trim().length < 6) {
        return NextResponse.json({ success: false, error: 'Password must be at least 6 characters.' }, { status: 400 });
      }
      targetUser.password = await hashPassword(newPassword.trim());
    }

    await targetUser.save();

    return NextResponse.json({
      success: true,
      data: {
        _id: targetUser._id.toString(),
        name: targetUser.name,
        username: targetUser.username,
        email: targetUser.email,
        role: targetUser.role,
        assignedCompanies: targetUser.assignedCompanies,
        isActive: targetUser.isActive,
      },
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

// DELETE /api/admin/users - Remove a user
export async function DELETE(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) {
      return NextResponse.json({ success: false, error: 'Unauthorized.' }, { status: 401 });
    }

    if (auth.role !== 'SUPER_ADMIN' && !auth.permissions?.manageUsers) {
      return NextResponse.json({ success: false, error: 'Access denied. Super Admin privileges required.' }, { status: 403 });
    }

    await connectToDatabase();
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get('userId');

    if (!userId) {
      return NextResponse.json({ success: false, error: 'User ID is required.' }, { status: 400 });
    }

    if (userId === auth.userId) {
      return NextResponse.json({ success: false, error: 'You cannot delete your own Super Admin account.' }, { status: 400 });
    }

    const targetUser = await User.findById(userId);
    if (!targetUser) {
      return NextResponse.json({ success: false, error: 'User not found.' }, { status: 404 });
    }

    await User.findByIdAndDelete(userId);

    // Audit Log
    try {
      await AuditLog.create({
        userId: auth.userId,
        userName: auth.email,
        companyId: targetUser.assignedCompanies[0] || 'GLOBAL',
        action: 'DELETE_USER',
        module: 'USER_MANAGEMENT',
        recordId: userId,
        newValues: { email: targetUser.email, name: targetUser.name },
        timestamp: new Date().toISOString(),
      });
    } catch (auditErr) {
      // non-fatal
    }

    return NextResponse.json({ success: true, message: 'User removed successfully.' });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
