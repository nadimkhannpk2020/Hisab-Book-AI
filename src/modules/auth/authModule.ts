import { AppSettings } from '../../types/expense';
import { hashPin } from '../../utils/formatters';

export type AuthProviderType = 'local_pin' | 'supabase_auth';

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  provider: AuthProviderType;
}

export interface AuthSession {
  authenticated: boolean;
  lockedByPin: boolean;
  user: AuthUser | null;
  accessToken: string | null;
}

/**
 * Extensible Auth provider contract so future Supabase Auth (Email, Google OAuth,
 * Phone OTP) can plug directly into HISABBOOK AI without changing UI consumers.
 */
export interface AuthAdapter {
  readonly provider: AuthProviderType;
  getSession(settings: AppSettings): AuthSession;
  verifyPin(pin: string, expectedHash: string): Promise<boolean>;
  createPinHash(pin: string): Promise<string>;
}

export class LocalPinAuthAdapter implements AuthAdapter {
  readonly provider = 'local_pin' as const;

  getSession(settings: AppSettings): AuthSession {
    return {
      authenticated: true,
      lockedByPin: Boolean(settings.pinHash),
      user: {
        id: 'local-owner',
        email: settings.profileEmail || '',
        displayName: settings.profileName || 'Household Admin',
        provider: 'local_pin',
      },
      accessToken: null,
    };
  }

  async verifyPin(pin: string, expectedHash: string): Promise<boolean> {
    if (!expectedHash) return true;
    const candidate = await hashPin(pin);
    return candidate === expectedHash;
  }

  async createPinHash(pin: string): Promise<string> {
    if (!/^\d{4}$/.test(pin)) {
      throw new Error('PIN must be exactly 4 digits.');
    }
    return hashPin(pin);
  }
}

export const authModule: AuthAdapter = new LocalPinAuthAdapter();
