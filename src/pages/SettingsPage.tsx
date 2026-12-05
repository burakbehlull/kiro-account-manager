import { Check, Moon, Sun, Languages, Palette, Zap } from "lucide-react";
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { ACCENT_PRESETS, useSettingsStore, type AccentColorKey } from "@/stores/settings";
import { useAccountsStore } from "@/stores/accounts";
import { useTranslation } from "@/hooks/useTranslation";
import { cn } from "@/lib/utils";

export function SettingsPage() {
  const { t, language, setLanguage } = useTranslation();
  const { theme, setTheme, accentColor, setAccentColor } = useSettingsStore();
  const { autoSwitchEnabled, autoSwitchThreshold, setAutoSwitch } = useAccountsStore();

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

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-[var(--accent-primary)]" />
            <span>{t.settings.autoSwitch}</span>
          </CardTitle>
          <CardDescription>
            Aktif hesabın kredisi eşiğin altına düştüğünde sıradaki aktif slota geç
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <Button
            variant={autoSwitchEnabled ? "accent" : "outline"}
            size="sm"
            onClick={() => setAutoSwitch(!autoSwitchEnabled)}
          >
            {autoSwitchEnabled ? "Oto-Geçiş Açık" : "Oto-Geçiş Kapalı"}
          </Button>
          <div className="flex items-center gap-2 text-xs">
            <span className="text-muted-foreground">{t.settings.autoSwitchThreshold}:</span>
            <input
              type="number"
              min={0}
              value={autoSwitchThreshold}
              onChange={(e) => setAutoSwitch(autoSwitchEnabled, Number(e.target.value) || 0)}
              className="h-8 w-20 rounded-lg border border-input bg-background/70 px-2 text-xs outline-none"
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Palette className="h-4 w-4 text-[var(--accent-primary)]" />
            <span>Tema Rengi</span>
          </CardTitle>
          <CardDescription>Vurgu rengini ve parlama efektlerini özelleştirin</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2.5">
          {(Object.keys(ACCENT_PRESETS) as AccentColorKey[]).map((key) => {
            const preset = ACCENT_PRESETS[key];
            const selected = accentColor === key;
            return (
              <button
                key={key}
                onClick={() => setAccentColor(key)}
                className={cn(
                  "flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-all",
                  selected
                    ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/15 text-foreground"
                    : "border-border bg-background/50 text-muted-foreground hover:text-foreground"
                )}
              >
                <span
                  className="flex h-3.5 w-3.5 items-center justify-center rounded-full text-white"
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
