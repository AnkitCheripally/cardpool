import type { AuthState } from '../types/domain';

export const API_BASE: string = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080';

/** Normalized API failure. `code` is the backend error code; `status` the HTTP status (0 = network). */
export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (error instanceof DOMException && error.name === 'AbortError') {
    return new ApiError(0, 'ABORTED', 'Request cancelled.');
  }
  return new ApiError(0, 'NETWORK', error instanceof Error ? error.message : 'Network request failed.');
}

const AUTH_KEY = 'cardpool-auth';
export function loadAuth(): AuthState | null {
  try {
    const raw = localStorage.getItem(AUTH_KEY);
    return raw ? (JSON.parse(raw) as AuthState) : null;
  } catch {
    return null;
  }
}
export function saveAuth(auth: AuthState | null): void {
  if (auth) localStorage.setItem(AUTH_KEY, JSON.stringify(auth));
  else localStorage.removeItem(AUTH_KEY);
}

export interface RequestOptions {
  method?: string;
  body?: unknown;
  signal?: AbortSignal;
  /** Skip Authorization + refresh handling (login/register/refresh). */
  anonymous?: boolean;
  headers?: Record<string, string>;
}

/**
 * Single HTTP client for the whole app. Owns base URL, JSON encoding,
 * bearer token injection, one-shot refresh-token rotation on 401, and
 * error normalization. Feature code must go through endpoint modules,
 * never call fetch directly.
 */
export class ApiClient {
  private auth: AuthState | null = null;
  private onAuthChange: ((auth: AuthState | null) => void) | null = null;
  private refreshInFlight: Promise<AuthState | null> | null = null;

  bindSession(auth: AuthState | null, onAuthChange: (auth: AuthState | null) => void): void {
    this.auth = auth;
    this.onAuthChange = onAuthChange;
  }

  private async raw(path: string, options: RequestOptions, token?: string): Promise<Response> {
    return fetch(`${API_BASE}${path}`, {
      method: options.method ?? 'GET',
      ...(options.signal ? { signal: options.signal } : {}),
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.headers ?? {}),
      },
    });
  }

  private refresh(): Promise<AuthState | null> {
    if (!this.refreshInFlight) {
      const refreshToken = this.auth?.refreshToken;
      this.refreshInFlight = (async () => {
        try {
          if (!refreshToken) return null;
          const res = await this.raw('/api/v1/auth/refresh', { method: 'POST', body: { refreshToken } });
          if (!res.ok) return null;
          return (await res.json()) as AuthState;
        } catch {
          return null;
        } finally {
          this.refreshInFlight = null;
        }
      })();
    }
    return this.refreshInFlight;
  }

  async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    let res: Response;
    try {
      res = await this.raw(path, options, options.anonymous ? undefined : this.auth?.accessToken);
      if (res.status === 401 && !options.anonymous && this.auth?.refreshToken) {
        const next = await this.refresh();
        if (next) {
          this.auth = next;
          this.onAuthChange?.(next);
          res = await this.raw(path, options, next.accessToken);
        } else {
          this.auth = null;
          this.onAuthChange?.(null);
        }
      }
    } catch (error) {
      throw toApiError(error);
    }
    if (!res.ok) {
      let code = 'ERROR';
      let message = `Request failed (${res.status})`;
      try {
        const body = (await res.json()) as { code?: string; message?: string };
        code = body.code ?? code;
        message = body.message ?? message;
      } catch {
        /* non-JSON error body: keep defaults */
      }
      throw new ApiError(res.status, code, message);
    }
    if (res.status === 204) return undefined as T;
    return (await res.json()) as T;
  }
}

/** Shared singleton; session is bound by useAuth. */
export const apiClient = new ApiClient();
