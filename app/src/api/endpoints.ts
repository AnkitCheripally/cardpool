import { apiClient } from './client';
import type {
  AuthState,
  AutoResolveResult,
  Bank,
  CardOffer,
  LedgerEntry,
  Metrics,
  PreCheck,
  Ticket,
  Tx,
  WalletBalance,
} from '../types/domain';

/** Typed endpoint functions, one namespace per backend domain. */
export const authApi = {
  login: (email: string, password: string) =>
    apiClient.request<AuthState>('/api/v1/auth/login', {
      method: 'POST',
      body: { email, password },
      anonymous: true,
    }),
  register: (email: string, password: string, fullName: string) =>
    apiClient.request<void>('/api/v1/auth/register', {
      method: 'POST',
      body: { email, password, fullName },
      anonymous: true,
    }),
  logout: (refreshToken: string) =>
    apiClient.request<void>('/api/v1/auth/logout', { method: 'POST', body: { refreshToken } }),
};

export interface OfferQuery {
  merchant: string;
  amountPaise: number;
  bank?: string;
  network?: string;
  cardType?: string;
}
export const offersApi = {
  list: (query: OfferQuery, signal?: AbortSignal) => {
    const params = new URLSearchParams({ merchant: query.merchant, amountPaise: String(query.amountPaise) });
    if (query.bank) params.set('bank', query.bank);
    if (query.network) params.set('network', query.network);
    if (query.cardType) params.set('cardType', query.cardType);
    return apiClient.request<CardOffer[]>(`/api/v1/cards/offers?${params.toString()}`, {
      ...(signal ? { signal } : {}),
    });
  },
};

export interface PreCheckRequest {
  cardId: number;
  merchant: string;
  amountPaise: number;
  fundingSource: string;
}
export const transactionsApi = {
  precheck: (body: PreCheckRequest, signal?: AbortSignal) =>
    apiClient.request<PreCheck>('/api/v1/transactions/precheck', {
      method: 'POST',
      body,
      ...(signal ? { signal } : {}),
    }),
  initiate: (body: PreCheckRequest, idempotencyKey: string) =>
    apiClient.request<Tx>('/api/v1/transactions/initiate', {
      method: 'POST',
      body,
      headers: { 'Idempotency-Key': idempotencyKey },
    }),
  verifyOtp: (transactionId: number, otp: string) =>
    apiClient.request<Tx>('/api/v1/transactions/otp/verify', {
      method: 'POST',
      body: { transactionId, otp },
    }),
  status: (transactionId: number) => apiClient.request<Tx>(`/api/v1/transactions/status/${transactionId}`),
  cancel: (transactionId: number) =>
    apiClient.request<Tx>('/api/v1/transactions/cancel', { method: 'POST', body: { transactionId } }),
};

export const walletApi = {
  balance: () => apiClient.request<WalletBalance>('/api/v1/wallet/balance'),
  ledger: (size = 20) => apiClient.request<LedgerEntry[]>(`/api/v1/wallet/ledger?size=${size}`),
  initiateTopup: (amountPaise: number) =>
    apiClient.request<{ topupId: number }>('/api/v1/wallet/topup/initiate', {
      method: 'POST',
      body: { amountPaise },
    }),
  sandboxConfirmTopup: (topupId: number) =>
    apiClient.request<void>(`/api/v1/wallet/topup/${topupId}/sandbox-confirm`, { method: 'POST' }),
};

export const supportApi = {
  tickets: () => apiClient.request<Ticket[]>('/api/v1/support/tickets'),
  autoResolve: (transactionId: number, action: 'RETRY' | 'REFUND') =>
    apiClient.request<AutoResolveResult>(`/api/v1/support/auto-resolve/${transactionId}`, {
      method: 'POST',
      body: { action },
    }),
};

export interface BankInput {
  name: string;
  code: string;
  maintenanceMode: boolean;
  active: boolean;
}
export interface CardInput {
  bankId: number;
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
}
export const adminApi = {
  metrics: () => apiClient.request<Metrics>('/api/v1/admin/dashboard/metrics'),
  banks: () => apiClient.request<Bank[]>('/api/v1/admin/banks'),
  cards: () => apiClient.request<CardOffer[]>('/api/v1/admin/cards'),
  createBank: (body: BankInput) => apiClient.request<Bank>('/api/v1/admin/banks', { method: 'POST', body }),
  updateBank: (id: number, body: BankInput) =>
    apiClient.request<Bank>(`/api/v1/admin/banks/${id}`, { method: 'PUT', body }),
  updateCard: (id: number, body: CardInput) =>
    apiClient.request<CardOffer>(`/api/v1/admin/cards/${id}`, { method: 'PUT', body }),
  createCard: (body: CardInput) =>
    apiClient.request<CardOffer>('/api/v1/admin/cards', { method: 'POST', body }),
  ledgerForEmail: (email: string) =>
    apiClient.request<LedgerEntry[]>(`/api/v1/admin/wallet/ledger?email=${encodeURIComponent(email)}`),
  topupWallet: (email: string, amountPaise: number) =>
    apiClient.request<void>('/api/v1/admin/wallet/topup', { method: 'POST', body: { email, amountPaise } }),
};
