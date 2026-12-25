'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  apiFetch,
  getStoredAccessToken,
  setStoredAccessToken,
  UserSummary,
} from '@/lib/api';

interface AuthContextValue {
  user: UserSummary | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: {
    email: string;
    password: string;
    fullName: string;
    role?: string;
    viewerTier?: string;
    companyName?: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
  devSwitch: (payload: { email?: string; role?: string; viewerTier?: string }) => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserSummary | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshProfile = useCallback(async () => {
    const token = getStoredAccessToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const me = await apiFetch<UserSummary>('/auth/me');
      setUser(me);
    } catch {
      try {
        const refreshed = await apiFetch<{ accessToken: string; user: UserSummary }>(
          '/auth/refresh',
          { method: 'POST', token: null },
        );
        setStoredAccessToken(refreshed.accessToken);
        const me = await apiFetch<UserSummary>('/auth/me', { token: refreshed.accessToken });
        setUser(me);
      } catch {
        setStoredAccessToken(null);
        setUser(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshProfile();
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'pak_ott_access_token') {
        void refreshProfile();
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [refreshProfile]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await apiFetch<{ accessToken: string; user: UserSummary }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
      token: null,
    });
    setStoredAccessToken(res.accessToken);
    const me = await apiFetch<UserSummary>('/auth/me', { token: res.accessToken });
    setUser(me);
  }, []);

  const register = useCallback(
    async (payload: {
      email: string;
      password: string;
      fullName: string;
      role?: string;
      viewerTier?: string;
      companyName?: string;
    }) => {
      const res = await apiFetch<{ accessToken: string; user: UserSummary }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
        token: null,
      });
      setStoredAccessToken(res.accessToken);
      const me = await apiFetch<UserSummary>('/auth/me', { token: res.accessToken });
      setUser(me);
    },
    [],
  );

  const logout = useCallback(async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setStoredAccessToken(null);
    setUser(null);
  }, []);

  const devSwitch = useCallback(
    async (payload: { email?: string; role?: string; viewerTier?: string }) => {
      const res = await apiFetch<{ accessToken: string; user: UserSummary }>('/auth/dev-switch', {
        method: 'POST',
        body: JSON.stringify(payload),
        token: null,
      });
      setStoredAccessToken(res.accessToken);
      const me = await apiFetch<UserSummary>('/auth/me', { token: res.accessToken });
      setUser(me);
    },
    [],
  );

  return (
    <AuthContext.Provider
      value={{ user, loading, login, register, logout, devSwitch, refreshProfile }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
