'use client';

import {
  type AuthenticatedUserDto,
  AuthPortal,
  type AuthTokenResponse,
  EMPLOYEE_ROLE_CODES,
  RoleCode,
} from '@scenovix/shared';
import { usePathname } from 'next/navigation';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { apiRequest, readCookie } from '@/lib/api-client';

interface AuthContextValue {
  user: AuthenticatedUserDto | null;
  accessToken: string | null;
  isAuthenticated: boolean;
  isRestoring: boolean;
  setSession: (authResponse: AuthTokenResponse) => void;
  clearSession: () => void;
  refreshSession: (portal?: AuthPortal) => Promise<AuthTokenResponse | null>;
  logout: (portal?: AuthPortal) => Promise<void>;
  logoutAll: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function inferPortalFromPathname(pathname: string | null): AuthPortal {
  if (!pathname) {
    return AuthPortal.Customer;
  }
  if (pathname.startsWith('/admin')) {
    return AuthPortal.Admin;
  }
  if (pathname.startsWith('/employee') || pathname.startsWith('/pos')) {
    return AuthPortal.Employee;
  }
  return AuthPortal.Customer;
}

function getPortalEndpointPrefix(portal: AuthPortal): string {
  switch (portal) {
    case AuthPortal.Admin:
      return '/auth/admin';
    case AuthPortal.Employee:
      return '/auth/employee';
    default:
      return '/auth/customer';
  }
}

export function getDefaultRouteForUser(user: AuthenticatedUserDto): string {
  if (user.roles.includes(RoleCode.SuperAdmin)) {
    return '/admin';
  }
  if (user.roles.some((r) => EMPLOYEE_ROLE_CODES.includes(r))) {
    return '/pos/dashboard';
  }
  return '/account';
}

export function getLoginRouteForPortal(portal: AuthPortal): string {
  switch (portal) {
    case AuthPortal.Admin:
      return '/admin/login';
    case AuthPortal.Employee:
      return '/employee/login';
    default:
      return '/login';
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [user, setUser] = useState<AuthenticatedUserDto | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [csrfToken, setCsrfToken] = useState<string | null>(null);
  const [isRestoring, setIsRestoring] = useState<boolean>(true);
  const hasAttemptedInitialRestore = useRef(false);
  const restoreCompletedRef = useRef(false);

  const setSession = useCallback((authResponse: AuthTokenResponse) => {
    setAccessToken(authResponse.accessToken);
    setCsrfToken(authResponse.csrfToken);
    setUser(authResponse.user);
  }, []);

  const clearSession = useCallback(() => {
    setAccessToken(null);
    setCsrfToken(null);
    setUser(null);
  }, []);

  const refreshSession = useCallback(
    async (portal?: AuthPortal): Promise<AuthTokenResponse | null> => {
      const targetPortal = portal ?? user?.portal ?? inferPortalFromPathname(pathname);
      const prefix = getPortalEndpointPrefix(targetPortal);

      try {
        const result = await apiRequest<AuthTokenResponse>(`${prefix}/refresh`, {
          method: 'POST',
          csrfToken,
        });
        setSession(result);
        return result;
      } catch {
        clearSession();
        return null;
      }
    },
    [clearSession, csrfToken, pathname, setSession, user?.portal],
  );

  const logout = useCallback(
    async (portal?: AuthPortal) => {
      const targetPortal = portal ?? user?.portal ?? inferPortalFromPathname(pathname);
      const prefix = getPortalEndpointPrefix(targetPortal);
      try {
        await apiRequest(`${prefix}/logout`, {
          method: 'POST',
          accessToken,
          csrfToken,
        });
      } finally {
        clearSession();
      }
    },
    [accessToken, clearSession, csrfToken, pathname, user?.portal],
  );

  const logoutAll = useCallback(async () => {
    try {
      await apiRequest('/auth/logout-all', {
        method: 'POST',
        accessToken,
        csrfToken,
      });
    } finally {
      clearSession();
    }
  }, [accessToken, clearSession, csrfToken]);

  useEffect(() => {
    if (hasAttemptedInitialRestore.current) {
      return;
    }
    hasAttemptedInitialRestore.current = true;

    let cancelled = false;
    const csrfCookie = readCookie('scenovix_csrf_token');
    const inferredPortal = inferPortalFromPathname(pathname);
    const prefix = getPortalEndpointPrefix(inferredPortal);

    async function restoreInitialSession() {
      if (!csrfCookie) {
        if (!cancelled) {
          setIsRestoring(false);
        }
        return;
      }

      try {
        const result = await apiRequest<AuthTokenResponse>(`${prefix}/refresh`, {
          method: 'POST',
          csrfToken: csrfCookie,
        });
        if (!cancelled) {
          setAccessToken(result.accessToken);
          setCsrfToken(result.csrfToken);
          setUser(result.user);
        }
      } catch {
        if (!cancelled) {
          setAccessToken(null);
          setCsrfToken(null);
          setUser(null);
        }
      } finally {
        if (!cancelled) {
          restoreCompletedRef.current = true;
          setIsRestoring(false);
        }
      }
    }

    void restoreInitialSession();

    return () => {
      cancelled = true;
      if (!restoreCompletedRef.current) {
        hasAttemptedInitialRestore.current = false;
      }
    };
  }, [pathname]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      accessToken,
      isAuthenticated: Boolean(user && accessToken),
      isRestoring,
      setSession,
      clearSession,
      refreshSession,
      logout,
      logoutAll,
    }),
    [accessToken, clearSession, isRestoring, logout, logoutAll, refreshSession, setSession, user],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider.');
  }
  return ctx;
}
