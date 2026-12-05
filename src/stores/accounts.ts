import { create } from "zustand";
import { invoke } from "@tauri-apps/api/core";
import {
  accountCompositeKey,
  type Account,
  type AppVaultData,
  type IdpType,
} from "@/types/account";
import { useSettingsStore } from "./settings";

interface AccountsState {
  accounts: Account[];
  activeAccountId: string | null;
  loading: boolean;
  error: string | null;

  loadVault: () => Promise<void>;
  saveVault: () => Promise<void>;
  upsertAccount: (account: Account) => Promise<void>;
  removeAccount: (id: string) => Promise<void>;
  setActiveAccount: (id: string | null) => Promise<void>;
  refreshAccountUsage: (id: string) => Promise<void>;
  refreshAllAccounts: () => Promise<void>;
}

export const useAccountsStore = create<AccountsState>((set, get) => ({
  accounts: [],
  activeAccountId: null,
  loading: false,
  error: null,

  loadVault: async () => {
    set({ loading: true, error: null });
    try {
      const vault = await invoke<AppVaultData>("load_vault");
      set({
        accounts: vault.accounts || [],
        activeAccountId: vault.activeAccountId || null,
        loading: false,
      });
    } catch (err) {
      set({
        loading: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  },

  saveVault: async () => {
    const { accounts, activeAccountId } = get();
    const { language, theme, accentColor } = useSettingsStore.getState();
    const vault: AppVaultData = {
      version: 1,
      accounts,
      activeAccountId,
      settings: {
        language,
        theme,
        accentColor,
        autoRefreshEnabled: true,
        autoRefreshIntervalSec: 300,
        autoSwitchEnabled: false,
        autoSwitchThreshold: 5,
        proxyEnabled: false,
        proxyPort: 8787,
      },
    };
    await invoke("save_vault", { data: vault });
  },

  upsertAccount: async (account) => {
    const current = get().accounts;
    const key = accountCompositeKey(account.email, account.idp);
    const idx = current.findIndex(
      (a) =>
        a.id === account.id ||
        (account.email && accountCompositeKey(a.email, a.idp) === key)
    );

    const next = [...current];
    if (idx >= 0) {
      next[idx] = { ...account, id: current[idx].id };
    } else {
      next.push(account);
    }
    set({ accounts: next });
    await get().saveVault();
  },

  removeAccount: async (id) => {
    const next = get().accounts.filter((a) => a.id !== id);
    const activeAccountId = get().activeAccountId === id ? null : get().activeAccountId;
    set({ accounts: next, activeAccountId });
    await get().saveVault();
  },

  setActiveAccount: async (id) => {
    set({ activeAccountId: id });
    await get().saveVault();
  },

  refreshAccountUsage: async (id) => {
    const target = get().accounts.find((a) => a.id === id);
    if (!target) return;
    try {
      const updated = await invoke<Account>("check_account_usage", { account: target });
      await get().upsertAccount(updated);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const next = get().accounts.map((a) =>
        a.id === id ? { ...a, status: "error" as const, lastError: msg } : a
      );
      set({ accounts: next });
      await get().saveVault();
    }
  },

  refreshAllAccounts: async () => {
    const list = get().accounts;
    for (const acc of list) {
      await get().refreshAccountUsage(acc.id);
    }
  },
}));

export function hasProviderSlot(accounts: Account[], email: string, idp: IdpType): boolean {
  const key = accountCompositeKey(email, idp);
  return accounts.some((a) => accountCompositeKey(a.email, a.idp) === key);
}
