import { useCallback, useEffect, useState } from 'react';
import { apiClient, loadAuth, saveAuth } from '../api/client';
import type { AuthState } from '../types/domain';

/** Owns session state, persistence, and binding the API client to it. */
export function useAuth() {
  const [auth, setAuth] = useState<AuthState | null>(() => loadAuth());
  const updateAuth = useCallback((next: AuthState | null) => {
    saveAuth(next);
    setAuth(next);
  }, []);
  useEffect(() => {
    apiClient.bindSession(auth, updateAuth);
  }, [auth, updateAuth]);
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [auth?.email, auth?.role]);
  return { auth, updateAuth };
}
