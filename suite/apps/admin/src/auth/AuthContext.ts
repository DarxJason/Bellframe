import { createContext, useContext } from 'react';
import type { AdminRoleName } from '../domain/model';

export type AdminIdentity = {
  id: string;
  email: string;
  role: AdminRoleName;
  isDemo: boolean;
};

export type AuthStatus =
  | 'checking'
  | 'signed-out'
  | 'wrong-domain'
  | 'forbidden'
  | 'authorized'
  | 'demo'
  | 'misconfigured'
  | 'error';

export type AuthContextValue = {
  status: AuthStatus;
  identity: AdminIdentity | null;
  message: string | null;
  signIn(): Promise<void>;
  signOut(): Promise<void>;
  retry(): Promise<void>;
};

export const AuthContext = createContext<AuthContextValue | null>(null);

export const useAuth = (): AuthContextValue => {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider.');
  return value;
};
