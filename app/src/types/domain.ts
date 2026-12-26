/** Domain types mirroring backend DTOs (see docs/APIS_AND_TOOLS.md). Money is always integer paise. */
export const Role = { User: 'USER', Admin: 'ADMIN', SupportAgent: 'SUPPORT_AGENT' } as const;
export type Role = (typeof Role)[keyof typeof Role];
export const Merchant = { Amazon: 'AMAZON', Flipkart: 'FLIPKART' } as const;
export type Merchant = (typeof Merchant)[keyof typeof Merchant];
export const FundingSource = { Wallet: 'WALLET', Upi: 'UPI' } as const;
export type FundingSource = (typeof FundingSource)[keyof typeof FundingSource];

export interface AuthState {
  accessToken: string;
  refreshToken: string;
  role: Role;
  email: string;
  userId: number;
}
export interface CardOffer {
  id: number;
  bankId: number;
  bankName: string;
  displayName: string;
  tokenId: string;
  maskedPan: string;
  network: string;
  cardType: string;
  discountBasisPoints: number;
  maxDiscountPaise: number;
  minAmountPaise: number;
  maxAmountPaise: number;
  dailyLimitPaise: number;
  monthlyLimitPaise: number;
  merchants: string[];
  active: boolean;
  bankMaintenance: boolean;
  estimatedDiscountPaise: number;
  commissionPaise: number;
}
export interface PreCheck {
  status: string;
  code: string;
  message: string;
  estimatedDiscountPaise: number;
  commissionPaise: number;
  totalPayablePaise: number;
  suggestedCardId: number | null;
}
export interface Tx {
  transactionId: number;
  status: string;
  cardId: number;
  merchant: string;
  amountPaise: number;
  commissionPaise: number;
  discountPaise: number;
  fundingSource: string;
  failureReason: string | null;
  createdAt: string;
}
export interface Ticket {
  id: number;
  userId: number;
  transactionId: number | null;
  category: string;
  summary: string;
  status: string;
  resolution: string | null;
  createdAt: string;
}
export interface Bank {
  id: number;
  name: string;
  code: string;
  maintenanceMode: boolean;
  active: boolean;
}
export interface Metrics {
  totalVolumePaise: number;
  totalCommissionPaise: number;
  succeededCount: number;
  failedCount: number;
  successRatePercent: number;
  activeHolds: number;
  stuckOrFailedCount: number;
  openTickets: number;
}
export interface LedgerEntry {
  id: number;
  reference: string;
  walletId: number;
  direction: string;
  bucket: string;
  entryType: string;
  amountPaise: number;
  description: string;
  createdAt: string;
}
export interface WalletBalance {
  availablePaise: number;
  heldPaise: number;
}
export interface AutoResolveResult {
  classification: string;
  message: string;
  suggestedCardId: number | null;
  ticketId: number | null;
}
