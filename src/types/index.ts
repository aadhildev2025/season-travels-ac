export type UserRole = 'SUPER_ADMIN' | 'COMPANY_ADMIN' | 'ACCOUNTANT' | 'STAFF';

export interface UserPermissions {
  manageUsers?: boolean;
  manageCompanies?: boolean;
  manageSettings?: boolean;
  manageFinancialYears?: boolean;
  manageExchangeRates?: boolean;
  manageCustomers?: boolean;
  manageVendors?: boolean;
  manageQuotations?: boolean;
  manageInvoices?: boolean;
  manageTickets?: boolean;
  managePayments?: boolean;
  manageCreditNotes?: boolean;
  manageRefunds?: boolean;
  manageExpenses?: boolean;
  viewReports?: boolean;
  manageAccounting?: boolean;
}

export interface IUser {
  _id?: string;
  name: string;
  username: string; // Login identity username
  email: string;
  password?: string;
  role: UserRole;
  assignedCompanies: string[]; // Company IDs or '*'
  permissions: UserPermissions;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface ICompany {
  _id?: string;
  name: string;
  code: string; // e.g. SE, DK, IT, LK
  country: string;
  defaultCurrency: string; // SEK, DKK, EUR, LKR
  logoUrl?: string;
  address: string;
  phone: string;
  email: string;
  website?: string;
  registrationNumber?: string;
  taxId?: string;
  bankDetails: {
    bankName: string;
    accountName: string;
    accountNumber: string;
    swiftCode?: string;
    iban?: string;
  };
  prefixes: {
    invoice: string;
    quotation: string;
    creditNote: string;
    refundNote: string;
    payment: string;
    ticket: string;
    expense: string;
  };
  startingNumbers: {
    invoice: number;
    quotation: number;
    creditNote: number;
    refundNote: number;
    payment: number;
    ticket: number;
    expense: number;
  };
  termsAndConditions?: string;
  footerText?: string;
  pdfSettings?: {
    primaryColor?: string;
    invoiceTitle?: string;
    quotationTitle?: string;
    billTitle?: string;
    creditNoteTitle?: string;
    invoiceTerms?: string;
    quotationTerms?: string;
    billTerms?: string;
    creditNoteTerms?: string;
    footerNotes?: string;
    footerMode?: 'DEFAULT' | 'IMAGES' | 'TEXT' | 'IMAGES_TEXT';
    footerImages?: string[];
    footerText?: string;
    footerTemplates?: {
      sales?: { mode: 'DEFAULT' | 'CUSTOM'; items: any[] };
      bill?: { mode: 'DEFAULT' | 'CUSTOM'; items: any[] };
      creditNote?: { mode: 'DEFAULT' | 'CUSTOM'; items: any[] };
    };
    showBankDetails?: boolean;
    showAirlineLogo?: boolean;
    showPaidStamp?: boolean;
    customLogoUrl?: string;
    logoX?: number;
    logoY?: number;
    logoWidth?: number;
    logoHeight?: number;
    logoAlignment?: 'left' | 'center' | 'right';
    letterheadUrl?: string;
    letterheadGallery?: string[];
    useLetterhead?: boolean;
    contentTopMargin?: number;
    contentBottomMargin?: number;
  };
  createdAt?: string;
  updatedAt?: string;
}

export interface IFinancialYear {
  _id?: string;
  companyId: string;
  yearLabel: string; // e.g. "2026"
  startDate: string; // ISO String
  endDate: string; // ISO String
  status: 'OPEN' | 'CLOSED';
  closedAt?: string;
  closedBy?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ICurrency {
  _id?: string;
  code: string; // e.g. SEK, DKK, EUR, LKR, USD
  name: string;
  symbol: string;
  isBaseCurrency?: boolean;
}

export interface IExchangeRate {
  _id?: string;
  companyId: string;
  fromCurrency: string;
  toCurrency: string;
  rate: number;
  effectiveDate: string;
  source?: string;
  createdBy: string;
  createdAt?: string;
}

export interface ICustomer {
  _id?: string;
  customerId: string;
  companyId: string;
  customerType?: 'INDIVIDUAL' | 'BUSINESS';
  firstName?: string;
  lastName?: string;
  displayName?: string;
  fullName: string;
  companyName?: string;
  organizationNumber?: string;
  email?: string;
  mobile?: string;
  altPhone?: string;
  address?: string;
  country: string;
  preferredCurrency: string;
  taxId?: string;
  notes?: string;
  dateOfBirth?: string;
  lastBirthdayWishedYear?: number;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt?: string;
  updatedAt?: string;
}

export interface IVendor {
  _id?: string;
  vendorId: string;
  companyId: string;
  vendorName: string;
  vendorCode?: string;
  organizationNumber?: string;
  displayName?: string;
  contactPerson?: string;
  email?: string;
  phone?: string;
  address?: string;
  country?: string;
  currency?: string;
  bankDetails?: string;
  notes?: string;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt?: string;
  updatedAt?: string;
}

export interface IAirline {
  _id?: string;
  name: string;
  iataCode: string;
  icaoCode: string;
  country: string;
  logoUrl?: string;
  contactEmail?: string;
  contactPhone?: string;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt?: string;
  updatedAt?: string;
}

export interface IFlightSegment {
  airlineId?: string;
  airlineName: string;
  airlineIata: string;
  flightNumber: string;
  departureAirport: string;
  arrivalAirport: string;
  departureDate: string;
  departureTime: string;
  arrivalDate: string;
  arrivalTime: string;
  cabinClass: 'ECONOMY' | 'PREMIUM_ECONOMY' | 'BUSINESS' | 'FIRST';
  bookingClass?: string;
  baggageInfo?: string;
}

export interface ITicket {
  _id?: string;
  ticketNumber: string;
  companyId: string;
  financialYearId: string;
  customerId: string;
  passengerName: string;
  passportNumber?: string;
  pnr: string;
  issueDate: string;
  travelDate: string;
  vendorId: string;
  segments: IFlightSegment[];
  currency: string;
  exchangeRate: number;
  baseCurrency: string;
  vendorCost: number;
  sellingPrice: number;
  profit: number;
  baseVendorCost: number;
  baseSellingPrice: number;
  baseProfit: number;
  status: 'RESERVED' | 'ISSUED' | 'CANCELLED' | 'REFUNDED' | 'PARTIALLY_REFUNDED';
  invoiceId?: string;
  createdBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface IQuotationItem {
  airlineCode?: string;
  airlineName?: string;
  flightNumber?: string;
  departureAirport?: string;
  arrivalAirport?: string;
  departureDate?: string;
  arrivalDate?: string;
  passengerName?: string;
  pnr?: string;
  route?: string;
  description?: string;
  baggage?: string;
  inclusions?: string;
  quantity: number;
  rate?: number;
  baseFare?: number;
  taxes?: number;
  serviceFee?: number;
  discount: number;
  total: number;
  vendorCost?: number;
  profit?: number;
}

export interface IQuotation {
  _id?: string;
  quotationNumber: string;
  referenceNumber?: string;
  bookingReference?: string;
  pnr?: string;
  attachments?: { name: string; mimeType: string; dataUrl: string; uploadedAt?: string }[];
  customerName?: string;
  salesperson?: string;
  subject?: string;
  companyId: string;
  financialYearId: string;
  customerId: string;
  customerEmail: string;
  customerMobile: string;
  quotationDate: string;
  validUntil: string;
  expiryHours?: number;
  quotePaymentStatus?: string;
  hideTotalOnPdf?: boolean;
  currency: string;
  exchangeRate: number;
  baseCurrency: string;
  items: IQuotationItem[];
  subtotal: number;
  taxAmount: number;
  discountAmount: number;
  totalAmount: number;
  baseTotalAmount: number;
  vendorCostTotal?: number;
  profitTotal?: number;
  notes?: string;
  terms?: string;
  status: 'DRAFT' | 'SENT' | 'ACCEPTED' | 'REJECTED' | 'EXPIRED' | 'CONVERTED' | 'INVOICED' | 'CANCELLED';
  convertedInvoiceId?: string;
  createdBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface IInvoiceItem {
  ticketId?: string;
  airlineName?: string;
  flightNumber?: string;
  passengerName: string;
  route: string;
  ticketNumber?: string;
  pnr?: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  tax: number;
  total: number;
  vendorCost: number;
  profit: number;
  description?: string;
  baggage?: string;
  inclusions?: string;
  airlineCode?: string;
  rate?: number;
}

export interface IInvoice {
  _id?: string;
  invoiceNumber: string;
  companyId: string;
  financialYearId: string;
  customerId: string;
  customerName?: string;
  customerEmail?: string;
  customerMobile?: string;
  quotationId?: string;
  subject?: string;
  salesperson?: string;
  bookingReference?: string;
  pnr?: string;
  attachments?: { name: string; mimeType: string; dataUrl: string; uploadedAt?: string }[];
  invoiceDate: string;
  dueDate: string;
  currency: string;
  exchangeRate: number;
  baseCurrency: string;
  items: IInvoiceItem[];
  subtotal: number;
  taxAmount: number;
  discountAmount: number;
  totalAmount: number;
  paidAmount: number;
  outstandingAmount: number;
  baseTotalAmount: number;
  basePaidAmount: number;
  baseOutstandingAmount: number;
  vendorCostTotal: number;
  profitTotal: number;
  vendorCostVendorId?: string;
  vendorCostAmount?: number;
  vendorCostPaid?: boolean;
  vendorCostNote?: string;
  vendorCostDate?: string;
  vendorCostItems?: {
    itemIndex: number;
    itemName: string;
    vendorId: string;
    vendorName?: string;
    amount: number;
    date: string;
    note?: string;
  }[];
  quotePaymentStatus?: string;
  paymentStatus: string;
  notes?: string;
  terms?: string;
  createdBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface IPayment {
  _id?: string;
  paymentNumber: string;
  companyId: string;
  financialYearId: string;
  entityType: 'CUSTOMER' | 'VENDOR';
  entityId: string; // customerId or vendorId
  invoiceId?: string;
  paymentDate: string;
  amount: number;
  currency: string;
  exchangeRate: number;
  baseCurrency: string;
  baseAmount: number;
  paymentMethod: 'CASH' | 'BANK_TRANSFER' | 'CARD' | 'ONLINE' | 'OTHER';
  bankAccount?: string;
  referenceNumber?: string;
  notes?: string;
  createdBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ICreditNote {
  _id?: string;
  creditNoteNumber: string;
  companyId: string;
  financialYearId: string;
  customerId: string;
  invoiceId: string;
  issueDate: string;
  refundDate?: string;
  currency: string;
  exchangeRate: number;
  baseCurrency: string;
  amount: number;
  usedAmount: number;
  refundedAmount?: number;
  remainingAmount: number;
  baseAmount: number;
  reason: string;
  bookingReference?: string;
  passengerInvoiceId?: string;
  passengerInvoiceNumber?: string;
  paymentMethod?: string;
  note?: string;
  items?: { title?: string; description: string; quantity?: number; rate?: number; amount: number }[];
  status: 'DRAFT' | 'ISSUED' | 'PARTIALLY_USED' | 'FULLY_USED' | 'REFUNDED' | 'CANCELLED';
  createdBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface IRefundNote {
  _id?: string;
  refundNumber: string;
  companyId: string;
  financialYearId: string;
  customerId: string;
  vendorId?: string;
  invoiceId?: string;
  ticketId?: string;
  refundDate: string;
  currency: string;
  exchangeRate: number;
  baseCurrency: string;
  originalAmount: number;
  refundAmount: number;
  refundFee: number;
  netRefundAmount: number; // refundAmount - refundFee
  baseRefundAmount: number;
  baseRefundFee: number;
  refundReason: string;
  bookingReference?: string;
  items?: { description: string; amount: number }[];
  status: 'DRAFT' | 'PENDING' | 'PROCESSING' | 'APPROVED' | 'REFUNDED' | 'REJECTED' | 'CANCELLED';
  createdBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface IExpense {
  _id?: string;
  expenseNumber: string;
  companyId: string;
  financialYearId: string;
  category: string;
  vendorId?: string;
  vendorName?: string;
  expenseDate: string;
  description: string;
  amount: number;
  currency: string;
  exchangeRate: number;
  baseCurrency: string;
  baseAmount: number;
  paymentMethod: 'CASH' | 'BANK_TRANSFER' | 'CARD' | 'ONLINE' | 'OTHER';
  referenceNumber?: string;
  attachmentUrl?: string;
  createdBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface IAccountingTransaction {
  _id?: string;
  transactionNumber: string;
  companyId: string;
  financialYearId: string;
  transactionDate: string;
  sourceModule: 'INVOICE' | 'PAYMENT' | 'CREDIT_NOTE' | 'REFUND' | 'EXPENSE' | 'ADJUSTMENT';
  sourceId: string;
  description: string;
  accountDebit: string; // e.g., Accounts Receivable, Cash, Cost of Goods Sold, Refund Expense
  accountCredit: string; // e.g., Sales Revenue, Accounts Receivable, Accounts Payable
  amount: number;
  currency: string;
  exchangeRate: number;
  baseCurrency: string;
  baseAmount: number;
  createdBy: string;
  createdAt?: string;
}

export interface IAuditLog {
  _id?: string;
  userId: string;
  userName: string;
  companyId?: string;
  action: string;
  module: string;
  recordId?: string;
  oldValues?: any;
  newValues?: any;
  ipAddress?: string;
  timestamp: string;
}

export interface IEmailTemplate {
  _id?: string;
  companyId: string;
  templateType: 'QUOTATION' | 'INVOICE' | 'STATEMENT' | 'CREDIT_NOTE' | 'NEWSLETTER';
  subject: string;
  body: string; // HTML content
  updatedAt?: string;
}

export interface IItem {
  _id?: string;
  companyId?: string;
  name: string;
  price?: number;
  airlineCode?: string;
  imageUrl?: string;
  description?: string;
  baggage?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface IBillItem {
  description: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

export interface IBill {
  _id?: string;
  billNumber: string;
  vendorId: string;
  vendorName?: string;
  companyId: string;
  financialYearId?: string;
  billDate: string;
  dueDate?: string;
  orderNumber?: string;
  currency: string;
  items: IBillItem[];
  subtotal: number;
  taxAmount?: number;
  totalAmount: number;
  paidAmount: number;
  status: 'DRAFT' | 'OPEN' | 'PAID' | 'VOID';
  attachments?: { name: string; mimeType: string; dataUrl: string; uploadedAt?: string }[];
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}
