import mongoose, { Schema, Model } from 'mongoose';
import {
  IUser,
  ICompany,
  IFinancialYear,
  ICurrency,
  IExchangeRate,
  ICustomer,
  IVendor,
  IAirline,
  ITicket,
  IQuotation,
  IInvoice,
  IPayment,
  ICreditNote,
  IRefundNote,
  IExpense,
  IAccountingTransaction,
  IAuditLog,
  IEmailTemplate,
  IItem,
  IBill
} from '@/types';

// 1. User Schema
const UserSchema = new Schema<IUser>({
  name: { type: String, required: true },
  username: { type: String, required: true, unique: true, index: true, lowercase: true, trim: true },
  email: { type: String, required: true, unique: true, index: true },
  password: { type: String, required: true },
  role: { type: String, enum: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'ACCOUNTANT', 'STAFF'], required: true },
  assignedCompanies: [{ type: String }],
  permissions: { type: Schema.Types.Mixed, default: {} },
  isActive: { type: Boolean, default: true },
}, { timestamps: true });

// 2. Company Schema
const CompanySchema = new Schema<ICompany>({
  name: { type: String, required: true },
  code: { type: String, required: true, unique: true, index: true },
  country: { type: String, required: true },
  defaultCurrency: { type: String, required: true },
  logoUrl: { type: String },
  address: { type: String, required: true },
  phone: { type: String, required: true },
  email: { type: String, required: true },
  website: { type: String },
  registrationNumber: { type: String },
  taxId: { type: String },
  bankDetails: {
    bankName: { type: String, default: '' },
    accountName: { type: String, default: '' },
    accountNumber: { type: String, default: '' },
    swiftCode: { type: String, default: '' },
    iban: { type: String, default: '' },
  },
  prefixes: {
    invoice: { type: String, default: 'INV' },
    quotation: { type: String, default: 'QT' },
    creditNote: { type: String, default: 'CN' },
    refundNote: { type: String, default: 'RN' },
    payment: { type: String, default: 'PAY' },
    ticket: { type: String, default: 'TK' },
    expense: { type: String, default: 'EXP' },
  },
  startingNumbers: {
    invoice: { type: Number, default: 1 },
    quotation: { type: Number, default: 1 },
    creditNote: { type: Number, default: 1 },
    refundNote: { type: Number, default: 1 },
    payment: { type: Number, default: 1 },
    ticket: { type: Number, default: 1 },
    expense: { type: Number, default: 1 },
  },
  termsAndConditions: { type: String },
  footerText: { type: String },
  pdfSettings: {
    primaryColor: { type: String, default: '#0284c7' },
    invoiceTitle: { type: String, default: 'INVOICE' },
    quotationTitle: { type: String, default: 'FLIGHT QUOTATION' },
    billTitle: { type: String, default: 'VENDOR BILL' },
    creditNoteTitle: { type: String, default: 'CREDIT NOTE' },
    invoiceTerms: { type: String, default: '' },
    quotationTerms: { type: String, default: '' },
    billTerms: { type: String, default: '' },
    creditNoteTerms: { type: String, default: '' },
    footerNotes: { type: String, default: '' },
    footerMode: { type: String, default: 'DEFAULT' },
    footerImages: { type: [String], default: [] },
    footerText: { type: String, default: '' },
    footerTemplates: { type: Schema.Types.Mixed, default: {} },
    showBankDetails: { type: Boolean, default: true },
    showAirlineLogo: { type: Boolean, default: true },
    showPaidStamp: { type: Boolean, default: true },
    customLogoUrl: { type: String, default: '' },
    logoX: { type: Number, default: 14 },
    logoY: { type: Number, default: 12 },
    logoWidth: { type: Number, default: 56 },
    logoHeight: { type: Number, default: 9.1 },
    logoAlignment: { type: String, default: 'left' },
    letterheadUrl: { type: String, default: '' },
    letterheadGallery: { type: [String], default: [] },
    useLetterhead: { type: Boolean, default: false },
    contentTopMargin: { type: Number, default: 58 },
    contentBottomMargin: { type: Number, default: 30 },
  },
}, { timestamps: true, strict: false });

// 3. Financial Year Schema
const FinancialYearSchema = new Schema<IFinancialYear>({
  companyId: { type: String, required: true, index: true },
  yearLabel: { type: String, required: true },
  startDate: { type: String, required: true },
  endDate: { type: String, required: true },
  status: { type: String, enum: ['OPEN', 'CLOSED'], default: 'OPEN' },
  closedAt: { type: String },
  closedBy: { type: String },
}, { timestamps: true });

FinancialYearSchema.index({ companyId: 1, yearLabel: 1 }, { unique: true });

// 4. Currency Schema
const CurrencySchema = new Schema<ICurrency>({
  code: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  symbol: { type: String, required: true },
  isBaseCurrency: { type: Boolean, default: false },
}, { timestamps: true });

// 5. Exchange Rate Schema
const ExchangeRateSchema = new Schema<IExchangeRate>({
  companyId: { type: String, required: true, index: true },
  fromCurrency: { type: String, required: true },
  toCurrency: { type: String, required: true },
  rate: { type: Number, required: true },
  effectiveDate: { type: String, required: true, index: true },
  source: { type: String, default: 'System Manual' },
  createdBy: { type: String, required: true },
}, { timestamps: true });

ExchangeRateSchema.index({ companyId: 1, fromCurrency: 1, toCurrency: 1, effectiveDate: -1 });

// 6. Customer Schema
const CustomerSchema = new Schema<ICustomer>({
  customerId: { type: String, required: true, index: true },
  companyId: { type: String, required: true, index: true },
  customerType: { type: String, enum: ['INDIVIDUAL', 'BUSINESS'], default: 'INDIVIDUAL' },
  firstName: { type: String },
  lastName: { type: String },
  displayName: { type: String },
  fullName: { type: String, required: true },
  companyName: { type: String },
  organizationNumber: { type: String, default: '' },
  email: { type: String, default: '' },
  mobile: { type: String, default: '' },
  altPhone: { type: String },
  address: { type: String, default: '' },
  country: { type: String, default: 'Sweden' },
  preferredCurrency: { type: String, required: true },
  taxId: { type: String },
  notes: { type: String },
  dateOfBirth: { type: String },
  lastBirthdayWishedYear: { type: Number },
  status: { type: String, enum: ['ACTIVE', 'INACTIVE'], default: 'ACTIVE' },
}, { timestamps: true });

CustomerSchema.index({ companyId: 1, customerId: 1 }, { unique: true });

// 7. Vendor Schema
const VendorSchema = new Schema<IVendor>({
  vendorId: { type: String, required: true, index: true },
  companyId: { type: String, required: true, index: true },
  vendorName: { type: String, required: true },
  vendorCode: { type: String, default: '' },
  organizationNumber: { type: String, default: '' },
  displayName: { type: String, default: '' },
  contactPerson: { type: String, default: '' },
  email: { type: String, default: '' },
  phone: { type: String, default: '' },
  address: { type: String, default: '' },
  country: { type: String, default: 'Sweden' },
  currency: { type: String, default: 'SEK' },
  bankDetails: { type: String },
  notes: { type: String },
  status: { type: String, enum: ['ACTIVE', 'INACTIVE'], default: 'ACTIVE' },
}, { timestamps: true });

VendorSchema.index({ companyId: 1, vendorId: 1 }, { unique: true });

// 8. Airline Schema
const AirlineSchema = new Schema<IAirline>({
  name: { type: String, required: true },
  iataCode: { type: String, required: true, unique: true, index: true },
  icaoCode: { type: String, required: true },
  country: { type: String, required: true },
  logoUrl: { type: String },
  contactEmail: { type: String },
  contactPhone: { type: String },
  status: { type: String, enum: ['ACTIVE', 'INACTIVE'], default: 'ACTIVE' },
}, { timestamps: true });

// 9. Flight Segment Sub-Schema
const FlightSegmentSchema = new Schema({
  airlineId: { type: String },
  airlineName: { type: String, required: true },
  airlineIata: { type: String, required: true },
  flightNumber: { type: String, required: true },
  departureAirport: { type: String, required: true },
  arrivalAirport: { type: String, required: true },
  departureDate: { type: String, required: true },
  departureTime: { type: String, required: true },
  arrivalDate: { type: String, required: true },
  arrivalTime: { type: String, required: true },
  cabinClass: { type: String, enum: ['ECONOMY', 'PREMIUM_ECONOMY', 'BUSINESS', 'FIRST'], default: 'ECONOMY' },
  bookingClass: { type: String },
  baggageInfo: { type: String },
}, { _id: false });

// 10. Ticket Schema
const TicketSchema = new Schema<ITicket>({
  ticketNumber: { type: String, required: true, index: true },
  companyId: { type: String, required: true, index: true },
  financialYearId: { type: String, required: true, index: true },
  customerId: { type: String, required: true, index: true },
  passengerName: { type: String, required: true },
  passportNumber: { type: String },
  pnr: { type: String, required: true, index: true },
  issueDate: { type: String, required: true, index: true },
  travelDate: { type: String, required: true },
  vendorId: { type: String, required: true, index: true },
  segments: [FlightSegmentSchema],
  currency: { type: String, required: true },
  exchangeRate: { type: Number, required: true, default: 1 },
  baseCurrency: { type: String, required: true },
  vendorCost: { type: Number, required: true },
  sellingPrice: { type: Number, required: true },
  profit: { type: Number, required: true },
  baseVendorCost: { type: Number, required: true },
  baseSellingPrice: { type: Number, required: true },
  baseProfit: { type: Number, required: true },
  status: { type: String, enum: ['RESERVED', 'ISSUED', 'CANCELLED', 'REFUNDED', 'PARTIALLY_REFUNDED'], default: 'ISSUED' },
  invoiceId: { type: String },
  createdBy: { type: String, required: true },
}, { timestamps: true });

TicketSchema.index({ companyId: 1, financialYearId: 1, ticketNumber: 1 }, { unique: true });
TicketSchema.index({ companyId: 1, financialYearId: 1, issueDate: 1 });

// 11. Quotation Schema
const QuotationItemSchema = new Schema({
  airlineCode: { type: String },
  airlineName: { type: String },
  imageUrl: { type: String, default: '' },
  flightNumber: { type: String },
  departureAirport: { type: String },
  arrivalAirport: { type: String },
  departureDate: { type: String },
  arrivalDate: { type: String },
  passengerName: { type: String, default: '' },
  pnr: { type: String, default: '' },
  route: { type: String, default: '' },
  description: { type: String, default: '' },
  baggage: { type: String, default: '' },
  inclusions: { type: String, default: '' },
  quantity: { type: Number, required: true, default: 1 },
  rate: { type: Number, default: 0 },
  baseFare: { type: Number, default: 0 },
  taxes: { type: Number, default: 0 },
  serviceFee: { type: Number, default: 0 },
  discount: { type: Number, default: 0 },
  total: { type: Number, required: true },
  vendorCost: { type: Number, default: 0 },
  profit: { type: Number, default: 0 },
}, { _id: false });

const QuotationSchema = new Schema<IQuotation>({
  quotationNumber: { type: String, required: true, index: true },
  referenceNumber: { type: String, default: '' },
  bookingReference: { type: String, default: '' },
  pnr: { type: String, default: '' },
  customerName: { type: String, default: '' },
  salesperson: { type: String, default: '' },
  subject: { type: String, default: '' },
  companyId: { type: String, required: true, index: true },
  financialYearId: { type: String, required: true, index: true },
  customerId: { type: String, required: true, index: true },
  customerEmail: { type: String, default: '' },
  customerMobile: { type: String, default: '' },
  quotationDate: { type: String, required: true, index: true },
  validUntil: { type: String, required: true },
  expiryHours: { type: Number, default: 24 },
  quotePaymentStatus: { type: String, default: 'DUE' },
  hideTotalOnPdf: { type: Boolean, default: false },
  currency: { type: String, required: true },
  exchangeRate: { type: Number, required: true, default: 1 },
  baseCurrency: { type: String, required: true },
  items: [QuotationItemSchema],
  subtotal: { type: Number, required: true },
  taxAmount: { type: Number, required: true, default: 0 },
  discountAmount: { type: Number, required: true, default: 0 },
  totalAmount: { type: Number, required: true },
  baseTotalAmount: { type: Number, required: true },
  vendorCostTotal: { type: Number, required: true, default: 0 },
  profitTotal: { type: Number, required: true, default: 0 },
  notes: { type: String },
  terms: { type: String },
  status: { type: String, enum: ['DRAFT', 'SENT', 'ACCEPTED', 'REJECTED', 'EXPIRED', 'CONVERTED', 'INVOICED', 'CANCELLED'], default: 'DRAFT' },
  convertedInvoiceId: { type: String },
  createdBy: { type: String, required: true },
}, { timestamps: true });

QuotationSchema.index({ companyId: 1, financialYearId: 1, quotationNumber: 1 }, { unique: true });

// 12. Invoice Schema
const InvoiceItemSchema = new Schema({
  ticketId: { type: String },
  airlineName: { type: String },
  flightNumber: { type: String },
  passengerName: { type: String, required: true },
  route: { type: String, required: true },
  ticketNumber: { type: String },
  pnr: { type: String },
  quantity: { type: Number, required: true, default: 1 },
  unitPrice: { type: Number, required: true },
  discount: { type: Number, required: true, default: 0 },
  tax: { type: Number, required: true, default: 0 },
  total: { type: Number, required: true },
  vendorCost: { type: Number, required: true, default: 0 },
  profit: { type: Number, required: true, default: 0 },
  description: { type: String },
  baggage: { type: String },
  inclusions: { type: String },
  airlineCode: { type: String },
  imageUrl: { type: String, default: '' },
  rate: { type: Number },
}, { _id: false });

const InvoiceSchema = new Schema<IInvoice>({
  invoiceNumber: { type: String, required: true, index: true },
  companyId: { type: String, required: true, index: true },
  financialYearId: { type: String, required: true, index: true },
  customerId: { type: String, required: true, index: true },
  customerName: { type: String },
  customerEmail: { type: String },
  customerMobile: { type: String },
  quotationId: { type: String },
  subject: { type: String },
  salesperson: { type: String },
  bookingReference: { type: String },
  pnr: { type: String, default: '' },
  invoiceDate: { type: String, required: true, index: true },
  dueDate: { type: String, required: true },
  currency: { type: String, required: true },
  exchangeRate: { type: Number, required: true, default: 1 },
  baseCurrency: { type: String, required: true },
  items: [InvoiceItemSchema],
  subtotal: { type: Number, required: true },
  taxAmount: { type: Number, required: true, default: 0 },
  discountAmount: { type: Number, required: true, default: 0 },
  totalAmount: { type: Number, required: true },
  paidAmount: { type: Number, required: true, default: 0 },
  outstandingAmount: { type: Number, required: true },
  baseTotalAmount: { type: Number, required: true },
  basePaidAmount: { type: Number, required: true, default: 0 },
  baseOutstandingAmount: { type: Number, required: true },
  vendorCostTotal: { type: Number, required: true, default: 0 },
  profitTotal: { type: Number, required: true, default: 0 },
  vendorCostVendorId: { type: String, default: '' },
  vendorCostAmount: { type: Number, default: 0 },
  vendorCostPaid: { type: Boolean, default: false },
  vendorCostNote: { type: String, default: '' },
  vendorCostDate: { type: String, default: '' },
  vendorCostItems: {
    type: [
      {
        itemIndex: { type: Number },
        itemName: { type: String },
        vendorId: { type: String },
        vendorName: { type: String },
        amount: { type: Number },
        date: { type: String },
        note: { type: String, default: '' },
      },
    ],
    default: [],
  },
  quotePaymentStatus: { type: String, default: 'DUE' },
  paymentStatus: { type: String, default: 'ISSUED' },
  attachments: {
    type: [
      {
        name: { type: String, required: true },
        mimeType: { type: String, required: true },
        dataUrl: { type: String, required: true },
        uploadedAt: { type: String, default: '' },
      },
    ],
    default: [],
  },
  notes: { type: String },
  terms: { type: String },
  createdBy: { type: String, required: true },
}, { timestamps: true });

InvoiceSchema.index({ companyId: 1, financialYearId: 1, invoiceNumber: 1 }, { unique: true });
InvoiceSchema.index({ companyId: 1, financialYearId: 1, invoiceDate: 1 });

// 13. Payment Schema
const PaymentSchema = new Schema<IPayment>({
  paymentNumber: { type: String, required: true, index: true },
  companyId: { type: String, required: true, index: true },
  financialYearId: { type: String, required: true, index: true },
  entityType: { type: String, enum: ['CUSTOMER', 'VENDOR'], required: true },
  entityId: { type: String, required: true, index: true },
  invoiceId: { type: String, index: true },
  paymentDate: { type: String, required: true, index: true },
  amount: { type: Number, required: true },
  currency: { type: String, required: true },
  exchangeRate: { type: Number, required: true, default: 1 },
  baseCurrency: { type: String, required: true },
  baseAmount: { type: Number, required: true },
  paymentMethod: { type: String, default: 'BANK_TRANSFER' },
  bankAccount: { type: String },
  referenceNumber: { type: String },
  notes: { type: String },
  createdBy: { type: String, required: true },
}, { timestamps: true });

PaymentSchema.index({ companyId: 1, financialYearId: 1, paymentNumber: 1 }, { unique: true });

// 14. Credit Note Schema
const CreditNoteSchema = new Schema<ICreditNote>({
  creditNoteNumber: { type: String, required: true, index: true },
  companyId: { type: String, required: true, index: true },
  financialYearId: { type: String, required: true, index: true },
  customerId: { type: String, required: true, index: true },
  invoiceId: { type: String, required: true, index: true },
  passengerInvoiceId: { type: String, default: '' },
  passengerInvoiceNumber: { type: String, default: '' },
  bookingReference: { type: String, default: '' },
  issueDate: { type: String, required: true, index: true },
  refundDate: { type: String, default: '' },
  currency: { type: String, required: true },
  exchangeRate: { type: Number, required: true, default: 1 },
  baseCurrency: { type: String, required: true },
  amount: { type: Number, required: true },
  usedAmount: { type: Number, required: true, default: 0 },
  refundedAmount: { type: Number, default: 0 },
  remainingAmount: { type: Number, required: true },
  baseAmount: { type: Number, required: true },
  reason: { type: String, required: true },
  paymentMethod: { type: String, default: 'Bank Transfer' },
  note: { type: String, default: '' },
  items: {
    type: [
      {
        title: { type: String, default: '' },
        description: { type: String, required: true },
        quantity: { type: Number, default: 1 },
        rate: { type: Number, default: 0 },
        amount: { type: Number, required: true, default: 0 },
      },
    ],
    default: [],
  },
  status: { type: String, enum: ['DRAFT', 'ISSUED', 'PARTIALLY_USED', 'FULLY_USED', 'REFUNDED', 'CANCELLED'], default: 'DRAFT' },
  createdBy: { type: String, required: true },
}, { timestamps: true });

CreditNoteSchema.index({ companyId: 1, financialYearId: 1, creditNoteNumber: 1 }, { unique: true });

// 15. Refund Note Schema
const RefundNoteSchema = new Schema<IRefundNote>({
  refundNumber: { type: String, required: true, index: true },
  companyId: { type: String, required: true, index: true },
  financialYearId: { type: String, required: true, index: true },
  customerId: { type: String, required: true, index: true },
  vendorId: { type: String, index: true },
  invoiceId: { type: String },
  ticketId: { type: String },
  refundDate: { type: String, required: true, index: true },
  currency: { type: String, required: true },
  exchangeRate: { type: Number, required: true, default: 1 },
  baseCurrency: { type: String, required: true },
  originalAmount: { type: Number, required: true },
  refundAmount: { type: Number, required: true },
  refundFee: { type: Number, required: true, default: 0 },
  netRefundAmount: { type: Number, required: true },
  baseRefundAmount: { type: Number, required: true },
  baseRefundFee: { type: Number, required: true, default: 0 },
  refundReason: { type: String, required: true },
  items: {
    type: [
      {
        title: { type: String, default: '' },
        description: { type: String, required: true },
        quantity: { type: Number, default: 1 },
        rate: { type: Number, default: 0 },
        amount: { type: Number, required: true, default: 0 },
      },
    ],
    default: [],
  },
  status: { type: String, enum: ['DRAFT', 'PENDING', 'PROCESSING', 'APPROVED', 'REFUNDED', 'REJECTED', 'CANCELLED'], default: 'DRAFT' },
  bookingReference: { type: String, default: '' },
  createdBy: { type: String, required: true },
}, { timestamps: true });

RefundNoteSchema.index({ companyId: 1, financialYearId: 1, refundNumber: 1 }, { unique: true });

// 16. Expense Schema
const ExpenseSchema = new Schema<IExpense>({
  expenseNumber: { type: String, required: true, index: true },
  companyId: { type: String, required: true, index: true },
  financialYearId: { type: String, required: true, index: true },
  category: { type: String, required: true, index: true },
  vendorId: { type: String },
  vendorName: { type: String },
  expenseDate: { type: String, required: true, index: true },
  description: { type: String, required: true },
  amount: { type: Number, required: true },
  currency: { type: String, required: true },
  exchangeRate: { type: Number, required: true, default: 1 },
  baseCurrency: { type: String, required: true },
  baseAmount: { type: Number, required: true },
  paymentMethod: { type: String, default: 'BANK_TRANSFER' },
  referenceNumber: { type: String },
  attachmentUrl: { type: String },
  createdBy: { type: String, required: true },
}, { timestamps: true });

ExpenseSchema.index({ companyId: 1, financialYearId: 1, expenseNumber: 1 }, { unique: true });

// 17. Accounting Transaction Ledger Schema
const AccountingTransactionSchema = new Schema<IAccountingTransaction>({
  transactionNumber: { type: String, required: true, index: true },
  companyId: { type: String, required: true, index: true },
  financialYearId: { type: String, required: true, index: true },
  transactionDate: { type: String, required: true, index: true },
  sourceModule: { type: String, enum: ['INVOICE', 'PAYMENT', 'CREDIT_NOTE', 'REFUND', 'EXPENSE', 'ADJUSTMENT'], required: true },
  sourceId: { type: String, required: true },
  description: { type: String, required: true },
  accountDebit: { type: String, required: true },
  accountCredit: { type: String, required: true },
  amount: { type: Number, required: true },
  currency: { type: String, required: true },
  exchangeRate: { type: Number, required: true, default: 1 },
  baseCurrency: { type: String, required: true },
  baseAmount: { type: Number, required: true },
  createdBy: { type: String, required: true },
}, { timestamps: true });

AccountingTransactionSchema.index({ companyId: 1, financialYearId: 1, transactionDate: 1 });

// 18. Audit Log Schema
const AuditLogSchema = new Schema<IAuditLog>({
  userId: { type: String, required: true, index: true },
  userName: { type: String, required: true },
  companyId: { type: String, index: true },
  action: { type: String, required: true },
  module: { type: String, required: true },
  recordId: { type: String },
  oldValues: { type: Schema.Types.Mixed },
  newValues: { type: Schema.Types.Mixed },
  ipAddress: { type: String },
  timestamp: { type: String, required: true, index: true },
});

// 19. Email Template Schema
const EmailTemplateSchema = new Schema<IEmailTemplate>({
  companyId: { type: String, required: true, index: true },
  templateType: { type: String, enum: ['QUOTATION', 'INVOICE', 'STATEMENT', 'CREDIT_NOTE', 'NEWSLETTER'], required: true },
  subject: { type: String, required: true },
  body: { type: String, required: true },
}, { timestamps: true });

EmailTemplateSchema.index({ companyId: 1, templateType: 1 }, { unique: true });

// 19. Item Schema
const ItemSchema = new Schema<IItem>({
  companyId: { type: String, index: true },
  name: { type: String, required: true, trim: true },
  price: { type: Number, default: 0 },
  airlineCode: { type: String, default: '' },
  imageUrl: { type: String, default: '' },
  description: { type: String, default: '' },
  baggage: { type: String, default: '' },
}, { timestamps: true });

ItemSchema.index({ companyId: 1, name: 1 });

// 20. Bill Schema
const BillItemSchema = new Schema({
  itemName: { type: String, default: '' },
  airlineName: { type: String, default: '' },
  airlineCode: { type: String, default: '' },
  flightNumber: { type: String, default: '' },
  imageUrl: { type: String, default: '' },
  description: { type: String, required: true },
  quantity: { type: Number, required: true, default: 1 },
  unitPrice: { type: Number, required: true, default: 0 },
  total: { type: Number, required: true, default: 0 },
}, { _id: false });

const BillSchema = new Schema<IBill>({
  billNumber: { type: String, required: true, index: true },
  vendorId: { type: String, required: true, index: true },
  vendorName: { type: String },
  companyId: { type: String, required: true, index: true },
  financialYearId: { type: String, index: true },
  billDate: { type: String, required: true },
  dueDate: { type: String },
  orderNumber: { type: String },
  currency: { type: String, default: 'SEK' },
  items: [BillItemSchema],
  subtotal: { type: Number, default: 0 },
  taxAmount: { type: Number, default: 0 },
  totalAmount: { type: Number, required: true, default: 0 },
  paidAmount: { type: Number, default: 0 },
  status: { type: String, enum: ['DRAFT', 'OPEN', 'PAID', 'VOID'], default: 'OPEN' },
  attachments: {
    type: [
      {
        name: { type: String, required: true },
        mimeType: { type: String, required: true },
        dataUrl: { type: String, required: true },
        uploadedAt: { type: String, default: '' },
      },
    ],
    default: [],
  },
  notes: { type: String },
}, { timestamps: true });

BillSchema.index({ companyId: 1, billNumber: 1 });

// 21. Chart of Accounts Schema
const ChartOfAccountSchema = new Schema({
  companyId: { type: String, required: true, index: true },
  accountCode: { type: String, default: '' },
  accountName: { type: String, required: true },
  accountType: {
    type: String,
    enum: ['ASSET', 'LIABILITY', 'EQUITY', 'INCOME', 'EXPENSE'],
    required: true,
    index: true,
  },
  description: { type: String, default: '' },
  isActive: { type: Boolean, default: true },
}, { timestamps: true });

ChartOfAccountSchema.index({ companyId: 1, accountName: 1 });

// Export models cleanly (handling hot reloading in Next.js)
// In development, delete hot-reloaded models so schema changes apply immediately
if (process.env.NODE_ENV !== 'production') {
  delete (mongoose.models as any).Customer;
  delete (mongoose.models as any).Quotation;
  delete (mongoose.models as any).Item;
  delete (mongoose.models as any).Bill;
  delete (mongoose.models as any).Invoice;
  delete (mongoose.models as any).ChartOfAccount;
}

export const User: Model<IUser> = mongoose.models.User || mongoose.model<IUser>('User', UserSchema);
export const Company: Model<ICompany> = mongoose.models.Company || mongoose.model<ICompany>('Company', CompanySchema);
export const FinancialYear: Model<IFinancialYear> = mongoose.models.FinancialYear || mongoose.model<IFinancialYear>('FinancialYear', FinancialYearSchema);
export const Currency: Model<ICurrency> = mongoose.models.Currency || mongoose.model<ICurrency>('Currency', CurrencySchema);
export const ExchangeRate: Model<IExchangeRate> = mongoose.models.ExchangeRate || mongoose.model<IExchangeRate>('ExchangeRate', ExchangeRateSchema);
export const Customer: Model<ICustomer> = mongoose.models.Customer || mongoose.model<ICustomer>('Customer', CustomerSchema);
export const Vendor: Model<IVendor> = mongoose.models.Vendor || mongoose.model<IVendor>('Vendor', VendorSchema);
export const Airline: Model<IAirline> = mongoose.models.Airline || mongoose.model<IAirline>('Airline', AirlineSchema);
export const Ticket: Model<ITicket> = mongoose.models.Ticket || mongoose.model<ITicket>('Ticket', TicketSchema);
export const Quotation: Model<IQuotation> = mongoose.models.Quotation || mongoose.model<IQuotation>('Quotation', QuotationSchema);
export const Invoice: Model<IInvoice> = mongoose.models.Invoice || mongoose.model<IInvoice>('Invoice', InvoiceSchema);
export const Payment: Model<IPayment> = mongoose.models.Payment || mongoose.model<IPayment>('Payment', PaymentSchema);
export const CreditNote: Model<ICreditNote> = mongoose.models.CreditNote || mongoose.model<ICreditNote>('CreditNote', CreditNoteSchema);
export const RefundNote: Model<IRefundNote> = mongoose.models.RefundNote || mongoose.model<IRefundNote>('RefundNote', RefundNoteSchema);
export const Expense: Model<IExpense> = mongoose.models.Expense || mongoose.model<IExpense>('Expense', ExpenseSchema);
export const AccountingTransaction: Model<IAccountingTransaction> = mongoose.models.AccountingTransaction || mongoose.model<IAccountingTransaction>('AccountingTransaction', AccountingTransactionSchema);
export const AuditLog: Model<IAuditLog> = mongoose.models.AuditLog || mongoose.model<IAuditLog>('AuditLog', AuditLogSchema);
export const EmailTemplate: Model<IEmailTemplate> = mongoose.models.EmailTemplate || mongoose.model<IEmailTemplate>('EmailTemplate', EmailTemplateSchema);
export const Item: Model<IItem> = mongoose.models.Item || mongoose.model<IItem>('Item', ItemSchema);
export const Bill: Model<IBill> = mongoose.models.Bill || mongoose.model<IBill>('Bill', BillSchema);
export const ChartOfAccount = mongoose.models.ChartOfAccount || mongoose.model('ChartOfAccount', ChartOfAccountSchema);
