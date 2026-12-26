import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiClient, ApiError, toApiError } from './client';
import type { AuthState } from '../types/domain';

const auth: AuthState = {
  accessToken: 'old',
  refreshToken: 'refresh-1',
  role: 'USER',
  email: 'u@x.in',
  userId: 1,
};
function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}
afterEach(() => vi.unstubAllGlobals());

describe('ApiClient', () => {
  it('normalizes backend error body into ApiError', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse(422, { code: 'LIMIT', message: 'Too big' })),
    );
    const client = new ApiClient();
    await expect(client.request('/x')).rejects.toMatchObject({
      status: 422,
      code: 'LIMIT',
      message: 'Too big',
    });
  });
  it('normalizes network failure and abort', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('offline');
      }),
    );
    await expect(new ApiClient().request('/x')).rejects.toMatchObject({ code: 'NETWORK' });
    expect(toApiError(new DOMException('x', 'AbortError')).code).toBe('ABORTED');
    expect(toApiError(new ApiError(400, 'E', 'm')).code).toBe('E');
  });
  it('refreshes once on 401 and retries with the new token', async () => {
    const seen: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init: RequestInit) => {
        seen.push(`${url} ${(init.headers as Record<string, string>).Authorization ?? ''}`);
        if (url.endsWith('/api/v1/auth/refresh')) return jsonResponse(200, { ...auth, accessToken: 'new' });
        return seen.length === 1 ? jsonResponse(401, {}) : jsonResponse(200, { ok: true });
      }),
    );
    const onAuth = vi.fn();
    const client = new ApiClient();
    client.bindSession(auth, onAuth);
    await expect(client.request<{ ok: boolean }>('/api/v1/wallet/balance')).resolves.toEqual({ ok: true });
    expect(onAuth).toHaveBeenCalledWith(expect.objectContaining({ accessToken: 'new' }));
    expect(seen[2]).toContain('Bearer new');
  });
  it('clears session when refresh fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        url.endsWith('/refresh')
          ? jsonResponse(401, {})
          : jsonResponse(401, { code: 'UNAUTHORIZED', message: 'no' }),
      ),
    );
    const onAuth = vi.fn();
    const client = new ApiClient();
    client.bindSession(auth, onAuth);
    await expect(client.request('/x')).rejects.toBeInstanceOf(ApiError);
    expect(onAuth).toHaveBeenCalledWith(null);
  });
});
