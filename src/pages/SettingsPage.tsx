import { Check, Moon, Sun, Languages, Palette } from "lucide-react";
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { ACCENT_PRESETS, useSettingsStore, type AccentColorKey } from "@/stores/settings";
import { useTranslation } from "@/hooks/useTranslation";
import { cn } from "@/lib/utils";

export function SettingsPage() {
  const { t, language, setLanguage } = useTranslation();
  const { theme, setTheme, accentColor, setAccentColor } = useSettingsStore();

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sun className="h-4 w-4 text-[var(--accent-primary)]" />
            <span>{t.settings.theme}</span>
          </CardTitle>
          <CardDescription>Koyu ve açık mod arasında geçiş yapın</CardDescription>
        </CardHeader>
        <CardContent className="flex gap-3">
          <Button
            variant={theme === "dark" ? "accent" : "outline"}
            onClick={() => setTheme("dark")}
          >
            <Moon className="h-4 w-4" />
            <span>{t.settings.darkMode}</span>
          </Button>
          <Button
            variant={theme === "light" ? "accent" : "outline"}
            onClick={() => setTheme("light")}
          >
            <Sun className="h-4 w-4" />
            <span>{t.settings.lightMode}</span>
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Languages className="h-4 w-4 text-[var(--accent-primary)]" />
            <span>{t.settings.language}</span>
          </CardTitle>
          <CardDescription>Türkçe / English arayüz dili</CardDescription>
        </CardHeader>
        <CardContent className="flex gap-3">
          <Button
            variant={language === "tr" ? "accent" : "outline"}
            onClick={() => setLanguage("tr")}
          >
            Türkçe (TR)
          </Button>
          <Button
            variant={language === "en" ? "accent" : "outline"}
            onClick={() => setLanguage("en")}
          >
            English (EN)
          </Button>
        </CardContent>
      </Card>

      <Card className="md:col-span-2">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Palette className="h-4 w-4 text-[var(--accent-primary)]" />
            <span>Tema Rengi</span>
          </CardTitle>
          <CardDescription>Vurgu rengini ve parlama efektlerini özelleştirin</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          {(Object.keys(ACCENT_PRESETS) as AccentColorKey[]).map((key) => {
            const preset = ACCENT_PRESETS[key];
            const selected = accentColor === key;
            return (
              <button
                key={key}
                onClick={() => setAccentColor(key)}
                className={cn(
                  "flex cursor-pointer items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium transition-all",
                  selected
                    ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/15 text-foreground"
                    : "border-border bg-background/50 text-muted-foreground hover:text-foreground"
                )}
              >
                <span
                  className="flex h-4 w-4 items-center justify-center rounded-full text-white"
                  style={{ backgroundColor: preset.primary }}
                >
                  {selected && <Check className="h-2.5 w-2.5" />}
                </span>
                <span>{preset.label}</span>
              </button>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
