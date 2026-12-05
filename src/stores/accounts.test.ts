import { beforeEach, describe, expect, it, vi } from "vitest";
import { invoke } from "@tauri-apps/api/core";
import { useAccountsStore } from "./accounts";
import type { Account } from "@/types/account";

vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(),
}));

const mockedInvoke = vi.mocked(invoke);

function makeAccount(
  id: string,
  email: string,
  idp: Account["idp"],
  current: number,
  limit: number,
  status: Account["status"] = "active"
): Account {
  return {
    id,
    email,
    idp,
    status,
    credentials: {
      accessToken: `tok-${id}`,
      refreshToken: `rt-${id}`,
      expiresAt: Date.now() + 3600_000,
      authMethod: idp === "BuilderId" || idp === "AWSIdC" ? "IdC" : "social",
      provider: idp,
    },
    usage: {
      current,
      limit,
      percentUsed: limit > 0 ? (current / limit) * 100 : 0,
      lastUpdated: Date.now(),
    },
    tags: [],
    createdAt: 0,
    updatedAt: 0,
  };
}

describe("useAccountsStore (Tauri IPC entegrasyonu)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAccountsStore.setState({
      accounts: [],
      activeAccountId: null,
      autoSwitchEnabled: false,
      autoSwitchThreshold: 5,
      lastSwitchNotice: null,
      logs: [],
      loading: false,
      error: null,
    });
    mockedInvoke.mockResolvedValue(undefined);
  });

  it("aynı e-posta ile 3 farklı sağlayıcıyı ayrı hesap olarak saklar", async () => {
    const store = useAccountsStore.getState();
    await store.upsertAccount(makeAccount("1", "ali@gmail.com", "Google", 0, 50));
    await store.upsertAccount(makeAccount("2", "ali@gmail.com", "BuilderId", 0, 50));
    await store.upsertAccount(makeAccount("3", "ali@gmail.com", "Github", 0, 50));

    expect(useAccountsStore.getState().accounts).toHaveLength(3);

    // Aynı (email, idp) tekrar eklenirse yeni kayıt açmaz, günceller
    await store.upsertAccount(makeAccount("99", "ALI@gmail.com", "Google", 10, 50));
    const list = useAccountsStore.getState().accounts;
    expect(list).toHaveLength(3);
    expect(list.find((a) => a.idp === "Google")?.usage?.current).toBe(10);
  });

  it("autoSwitchEnabled açıkken kota eşiğin altına inince sıradaki en yüksek kredili hesaba geçer", async () => {
    const low = makeAccount("1", "ali@gmail.com", "Google", 48, 50); // kalan 2 <= 5
    const high = makeAccount("2", "ali@gmail.com", "Github", 5, 50); // kalan 45

    useAccountsStore.setState({
      accounts: [low, high],
      activeAccountId: "1",
      autoSwitchEnabled: true,
      autoSwitchThreshold: 5,
    });

    mockedInvoke.mockImplementation(async (cmd) => {
      if (cmd === "switch_to_kiro_ide") {
        return {
          success: true,
          tokenPath: "C:\\Users\\test\\.aws\\sso\\cache\\kiro-auth-token.json",
          kiroRunning: false,
          cliSynced: false,
          updatedAccount: high,
          message: "Hesap aktarıldı",
        };
      }
      return undefined;
    });

    await useAccountsStore.getState().checkAutoSwitch();

    expect(mockedInvoke).toHaveBeenCalledWith("switch_to_kiro_ide", {
      account: high,
      syncCli: true,
    });
    expect(useAccountsStore.getState().activeAccountId).toBe("2");
  });
});
