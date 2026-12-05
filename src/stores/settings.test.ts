import { describe, expect, it } from "vitest";
import { ACCENT_PRESETS, useSettingsStore } from "./settings";

describe("useSettingsStore", () => {
  it("dil, tema ve vurgu rengi ayarlarını günceller", () => {
    const store = useSettingsStore.getState();
    store.setLanguage("en");
    store.setTheme("light");
    store.setAccentColor("emerald");

    const updated = useSettingsStore.getState();
    expect(updated.language).toBe("en");
    expect(updated.theme).toBe("light");
    expect(updated.accentColor).toBe("emerald");
    expect(ACCENT_PRESETS.emerald.primary).toBe("#10b981");
  });
});
