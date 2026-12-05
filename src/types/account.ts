export type IdpType = "Google" | "Github" | "BuilderId" | "AWSIdC";

export type AccountStatus = "active" | "exhausted" | "expired" | "banned" | "error";

export type SubscriptionType = "FREE" | "PRO" | "PRO_PLUS" | "ENTERPRISE";

export interface AccountCredentials {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  clientId?: string;
  clientSecret?: string;
  region?: string;
  startUrl?: string;
  authMethod: "social" | "IdC";
  provider: IdpType;
  profileArn?: string;
}

export interface AccountUsage {
  current: number;
  limit: number;
  percentUsed: number;
  baseCurrent?: number;
  baseLimit?: number;
  freeTrialCurrent?: number;
  freeTrialLimit?: number;
  nextResetDate?: string;
  lastUpdated: number;
}

export interface AccountSubscription {
  subscriptionType: SubscriptionType;
  title?: string;
  daysRemaining?: number;
  expiresAt?: number;
}

export interface Account {
  id: string;
  email: string;
  idp: IdpType;
  userId?: string;
  status: AccountStatus;
  credentials: AccountCredentials;
  usage?: AccountUsage;
  subscription?: AccountSubscription;
  machineId?: string;
  groupId?: string;
  tags: string[];
  lastError?: string;
  createdAt: number;
  updatedAt: number;
}

export interface AppSettings {
  language: "tr" | "en";
  theme: "dark" | "light";
  accentColor: string;
  autoRefreshEnabled: boolean;
  autoRefreshIntervalSec: number;
  autoSwitchEnabled: boolean;
  autoSwitchThreshold: number;
  proxyEnabled: boolean;
  proxyPort: number;
}

export interface AppVaultData {
  version: number;
  accounts: Account[];
  activeAccountId: string | null;
  settings: AppSettings;
}

export interface EmailMatrixGroup {
  email: string;
  slots: Partial<Record<IdpType, Account>>;
  totalRemainingCredits: number;
  totalLimitCredits: number;
}

/**
 * Tek bir e-postanın farklı IdP'ler (Google, Github, BuilderId, AWSIdC) ile
 * ayrı hesaplar olarak tutulmasını sağlayan benzersiz bileşik anahtar.
 */
export function accountCompositeKey(email: string, idp: IdpType): string {
  return `${email.trim().toLowerCase()}::${idp}`;
}

export function groupAccountsByEmail(accounts: Account[]): EmailMatrixGroup[] {
  const map = new Map<string, EmailMatrixGroup>();

  for (const acc of accounts) {
    const normalizedEmail = acc.email.trim().toLowerCase() || acc.id;
    let group = map.get(normalizedEmail);
    if (!group) {
      group = {
        email: acc.email || normalizedEmail,
        slots: {},
        totalRemainingCredits: 0,
        totalLimitCredits: 0,
      };
      map.set(normalizedEmail, group);
    }
    group.slots[acc.idp] = acc;
    if (acc.usage) {
      const remaining = Math.max(0, acc.usage.limit - acc.usage.current);
      group.totalRemainingCredits += remaining;
      group.totalLimitCredits += acc.usage.limit;
    }
  }

  return Array.from(map.values());
}
