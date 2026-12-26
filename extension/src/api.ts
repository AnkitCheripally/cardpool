// Shared backend API client for popup + background worker.
// JWT lives in chrome.storage.session only; passwords are never stored.
export const API_BASE = 'http://localhost:8080';
export const APP_URL = 'http://localhost:5173';

export interface AuthState { accessToken: string; refreshToken: string; role: string; email: string }
export interface CardOffer {
  id: number; bankName: string; displayName: string; maskedPan: string; network: string;
  cardType: string; estimatedDiscountPaise: number; commissionPaise: number; bankMaintenance: boolean;
}

export async function getAuth(): Promise<AuthState | null> {
  const data = await chrome.storage.session.get('cardpoolAuth');
  return (data.cardpoolAuth as AuthState | undefined) ?? null;
}
export async function setAuth(auth: AuthState | null): Promise<void> {
  if (auth) await chrome.storage.session.set({ cardpoolAuth: auth });
  else await chrome.storage.session.remove('cardpoolAuth');
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const auth = await getAuth();
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(auth ? { Authorization: `Bearer ${auth.accessToken}` } : {}),
      ...(init.headers ?? {}),
    },
  });
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try { const b = await res.json(); message = b.message ?? message; } catch { /* ignore */ }
    throw new Error(message);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const inr = (paise: number) => '₹' + (paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 });
