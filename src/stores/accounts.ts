import { create } from "zustand";
import { invoke } from "@tauri-apps/api/core";
import {
  accountCompositeKey,
  type Account,
  type AppVaultData,
  type IdpType,
} from "@/types/account";
import { useSettingsStore } from "./settings";

export interface AppLogEntry {
  id: string;
  time: number;
  level: "info" | "warn" | "error";
  message: string;
}

interface SwitchResult {
  success: boolean;
  tokenPath: string;
  kiroRunning: boolean;
  cliSynced: boolean;
  updatedAccount: Account;
  message: string;
}

interface AccountsState {
  accounts: Account[];
  activeAccountId: string | null;
  autoSwitchEnabled: boolean;
  autoSwitchThreshold: number;
  lastSwitchNotice: string | null;
  logs: AppLogEntry[];
  loading: boolean;
  refreshingAll: boolean;
  error: string | null;

  addLog: (level: AppLogEntry["level"], message: string) => void;
  clearLogs: () => void;
  setAutoSwitch: (enabled: boolean, threshold?: number) => Promise<void>;
  loadVault: () => Promise<void>;
  saveVault: () => Promise<void>;
  upsertAccount: (account: Account) => Promise<void>;
  removeAccount: (id: string) => Promise<void>;
  setActiveAccount: (id: string | null) => Promise<void>;
  switchToKiroIde: (id: string) => Promise<SwitchResult | null>;
  rollbackKiroIde: () => Promise<string | null>;
  importFromKiroIde: () => Promise<Account>;
  checkAutoSwitch: () => Promise<void>;
  refreshAccountUsage: (id: string) => Promise<void>;
  refreshAllAccounts: () => Promise<void>;
}

export const useAccountsStore = create<AccountsState>((set, get) => ({
  accounts: [],
  activeAccountId: null,
  autoSwitchEnabled: false,
  autoSwitchThreshold: 5,
  lastSwitchNotice: null,
  logs: [],
  loading: false,
  refreshingAll: false,
  error: null,

  addLog: (level, message) =>
    set((s) => ({
      logs: [
        { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, time: Date.now(), level, message },
        ...s.logs.slice(0, 199),
      ],
    })),

  clearLogs: () => set({ logs: [] }),

  setAutoSwitch: async (enabled, threshold) => {
    set((s) => ({
      autoSwitchEnabled: enabled,
      autoSwitchThreshold: threshold ?? s.autoSwitchThreshold,
    }));
    await get().saveVault();
  },

  loadVault: async () => {
    set({ loading: true, error: null });
    try {
      const vault = await invoke<AppVaultData>("load_vault");
      set({
        accounts: vault.accounts || [],
        activeAccountId: vault.activeAccountId || null,
        autoSwitchEnabled: vault.settings?.autoSwitchEnabled ?? false,
        autoSwitchThreshold: vault.settings?.autoSwitchThreshold ?? 5,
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
    const { accounts, activeAccountId, autoSwitchEnabled, autoSwitchThreshold } = get();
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
        autoSwitchEnabled,
        autoSwitchThreshold,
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

  switchToKiroIde: async (id) => {
    const target = get().accounts.find((a) => a.id === id);
    if (!target) return null;
    try {
      const res = await invoke<SwitchResult>("switch_to_kiro_ide", {
        account: target,
        syncCli: true,
      });
      await get().upsertAccount(res.updatedAccount);
      set({
        activeAccountId: res.updatedAccount.id,
        lastSwitchNotice: res.message,
      });
      await get().saveVault();
      get().addLog(
        res.kiroRunning ? "warn" : "info",
        `[Switch] ${res.updatedAccount.email} (${res.updatedAccount.idp}) → ${res.message}`
      );
      return res;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      get().addLog("error", `[Switch] Hata: ${msg}`);
      set({ lastSwitchNotice: msg });
      return null;
    }
  },

  rollbackKiroIde: async () => {
    try {
      const msg = await invoke<string>("rollback_kiro_ide");
      set({ lastSwitchNotice: msg });
      get().addLog("info", `[Rollback] ${msg}`);
      return msg;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      set({ lastSwitchNotice: msg });
      get().addLog("error", `[Rollback] ${msg}`);
      return null;
    }
  },

  importFromKiroIde: async () => {
    const imported = await invoke<Account>("import_from_kiro_ide");
    await get().upsertAccount(imported);
    get().addLog(
      "info",
      `[Import] Kiro IDE'den aktarıldı: ${imported.email || imported.id} (${imported.idp})`
    );
    return imported;
  },

  checkAutoSwitch: async () => {
    const { autoSwitchEnabled, autoSwitchThreshold, activeAccountId, accounts } = get();
    if (!autoSwitchEnabled || !activeAccountId) return;

    const current = accounts.find((a) => a.id === activeAccountId);
    if (!current) return;

    const remaining = current.usage
      ? Math.max(0, current.usage.limit - current.usage.current)
      : 0;
    const needsSwitch =
      current.status === "exhausted" ||
      current.status === "banned" ||
      (current.usage && remaining <= autoSwitchThreshold);

    if (!needsSwitch) return;

    const candidates = accounts
      .filter((a) => a.id !== current.id && a.status === "active")
      .sort((a, b) => {
        const remA = a.usage ? a.usage.limit - a.usage.current : 0;
        const remB = b.usage ? b.usage.limit - b.usage.current : 0;
        return remB - remA;
      });

    if (candidates.length > 0) {
      get().addLog(
        "warn",
        `[Auto-Switch] ${current.email} (${current.idp}) kotası düşük (${remaining.toFixed(1)}). ${candidates[0].email} (${candidates[0].idp}) hesabına geçiliyor.`
      );
      await get().switchToKiroIde(candidates[0].id);
    }
  },

  refreshAccountUsage: async (id) => {
    const target = get().accounts.find((a) => a.id === id);
    if (!target) return;
    try {
      const updated = await invoke<Account>("check_account_usage", { account: target });
      await get().upsertAccount(updated);
      get().addLog("info", `[Usage] ${updated.email} (${updated.idp}) güncellendi.`);
      await get().checkAutoSwitch();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const next = get().accounts.map((a) =>
        a.id === id ? { ...a, status: "error" as const, lastError: msg } : a
      );
      set({ accounts: next });
      await get().saveVault();
      get().addLog("error", `[Usage] ${target.email} (${target.idp}) hata: ${msg}`);
    }
  },

  refreshAllAccounts: async () => {
    const list = get().accounts;
    if (get().refreshingAll || list.length === 0) return;
    set({ refreshingAll: true });
    try {
      await Promise.allSettled(list.map((acc) => get().refreshAccountUsage(acc.id)));
    } finally {
      set({ refreshingAll: false });
    }
  },
}));

export function hasProviderSlot(accounts: Account[], email: string, idp: IdpType): boolean {
  const key = accountCompositeKey(email, idp);
  return accounts.some((a) => accountCompositeKey(a.email, a.idp) === key);
}
