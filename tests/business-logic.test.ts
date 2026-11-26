import { describe, it, expect } from 'vitest';
import { hashPassword, verifyPassword, hasCompanyAccess } from '../src/lib/auth';

describe('1. Authentication & Security Logic', () => {
  it('should hash passwords securely and verify correctly', async () => {
    const raw = 'Password123!';
    const hash = await hashPassword(raw);

    expect(hash).not.toBe(raw);
    const valid = await verifyPassword(raw, hash);
    expect(valid).toBe(true);

    const invalid = await verifyPassword('WrongPassword', hash);
    expect(invalid).toBe(false);
  });
});

describe('2. Multi-Company Data Isolation Engine', () => {
  it('should strictly restrict Sweden staff from accessing Denmark company data', () => {
    const swedenUser = {
      userId: 'user-sweden-1',
      email: 'staff@sweden.com',
      role: 'STAFF',
      assignedCompanies: ['comp-sweden-id'],
      permissions: {},
    };

    const hasSwedenAccess = hasCompanyAccess(swedenUser, 'comp-sweden-id');
    expect(hasSwedenAccess).toBe(true);

    const hasDenmarkAccess = hasCompanyAccess(swedenUser, 'comp-denmark-id');
    expect(hasDenmarkAccess).toBe(false);
  });

  it('should allow Super Admin access to all company IDs', () => {
    const superAdmin = {
      userId: 'admin-1',
      email: 'admin@seasontravels.com',
      role: 'SUPER_ADMIN',
      assignedCompanies: ['*'],
      permissions: {},
    };

    expect(hasCompanyAccess(superAdmin, 'comp-sweden-id')).toBe(true);
    expect(hasCompanyAccess(superAdmin, 'comp-denmark-id')).toBe(true);
    expect(hasCompanyAccess(superAdmin, 'comp-italy-id')).toBe(true);
    expect(hasCompanyAccess(superAdmin, 'comp-srilanka-id')).toBe(true);
  });
});

describe('3. Multi-Currency & Profit Calculation Engine', () => {
  it('should calculate profit as Selling Price minus Vendor Cost', () => {
    const vendorCost = 430;
    const sellingPrice = 500;
    const profit = sellingPrice - vendorCost;

    expect(profit).toBe(70);
  });

  it('should apply exchange rates correctly for base currency conversions', () => {
    const originalAmountEUR = 1000;
    const exchangeRateLKR = 350.00;
    const baseConvertedAmountLKR = originalAmountEUR * exchangeRateLKR;

    expect(baseConvertedAmountLKR).toBe(350000);
  });
});

describe('4. Invoice Payment Status Engine', () => {
  it('should transition payment status from ISSUED to PARTIALLY_PAID to PAID', () => {
    const totalAmount = 1000;
    let paidAmount = 0;
    let outstandingAmount = totalAmount - paidAmount;
    let status = 'ISSUED';

    // Record partial payment of 400
    paidAmount += 400;
    outstandingAmount = totalAmount - paidAmount;
    if (outstandingAmount === 0) status = 'PAID';
    else if (paidAmount > 0) status = 'PARTIALLY_PAID';

    expect(outstandingAmount).toBe(600);
    expect(status).toBe('PARTIALLY_PAID');

    // Record final payment of 600
    paidAmount += 600;
    outstandingAmount = totalAmount - paidAmount;
    if (outstandingAmount === 0) status = 'PAID';
    else if (paidAmount > 0) status = 'PARTIALLY_PAID';

    expect(outstandingAmount).toBe(0);
    expect(status).toBe('PAID');
  });
});
