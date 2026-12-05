import { create } from "zustand";
import type { Language } from "@/i18n";

interface SettingsState {
  language: Language;
  theme: "dark" | "light";
  accentColor: string;
  setLanguage: (language: Language) => void;
  setTheme: (theme: "dark" | "light") => void;
  setAccentColor: (color: string) => void;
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
  setAccentColor: (accentColor) => set({ accentColor }),
}));
