import { describe, expect, it } from "vitest";
import { en } from "./locales/en";
import { tr } from "./locales/tr";

describe("i18n dil dosyaları", () => {
  it("tr ve en anahtar yapıları birebir eşleşir", () => {
    expect(Object.keys(tr)).toEqual(Object.keys(en));
    for (const section of Object.keys(tr) as Array<keyof typeof tr>) {
      expect(Object.keys(tr[section])).toEqual(Object.keys(en[section]));
    }
  });

  it("3 sağlayıcı (Google, BuilderId, Github) çevirileri eksiksizdir", () => {
    expect(tr.providers.Google).toContain("Google");
    expect(tr.providers.BuilderId).toContain("Amazon");
    expect(tr.providers.Github).toContain("GitHub");
  });
});
