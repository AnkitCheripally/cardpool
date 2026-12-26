export const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? 'http://localhost:8080';

export interface AuthState { accessToken: string; refreshToken: string; role: string; email: string; userId: number }
export interface CardOffer {
  id: number; bankId: number; bankName: string; displayName: string; tokenId: string; maskedPan: string;
  network: string; cardType: string; discountBasisPoints: number; maxDiscountPaise: number;
  minAmountPaise: number; maxAmountPaise: number; dailyLimitPaise: number; monthlyLimitPaise: number;
  merchants: string[]; active: boolean; bankMaintenance: boolean;
  estimatedDiscountPaise: number; commissionPaise: number;
}
export interface PreCheck {
  status: string; code: string; message: string; estimatedDiscountPaise: number;
  commissionPaise: number; totalPayablePaise: number; suggestedCardId: number | null;
}
export interface Tx {
  transactionId: number; status: string; cardId: number; merchant: string;
  amountPaise: number; commissionPaise: number; discountPaise: number;
  fundingSource: string; failureReason: string | null; createdAt: string;
}
export interface Ticket {
  id: number; userId: number; transactionId: number | null; category: string;
  summary: string; status: string; resolution: string | null; createdAt: string;
}
export interface Bank { id: number; name: string; code: string; maintenanceMode: boolean; active: boolean }
export interface Metrics {
  totalVolumePaise: number; totalCommissionPaise: number; succeededCount: number;
  failedCount: number; successRatePercent: number; activeHolds: number;
  stuckOrFailedCount: number; openTickets: number;
}
export interface LedgerEntry {
  id: number; reference: string; walletId: number; direction: string; bucket: string;
  entryType: string; amountPaise: number; description: string; createdAt: string;
}

const KEY = 'cardpool-auth';
export function loadAuth(): AuthState | null {
  try { const raw = localStorage.getItem(KEY); return raw ? (JSON.parse(raw) as AuthState) : null; }
  catch { return null; }
}
export function saveAuth(a: AuthState | null) {
  if (a) localStorage.setItem(KEY, JSON.stringify(a)); else localStorage.removeItem(KEY);
}

export class ApiError extends Error {
  code: string; status: number;
  constructor(status: number, code: string, message: string) { super(message); this.status = status; this.code = code; }
}

async function raw(path: string, init: RequestInit, token?: string): Promise<Response> {
  return fetch(`${API_BASE}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(init.headers ?? {}) },
  });
}

export async function api<T>(path: string, init: RequestInit = {}, auth?: AuthState | null,
                             onAuth?: (a: AuthState | null) => void): Promise<T> {
  let res = await raw(path, init, auth?.accessToken);
  if (res.status === 401 && auth?.refreshToken && onAuth) {
    const r = await raw('/api/v1/auth/refresh', { method: 'POST', body: JSON.stringify({ refreshToken: auth.refreshToken }) });
    if (r.ok) {
      const next = (await r.json()) as AuthState;
      onAuth(next);
      res = await raw(path, init, next.accessToken);
    } else {
      onAuth(null);
    }
  }
  if (!res.ok) {
    let code = 'ERROR'; let message = `Request failed (${res.status})`;
    try { const b = await res.json(); code = b.code ?? code; message = b.message ?? message; } catch { /* ignore */ }
    throw new ApiError(res.status, code, message);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const inr = (paise: number) =>
  '₹' + (paise / 100).toLocaleString('en-IN', { minimumFractionDigits: paise % 100 === 0 ? 0 : 2, maximumFractionDigits: 2 });
