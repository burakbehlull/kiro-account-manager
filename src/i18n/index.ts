import { tr } from "./locales/tr";
import { en } from "./locales/en";

export type Language = "tr" | "en";

export const locales = {
  tr,
  en,
} as const;
