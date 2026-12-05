import { locales } from "@/i18n";
import { useSettingsStore } from "@/stores/settings";

export function useTranslation() {
  const language = useSettingsStore((state) => state.language);
  const setLanguage = useSettingsStore((state) => state.setLanguage);

  return {
    t: locales[language],
    language,
    setLanguage,
  };
}
