import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { NavCounts, OrganizationSettings, PublicUser } from '../types';
import { apiFetch, refreshAccessToken, setAccessToken } from '../lib/api';

interface AuthContextValue {
  user: PublicUser | null;
  settings: OrganizationSettings | null;
  navCounts: NavCounts;
  needsSetup: boolean;
  initializing: boolean;
  isOnline: boolean;
  orgName: string;
  login: (email: string, password: string) => Promise<PublicUser>;
  setup: (payload: {
    orgName: string;
    timezone: string;
    adminName: string;
    adminEmail: string;
    adminPassword: string;
    officeName: string;
    officeAddress: string;
    latitude: number;
    longitude: number;
    radiusMeters: number;
  }) => Promise<PublicUser>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
  updateNavCounts: (counts: NavCounts) => void;
  setSettings: (s: OrganizationSettings) => void;
  setUser: (u: PublicUser) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const defaultNavCounts: NavCounts = {
  pendingLeaves: 0,
  pendingCorrections: 0,
  pendingOffsites: 0,
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [settings, setSettings] = useState<OrganizationSettings | null>(null);
  const [navCounts, setNavCounts] = useState<NavCounts>(defaultNavCounts);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [orgName, setOrgName] = useState('SapaHadir');
  const [initializing, setInitializing] = useState(true);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const data = await apiFetch<{
        user: PublicUser;
        settings: OrganizationSettings;
        navCounts: NavCounts;
      }>('/api/me');
      setUser(data.user);
      setSettings(data.settings);
      setOrgName(data.settings.orgName);
      setNavCounts(data.navCounts);
    } catch {
      setUser(null);
      setAccessToken(null);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const status = await apiFetch<{ needsSetup: boolean; orgName: string }>(
          '/api/auth/status',
          {},
          false
        );
        if (!active) return;
        setNeedsSetup(status.needsSetup);
        setOrgName(status.orgName || 'SapaHadir');

        if (!status.needsSetup) {
          const token = await refreshAccessToken();
          if (token && active) {
            await refreshSession();
          }
        }
      } catch {
        // Offline or initial server boot
      } finally {
        if (active) setInitializing(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [refreshSession]);

  const login = useCallback(async (email: string, password: string): Promise<PublicUser> => {
    const res = await apiFetch<{
      accessToken: string;
      user: PublicUser;
      settings: OrganizationSettings;
      navCounts: NavCounts;
    }>(
      '/api/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      },
      false
    );
    setAccessToken(res.accessToken);
    setUser(res.user);
    setSettings(res.settings);
    setOrgName(res.settings.orgName);
    setNavCounts(res.navCounts);
    setNeedsSetup(false);
    return res.user;
  }, []);

  const setup = useCallback(
    async (payload: {
      orgName: string;
      timezone: string;
      adminName: string;
      adminEmail: string;
      adminPassword: string;
      officeName: string;
      officeAddress: string;
      latitude: number;
      longitude: number;
      radiusMeters: number;
    }): Promise<PublicUser> => {
      const res = await apiFetch<{
        accessToken: string;
        user: PublicUser;
        settings: OrganizationSettings;
        navCounts: NavCounts;
      }>(
        '/api/auth/setup',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        },
        false
      );
      setAccessToken(res.accessToken);
      setUser(res.user);
      setSettings(res.settings);
      setOrgName(res.settings.orgName);
      setNavCounts(res.navCounts);
      setNeedsSetup(false);
      return res.user;
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' }, false);
    } catch {
      // Ignore network error during logout
    }
    setAccessToken(null);
    setUser(null);
    setNavCounts(defaultNavCounts);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        settings,
        navCounts,
        needsSetup,
        initializing,
        isOnline,
        orgName,
        login,
        setup,
        logout,
        refreshSession,
        updateNavCounts: setNavCounts,
        setSettings,
        setUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth harus digunakan di dalam AuthProvider.');
  return ctx;
}
