import { create } from "zustand";
import type { Language } from "@/i18n";

export const ACCENT_PRESETS = {
  indigo: { label: "Indigo", primary: "#6366f1", glow: "rgba(99, 102, 241, 0.28)" },
  emerald: { label: "Emerald", primary: "#10b981", glow: "rgba(16, 185, 129, 0.28)" },
  cyan: { label: "Cyan", primary: "#06b6d4", glow: "rgba(6, 182, 212, 0.28)" },
  violet: { label: "Violet", primary: "#8b5cf6", glow: "rgba(139, 92, 246, 0.28)" },
  rose: { label: "Rose", primary: "#f43f5e", glow: "rgba(244, 63, 94, 0.28)" },
  amber: { label: "Amber", primary: "#f59e0b", glow: "rgba(245, 158, 11, 0.28)" },
} as const;

export type AccentColorKey = keyof typeof ACCENT_PRESETS;

interface SettingsState {
  language: Language;
  theme: "dark" | "light";
  accentColor: AccentColorKey;
  setLanguage: (language: Language) => void;
  setTheme: (theme: "dark" | "light") => void;
  setAccentColor: (color: AccentColorKey) => void;
}

export const useSettingsStore = create<SettingsState>((set) => ({
  language: "tr",
  theme: "dark",
  accentColor: "indigo",
  setLanguage: (language) => set({ language }),
  setTheme: (theme) => {
    if (typeof document !== "undefined") {
      document.documentElement.classList.toggle("dark", theme === "dark");
    }
    set({ theme });
  },
  setAccentColor: (accentColor) => {
    const preset = ACCENT_PRESETS[accentColor];
    if (typeof document !== "undefined" && preset) {
      document.documentElement.style.setProperty("--accent-primary", preset.primary);
      document.documentElement.style.setProperty("--accent-glow", preset.glow);
    }
    set({ accentColor });
  },
}));
