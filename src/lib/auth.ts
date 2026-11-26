import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { NextRequest, NextResponse } from 'next/server';
import { IUser, UserPermissions } from '@/types';

const JWT_SECRET = process.env.JWT_SECRET || 'season_travels_jwt_secret_key_2026';

export interface DecodedToken {
  userId: string;
  email: string;
  role: string;
  assignedCompanies: string[];
  permissions: UserPermissions | Record<string, any>;
  iat?: number;
  exp?: number;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(password, salt);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function signToken(payload: Omit<DecodedToken, 'iat' | 'exp'>): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });
}

export function verifyToken(token: string): DecodedToken | null {
  try {
    return jwt.verify(token, JWT_SECRET) as DecodedToken;
  } catch (error) {
    return null;
  }
}

export function getAuthTokenFromRequest(req: NextRequest): string | null {
  const authHeader = req.headers.get('authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.substring(7);
  }
  const cookieToken = req.cookies.get('token')?.value;
  if (cookieToken) {
    return cookieToken;
  }
  return null;
}

export function verifyApiAuth(req: NextRequest): DecodedToken | null {
  const token = getAuthTokenFromRequest(req);
  if (!token) return null;
  return verifyToken(token);
}

export function hasCompanyAccess(user: DecodedToken, companyId: string): boolean {
  if (user.role === 'SUPER_ADMIN') return true;
  if (!user.assignedCompanies || user.assignedCompanies.length === 0) return false;
  if (user.assignedCompanies.includes('*')) return true;
  return user.assignedCompanies.includes(companyId);
}

export function jsonError(message: string, status: number = 400) {
  return NextResponse.json({ success: false, error: message }, { status });
}

export function jsonSuccess<T>(data: T, status: number = 200) {
  return NextResponse.json({ success: true, data }, { status });
}
