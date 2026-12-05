import { Moon, Sun, Plus, Languages } from "lucide-react";
import { Button } from "@/components/ui";
import { ShimmerButton } from "@/components/magic";
import { SharkPill } from "@/components/21st";
import { useSettingsStore } from "@/stores/settings";
import { useTranslation } from "@/hooks/useTranslation";
import type { PageId } from "./Sidebar";

interface TopBarProps {
  currentPage: PageId;
  onOpenAddWizard: () => void;
}

export function TopBar({ currentPage, onOpenAddWizard }: TopBarProps) {
  const { t, language, setLanguage } = useTranslation();
  const { theme, setTheme } = useSettingsStore();

  const pageTitle = t.nav[currentPage];

  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-border/70 bg-card/40 px-6 backdrop-blur-xl">
      <div className="flex items-center gap-3">
        <h1 className="text-base font-semibold tracking-tight">{pageTitle}</h1>
        <SharkPill dotColor="emerald" pulse>
          <span className="text-muted-foreground">Kiro IDE:</span>
          <span>Hazır</span>
        </SharkPill>
      </div>

      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => setLanguage(language === "tr" ? "en" : "tr")}
          title={t.settings.language}
        >
          <Languages className="h-3.5 w-3.5" />
          <span className="uppercase">{language}</span>
        </Button>

        <Button
          variant="outline"
          size="icon"
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          title={theme === "dark" ? t.settings.lightMode : t.settings.darkMode}
        >
          {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </Button>

        <ShimmerButton onClick={onOpenAddWizard} className="h-9 px-3.5 text-xs">
          <Plus className="h-3.5 w-3.5" />
          <span>{t.wizard.title}</span>
        </ShimmerButton>
      </div>
    </header>
  );
}
