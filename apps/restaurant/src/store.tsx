import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { LoginPayload, Role, User } from '@resto-qr/types';
import { useTranslation } from '@resto-qr/i18n';
import { api } from './api';

/** Rôles autorisés sur ce terminal (le client et l'admin plateforme n'y ont pas accès). */
export type StaffRole = Exclude<Role, 'client' | 'platform_admin'>;

interface Auth {
  user: User | null;
  role: StaffRole | null;
  restaurantId: string | null;
  loading: boolean;
  error: string;
  login: (credentials: LoginPayload) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<Auth | null>(null);

function isStaffRole(role: Role): role is StaffRole {
  return role === 'server' || role === 'kitchen' || role === 'manager';
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api
      .getCurrentUser()
      .then(async (current) => {
        if (!active) return;
        if (current && !isStaffRole(current.role)) {
          await api.logout();
          setError(t('auth.forbidden'));
          return;
        }
        setUser(current ?? null);
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : t('common.error'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [t]);

  const value = useMemo<Auth>(
    () => ({
      user,
      role: user && isStaffRole(user.role) ? user.role : null,
      restaurantId: user?.restaurantId ?? null,
      loading,
      error,
      login: async (credentials) => {
        setError('');
        const session = await api.login(credentials);
        if (!isStaffRole(session.user.role) || !session.user.restaurantId) {
          await api.logout();
          throw new Error(t('auth.forbidden'));
        }
        setUser(session.user);
      },
      logout: async () => {
        try {
          await api.logout();
        } catch (reason) {
          setError(reason instanceof Error ? reason.message : t('common.error'));
        } finally {
          setUser(null);
        }
      },
    }),
    [error, loading, t, user]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): Auth {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth doit être utilisé dans <AuthProvider>');
  return ctx;
}
