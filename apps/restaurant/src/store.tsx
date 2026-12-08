import { createContext, useContext, useState, type ReactNode } from 'react';
import type { Role } from '@resto-qr/types';

/** Rôles autorisés sur ce terminal (le client et l'admin plateforme n'y ont pas accès). */
export type StaffRole = Exclude<Role, 'client' | 'platform_admin'>;

interface Auth {
  role: StaffRole | null;
  login: (r: StaffRole) => void;
  logout: () => void;
}

const AuthContext = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [role, setRole] = useState<StaffRole | null>(null);

  return (
    <AuthContext.Provider
      value={{ role, login: setRole, logout: () => setRole(null) }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): Auth {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth doit être utilisé dans <AuthProvider>');
  return ctx;
}
