import { describe, expect, it } from "vitest";
import { accountCompositeKey, groupAccountsByEmail, type Account } from "./account";

function makeAccount(id: string, email: string, idp: Account["idp"], current: number, limit: number): Account {
  return {
    id,
    email,
    idp,
    status: "active",
    credentials: {
      accessToken: "tok",
      refreshToken: "rt",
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

describe("Multi-IdP (email, idp) veri modeli", () => {
  it("aynı e-posta için farklı IdP'lerde farklı bileşik anahtar üretir", () => {
    const k1 = accountCompositeKey("Test@Gmail.com ", "Google");
    const k2 = accountCompositeKey("test@gmail.com", "BuilderId");
    const k3 = accountCompositeKey("test@gmail.com", "Github");

    expect(k1).toBe("test@gmail.com::Google");
    expect(k2).toBe("test@gmail.com::BuilderId");
    expect(k3).toBe("test@gmail.com::Github");
    expect(new Set([k1, k2, k3]).size).toBe(3);
  });

  it("tek e-posta altındaki 3 slotu tek matris grubunda toplar ve kalan krediyi hesaplar", () => {
    const accounts: Account[] = [
      makeAccount("1", "ornek@gmail.com", "Google", 10, 50),
      makeAccount("2", "ornek@gmail.com", "BuilderId", 5, 50),
      makeAccount("3", "ornek@gmail.com", "Github", 20, 50),
    ];

    const groups = groupAccountsByEmail(accounts);
    expect(groups).toHaveLength(1);
    expect(groups[0].slots.Google?.id).toBe("1");
    expect(groups[0].slots.BuilderId?.id).toBe("2");
    expect(groups[0].slots.Github?.id).toBe("3");
    expect(groups[0].totalRemainingCredits).toBe(115); // 40 + 45 + 30
    expect(groups[0].totalLimitCredits).toBe(150);
  });
});
