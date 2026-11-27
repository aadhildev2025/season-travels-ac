import mongoose from 'mongoose';
import { loadEnvConfig } from '@next/env';
loadEnvConfig(process.cwd());

import {
  User,
  Company,
  FinancialYear,
  Currency,
  ExchangeRate,
  Customer,
  Vendor,
  Airline,
  Ticket,
  Quotation,
  Invoice,
  Payment,
  CreditNote,
  RefundNote,
  Expense,
  AccountingTransaction,
  AuditLog
} from '../models';
import { hashPassword } from '../lib/auth';

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/season_travels';

export async function runSeed() {
  console.log('Connecting to MongoDB database for seeding...');
  await mongoose.connect(MONGODB_URI);
  console.log('Connected to MongoDB.');

  // Clean existing collections
  await Promise.all([
    User.deleteMany({}),
    Company.deleteMany({}),
    FinancialYear.deleteMany({}),
    Currency.deleteMany({}),
    ExchangeRate.deleteMany({}),
    Customer.deleteMany({}),
    Vendor.deleteMany({}),
    Airline.deleteMany({}),
    Ticket.deleteMany({}),
    Quotation.deleteMany({}),
    Invoice.deleteMany({}),
    Payment.deleteMany({}),
    CreditNote.deleteMany({}),
    RefundNote.deleteMany({}),
    Expense.deleteMany({}),
    AccountingTransaction.deleteMany({}),
    AuditLog.deleteMany({}),
  ]);

  console.log('Existing collections cleared.');

  const hashedPassword = await hashPassword('Password123!');

  // 1. Create Companies
  const companySweden = await Company.create({
    name: 'Season Travels Sweden',
    code: 'SE',
    country: 'Sweden',
    defaultCurrency: 'SEK',
    address: 'Kungsgatan 12, 111 35 Stockholm, Sweden',
    phone: '+46 8 123 4567',
    email: 'sweden@seasontravels.com',
    website: 'https://seasontravels.se',
    registrationNumber: 'SE556123456701',
    taxId: 'SE556123456701',
    bankDetails: {
      bankName: 'SEB Stockholm',
      accountName: 'Season Travels AB',
      accountNumber: '5201-1234567',
      swiftCode: 'ESESSEESS',
      iban: 'SE4250000000052011234567',
    },
    prefixes: {
      invoice: 'SE-INV',
      quotation: 'SE-QT',
      creditNote: 'SE-CN',
      refundNote: 'SE-RN',
      payment: 'SE-PAY',
      ticket: 'SE-TK',
      expense: 'SE-EXP',
    },
    startingNumbers: {
      invoice: 1001,
      quotation: 1001,
      creditNote: 1001,
      refundNote: 1001,
      payment: 1001,
      ticket: 1001,
      expense: 1001,
    },
    termsAndConditions: 'Payment due within 14 days of invoice date. All flight tickets are non-refundable unless specified.',
    footerText: 'Thank you for choosing Season Travels Sweden!',
  });

  const companyDenmark = await Company.create({
    name: 'Season Travels Denmark',
    code: 'DK',
    country: 'Denmark',
    defaultCurrency: 'DKK',
    address: 'Vesterbrogade 45, 1620 Copenhagen, Denmark',
    phone: '+45 33 12 34 56',
    email: 'denmark@seasontravels.com',
    website: 'https://seasontravels.dk',
    registrationNumber: 'DK12345678',
    taxId: 'DK12345678',
    bankDetails: {
      bankName: 'Danske Bank',
      accountName: 'Season Travels ApS',
      accountNumber: '3400-9876543',
      swiftCode: 'DABA22',
      iban: 'DK4830009876543210',
    },
    prefixes: {
      invoice: 'DK-INV',
      quotation: 'DK-QT',
      creditNote: 'DK-CN',
      refundNote: 'DK-RN',
      payment: 'DK-PAY',
      ticket: 'DK-TK',
      expense: 'DK-EXP',
    },
    startingNumbers: {
      invoice: 1001,
      quotation: 1001,
      creditNote: 1001,
      refundNote: 1001,
      payment: 1001,
      ticket: 1001,
      expense: 1001,
    },
    termsAndConditions: 'Betaling inden for 14 dage.',
    footerText: 'Season Travels Denmark ApS',
  });

  const companyItaly = await Company.create({
    name: 'Season Travels Italy',
    code: 'IT',
    country: 'Italy',
    defaultCurrency: 'EUR',
    address: 'Via Montenapoleone 8, 20121 Milano, Italy',
    phone: '+39 02 7600 1234',
    email: 'italy@seasontravels.com',
    website: 'https://seasontravels.it',
    registrationNumber: 'IT01234567890',
    taxId: 'IT01234567890',
    bankDetails: {
      bankName: 'Intesa Sanpaolo Milano',
      accountName: 'Season Travels S.r.l.',
      accountNumber: '1000-456789',
      swiftCode: 'BCITITMM',
      iban: 'IT60X0306909606100000456789',
    },
    prefixes: {
      invoice: 'IT-INV',
      quotation: 'IT-QT',
      creditNote: 'IT-CN',
      refundNote: 'IT-RN',
      payment: 'IT-PAY',
      ticket: 'IT-TK',
      expense: 'IT-EXP',
    },
    startingNumbers: {
      invoice: 1001,
      quotation: 1001,
      creditNote: 1001,
      refundNote: 1001,
      payment: 1001,
      ticket: 1001,
      expense: 1001,
    },
    termsAndConditions: 'Pagamento a 14 giorni data fattura.',
    footerText: 'Season Travels Italy S.r.l.',
  });

  const companySriLanka = await Company.create({
    name: 'Season Travels Sri Lanka',
    code: 'LK',
    country: 'Sri Lanka',
    defaultCurrency: 'LKR',
    address: '45 Galle Road, Colombo 03, Sri Lanka',
    phone: '+94 11 250 1234',
    email: 'srilanka@seasontravels.com',
    website: 'https://seasontravels.lk',
    registrationNumber: 'PV00234567',
    taxId: 'PV00234567',
    bankDetails: {
      bankName: 'Commercial Bank of Ceylon',
      accountName: 'Season Travels (Pvt) Ltd',
      accountNumber: '1000-888999',
      swiftCode: 'CCEYLKLX',
      iban: 'LK00CCEY100088899901',
    },
    prefixes: {
      invoice: 'LK-INV',
      quotation: 'LK-QT',
      creditNote: 'LK-CN',
      refundNote: 'LK-RN',
      payment: 'LK-PAY',
      ticket: 'LK-TK',
      expense: 'LK-EXP',
    },
    startingNumbers: {
      invoice: 1001,
      quotation: 1001,
      creditNote: 1001,
      refundNote: 1001,
      payment: 1001,
      ticket: 1001,
      expense: 1001,
    },
    termsAndConditions: 'Payment due upon receipt of invoice.',
    footerText: 'Season Travels (Pvt) Ltd Colombo',
  });

  console.log('Companies created.');

  // 2. Create Users
  const superAdmin = await User.create({
    name: 'Global Administrator',
    username: 'admin',
    email: 'admin@seasontravels.com',
    password: hashedPassword,
    role: 'SUPER_ADMIN',
    assignedCompanies: ['*'],
    permissions: { manageUsers: true, manageCompanies: true, manageSettings: true, manageFinancialYears: true, viewReports: true },
    isActive: true,
  });

  const swedenAdmin = await User.create({
    name: 'Erik Lindqvist (Sweden Admin)',
    username: 'sweden.admin',
    email: 'sweden.admin@seasontravels.com',
    password: hashedPassword,
    role: 'COMPANY_ADMIN',
    assignedCompanies: [companySweden._id.toString()],
    permissions: { manageCustomers: true, manageVendors: true, manageInvoices: true, manageQuotations: true, viewReports: true },
    isActive: true,
  });

  const accountant = await User.create({
    name: 'Sofia Rossi (Senior Accountant)',
    username: 'accountant',
    email: 'accountant@seasontravels.com',
    password: hashedPassword,
    role: 'ACCOUNTANT',
    assignedCompanies: [companySweden._id.toString(), companyDenmark._id.toString(), companyItaly._id.toString(), companySriLanka._id.toString()],
    permissions: { managePayments: true, manageCreditNotes: true, manageRefunds: true, viewReports: true, manageAccounting: true },
    isActive: true,
  });

  const staff = await User.create({
    name: 'Kamal Perera (Ticketing Staff)',
    username: 'staff',
    email: 'staff@seasontravels.com',
    password: hashedPassword,
    role: 'STAFF',
    assignedCompanies: [companySweden._id.toString(), companySriLanka._id.toString()],
    permissions: { manageQuotations: true, manageTickets: true, manageInvoices: true, manageCustomers: true },
    isActive: true,
  });

  console.log('Users created.');

  // 3. Create Financial Years
  const fySweden2025 = await FinancialYear.create({
    companyId: companySweden._id.toString(),
    yearLabel: '2025',
    startDate: '2025-01-01T00:00:00.000Z',
    endDate: '2025-12-31T23:59:59.999Z',
    status: 'CLOSED',
    closedAt: '2026-01-05T10:00:00.000Z',
    closedBy: superAdmin._id.toString(),
  });

  const fySweden2026 = await FinancialYear.create({
    companyId: companySweden._id.toString(),
    yearLabel: '2026',
    startDate: '2026-01-01T00:00:00.000Z',
    endDate: '2026-12-31T23:59:59.999Z',
    status: 'OPEN',
  });

  const fyDenmark2026 = await FinancialYear.create({
    companyId: companyDenmark._id.toString(),
    yearLabel: '2026',
    startDate: '2026-01-01T00:00:00.000Z',
    endDate: '2026-12-31T23:59:59.999Z',
    status: 'OPEN',
  });

  const fyItaly2026 = await FinancialYear.create({
    companyId: companyItaly._id.toString(),
    yearLabel: '2026',
    startDate: '2026-01-01T00:00:00.000Z',
    endDate: '2026-12-31T23:59:59.999Z',
    status: 'OPEN',
  });

  const fySriLanka2026 = await FinancialYear.create({
    companyId: companySriLanka._id.toString(),
    yearLabel: '2026',
    startDate: '2026-01-01T00:00:00.000Z',
    endDate: '2026-12-31T23:59:59.999Z',
    status: 'OPEN',
  });

  console.log('Financial Years created.');

  // 4. Create Currencies & Exchange Rates
  await Currency.create([
    { code: 'SEK', name: 'Swedish Krona', symbol: 'kr' },
    { code: 'DKK', name: 'Danish Krone', symbol: 'kr.' },
    { code: 'EUR', name: 'Euro', symbol: '€' },
    { code: 'LKR', name: 'Sri Lankan Rupee', symbol: 'Rs' },
    { code: 'USD', name: 'US Dollar', symbol: '$' },
  ]);

  await ExchangeRate.create([
    { companyId: companySweden._id.toString(), fromCurrency: 'EUR', toCurrency: 'SEK', rate: 11.45, effectiveDate: '2026-01-01', createdBy: superAdmin._id.toString() },
    { companyId: companySweden._id.toString(), fromCurrency: 'USD', toCurrency: 'SEK', rate: 10.50, effectiveDate: '2026-01-01', createdBy: superAdmin._id.toString() },
    { companyId: companySriLanka._id.toString(), fromCurrency: 'EUR', toCurrency: 'LKR', rate: 350.00, effectiveDate: '2026-01-01', createdBy: superAdmin._id.toString() },
    { companyId: companySriLanka._id.toString(), fromCurrency: 'USD', toCurrency: 'LKR', rate: 305.00, effectiveDate: '2026-01-01', createdBy: superAdmin._id.toString() },
  ]);

  // 5. Create Airlines
  const qatar = await Airline.create({
    name: 'Qatar Airways',
    iataCode: 'QR',
    icaoCode: 'QTR',
    country: 'Qatar',
    logoUrl: 'https://images.unsplash.com/photo-1542296332-2e4473faf563?w=120',
    contactEmail: 'support@qatarairways.com',
    status: 'ACTIVE',
  });

  const emirates = await Airline.create({
    name: 'Emirates',
    iataCode: 'EK',
    icaoCode: 'UAE',
    country: 'United Arab Emirates',
    logoUrl: 'https://images.unsplash.com/photo-1540959733332-eab4deabeeaf?w=120',
    contactEmail: 'agency@emirates.com',
    status: 'ACTIVE',
  });

  const srilankan = await Airline.create({
    name: 'SriLankan Airlines',
    iataCode: 'UL',
    icaoCode: 'ALK',
    country: 'Sri Lanka',
    logoUrl: 'https://images.unsplash.com/photo-1436491865332-7a61a109cc05?w=120',
    contactEmail: 'trade@srilankan.com',
    status: 'ACTIVE',
  });

  const turkish = await Airline.create({
    name: 'Turkish Airlines',
    iataCode: 'TK',
    icaoCode: 'THY',
    country: 'Turkey',
    logoUrl: 'https://images.unsplash.com/photo-1569154941061-e231b4725ef1?w=120',
    contactEmail: 'agency@turkishairlines.com',
    status: 'ACTIVE',
  });

  console.log('Airlines created.');

  // 6. Customers & Vendors for Sweden & Sri Lanka
  const custSweden1 = await Customer.create({
    customerId: 'CUST-SE-001',
    companyId: companySweden._id.toString(),
    fullName: 'Lars Anders Svensson',
    companyName: 'Nordic Travel Group AB',
    email: 'lars.svensson@nordictravel.se',
    mobile: '+46 70 123 4567',
    address: 'Sveavägen 44, Stockholm',
    country: 'Sweden',
    preferredCurrency: 'SEK',
    taxId: 'SE998877665501',
    status: 'ACTIVE',
  });

  const custSweden2 = await Customer.create({
    customerId: 'CUST-SE-002',
    companyId: companySweden._id.toString(),
    fullName: 'Astrid Lindgren',
    email: 'astrid.l@gmail.com',
    mobile: '+46 73 987 6543',
    address: 'Vasagatan 10, Gothenburg',
    country: 'Sweden',
    preferredCurrency: 'SEK',
    status: 'ACTIVE',
  });

  const custSriLanka1 = await Customer.create({
    customerId: 'CUST-LK-001',
    companyId: companySriLanka._id.toString(),
    fullName: 'Nimal Jayasinghe',
    companyName: 'Lanka Tours Ltd',
    email: 'nimal@lankatours.lk',
    mobile: '+94 77 123 4567',
    address: '100 Main Street, Kandy',
    country: 'Sri Lanka',
    preferredCurrency: 'LKR',
    status: 'ACTIVE',
  });

  const vendorAmadeus = await Vendor.create({
    vendorId: 'VEND-SE-001',
    companyId: companySweden._id.toString(),
    vendorName: 'Amadeus Nordic GDS',
    vendorCode: 'AMAD-SE',
    contactPerson: 'Karin Berg',
    email: 'billing.nordic@amadeus.com',
    phone: '+46 8 500 1234',
    address: 'Kista Science Tower, Stockholm',
    country: 'Sweden',
    currency: 'SEK',
    bankDetails: 'Handelsbanken 6100-11223344',
    status: 'ACTIVE',
  });

  const vendorLankaGDS = await Vendor.create({
    vendorId: 'VEND-LK-001',
    companyId: companySriLanka._id.toString(),
    vendorName: 'Worldspan Lanka Ticketing',
    vendorCode: 'WSP-LK',
    contactPerson: 'Sunil Fernando',
    email: 'accounts@worldspan.lk',
    phone: '+94 11 269 9988',
    address: 'Union Place, Colombo 02',
    country: 'Sri Lanka',
    currency: 'LKR',
    bankDetails: 'BOC Colombo 777-12345',
    status: 'ACTIVE',
  });

  console.log('Customers and Vendors created.');

  // 7. Tickets & Quotations & Invoices for Sweden
  const ticket1 = await Ticket.create({
    ticketNumber: '795-1234567890',
    companyId: companySweden._id.toString(),
    financialYearId: fySweden2026._id.toString(),
    customerId: custSweden1.customerId,
    passengerName: 'Lars Anders Svensson',
    pnr: 'Q8X9PL',
    issueDate: '2026-02-10',
    travelDate: '2026-03-15',
    vendorId: vendorAmadeus.vendorId,
    segments: [
      {
        airlineName: 'Qatar Airways',
        airlineIata: 'QR',
        flightNumber: 'QR168',
        departureAirport: 'ARN',
        arrivalAirport: 'DOH',
        departureDate: '2026-03-15',
        departureTime: '16:00',
        arrivalDate: '2026-03-15',
        arrivalTime: '23:30',
        cabinClass: 'BUSINESS',
      },
      {
        airlineName: 'Qatar Airways',
        airlineIata: 'QR',
        flightNumber: 'QR664',
        departureAirport: 'DOH',
        arrivalAirport: 'CMB',
        departureDate: '2026-03-16',
        departureTime: '02:15',
        arrivalDate: '2026-03-16',
        arrivalTime: '09:25',
        cabinClass: 'BUSINESS',
      }
    ],
    currency: 'SEK',
    exchangeRate: 1.0,
    baseCurrency: 'SEK',
    vendorCost: 22000,
    sellingPrice: 26500,
    profit: 4500,
    baseVendorCost: 22000,
    baseSellingPrice: 26500,
    baseProfit: 4500,
    status: 'ISSUED',
    createdBy: swedenAdmin._id.toString(),
  });

  const quotation1 = await Quotation.create({
    quotationNumber: 'SE-QT-1001',
    companyId: companySweden._id.toString(),
    financialYearId: fySweden2026._id.toString(),
    customerId: custSweden2.customerId,
    customerEmail: custSweden2.email,
    customerMobile: custSweden2.mobile,
    quotationDate: '2026-02-01',
    validUntil: '2026-02-15',
    currency: 'SEK',
    exchangeRate: 1.0,
    baseCurrency: 'SEK',
    items: [{
      airlineName: 'Emirates',
      flightNumber: 'EK158 / EK348',
      departureAirport: 'ARN',
      arrivalAirport: 'SIN',
      departureDate: '2026-04-01',
      arrivalDate: '2026-04-02',
      passengerName: 'Astrid Lindgren',
      route: 'ARN -> DXB -> SIN',
      quantity: 1,
      baseFare: 8500,
      taxes: 1200,
      serviceFee: 500,
      discount: 200,
      total: 10000,
      vendorCost: 8200,
      profit: 1800,
    }],
    subtotal: 10200,
    taxAmount: 0,
    discountAmount: 200,
    totalAmount: 10000,
    baseTotalAmount: 10000,
    vendorCostTotal: 8200,
    profitTotal: 1800,
    notes: 'Includes 30kg checked baggage.',
    terms: 'Valid until Feb 15, 2026.',
    status: 'CONVERTED',
    createdBy: swedenAdmin._id.toString(),
  });

  const invoice1 = await Invoice.create({
    invoiceNumber: 'SE-INV-1001',
    companyId: companySweden._id.toString(),
    financialYearId: fySweden2026._id.toString(),
    customerId: custSweden1.customerId,
    invoiceDate: '2026-02-10',
    dueDate: '2026-02-24',
    currency: 'SEK',
    exchangeRate: 1.0,
    baseCurrency: 'SEK',
    items: [{
      ticketId: ticket1._id.toString(),
      airlineName: 'Qatar Airways',
      flightNumber: 'QR168/QR664',
      passengerName: 'Lars Anders Svensson',
      route: 'ARN -> DOH -> CMB',
      ticketNumber: '795-1234567890',
      pnr: 'Q8X9PL',
      quantity: 1,
      unitPrice: 26500,
      discount: 0,
      tax: 0,
      total: 26500,
      vendorCost: 22000,
      profit: 4500,
    }],
    subtotal: 26500,
    taxAmount: 0,
    discountAmount: 0,
    totalAmount: 26500,
    paidAmount: 15000,
    outstandingAmount: 11500,
    baseTotalAmount: 26500,
    basePaidAmount: 15000,
    baseOutstandingAmount: 11500,
    vendorCostTotal: 22000,
    profitTotal: 4500,
    paymentStatus: 'PARTIALLY_PAID',
    notes: 'First installment received.',
    terms: 'Payment due within 14 days.',
    createdBy: swedenAdmin._id.toString(),
  });

  quotation1.convertedInvoiceId = invoice1._id.toString();
  await quotation1.save();

  // 8. Payment for Invoice 1
  await Payment.create({
    paymentNumber: 'SE-PAY-1001',
    companyId: companySweden._id.toString(),
    financialYearId: fySweden2026._id.toString(),
    entityType: 'CUSTOMER',
    entityId: custSweden1.customerId,
    invoiceId: invoice1._id.toString(),
    paymentDate: '2026-02-12',
    amount: 15000,
    currency: 'SEK',
    exchangeRate: 1.0,
    baseCurrency: 'SEK',
    baseAmount: 15000,
    paymentMethod: 'BANK_TRANSFER',
    bankAccount: 'SEB Stockholm',
    referenceNumber: 'SEB-PAY-98765',
    notes: 'Partial payment of SEK 15,000 against invoice SE-INV-1001',
    createdBy: accountant._id.toString(),
  });

  // 9. Accounting Ledger Entries for Invoice 1 & Payment 1
  await AccountingTransaction.create([
    {
      transactionNumber: 'TX-1001',
      companyId: companySweden._id.toString(),
      financialYearId: fySweden2026._id.toString(),
      transactionDate: '2026-02-10',
      sourceModule: 'INVOICE',
      sourceId: invoice1._id.toString(),
      description: 'Invoice Issued SE-INV-1001 to Lars Anders Svensson',
      accountDebit: 'Accounts Receivable',
      accountCredit: 'Sales Revenue',
      amount: 26500,
      currency: 'SEK',
      exchangeRate: 1.0,
      baseCurrency: 'SEK',
      baseAmount: 26500,
      createdBy: swedenAdmin._id.toString(),
    },
    {
      transactionNumber: 'TX-1002',
      companyId: companySweden._id.toString(),
      financialYearId: fySweden2026._id.toString(),
      transactionDate: '2026-02-12',
      sourceModule: 'PAYMENT',
      sourceId: 'SE-PAY-1001',
      description: 'Customer Payment Received for SE-INV-1001',
      accountDebit: 'Bank Account (SEB)',
      accountCredit: 'Accounts Receivable',
      amount: 15000,
      currency: 'SEK',
      exchangeRate: 1.0,
      baseCurrency: 'SEK',
      baseAmount: 15000,
      createdBy: accountant._id.toString(),
    }
  ]);

  // 10. Create Expenses
  await Expense.create({
    expenseNumber: 'SE-EXP-1001',
    companyId: companySweden._id.toString(),
    financialYearId: fySweden2026._id.toString(),
    category: 'GDS Software License',
    vendorId: vendorAmadeus.vendorId,
    vendorName: 'Amadeus Nordic GDS',
    expenseDate: '2026-02-05',
    description: 'Monthly GDS Terminal License Fee',
    amount: 3500,
    currency: 'SEK',
    exchangeRate: 1.0,
    baseCurrency: 'SEK',
    baseAmount: 3500,
    paymentMethod: 'BANK_TRANSFER',
    referenceNumber: 'INV-AMAD-2026-02',
    createdBy: swedenAdmin._id.toString(),
  });

  // 11. Create Audit Log
  await AuditLog.create({
    userId: swedenAdmin._id.toString(),
    userName: swedenAdmin.name,
    companyId: companySweden._id.toString(),
    action: 'CREATE_INVOICE',
    module: 'INVOICING',
    recordId: invoice1._id.toString(),
    newValues: { invoiceNumber: 'SE-INV-1001', totalAmount: 26500 },
    timestamp: new Date().toISOString(),
  });

  console.log('Seed completed successfully!');
  await mongoose.disconnect();
}

if (require.main === module) {
  runSeed().catch((err) => {
    console.error('Seeding failed:', err);
    process.exit(1);
  });
}
