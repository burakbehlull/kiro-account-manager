import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Moon, Sun, Plus, Languages, Minus, Square, Copy, X } from "lucide-react";
import { Button } from "@/components/ui";
import { ShimmerButton } from "@/components/magic";
import { SharkPill } from "@/components/21st";
import { useSettingsStore } from "@/stores/settings";
import { useTranslation } from "@/hooks/useTranslation";
import type { PageId } from "./Sidebar";

interface TopBarProps {
  currentPage: PageId;
  onOpenAddWizard: () => void;
  onMaximizedChange?: (maximized: boolean) => void;
}

export function TopBar({ currentPage, onOpenAddWizard, onMaximizedChange }: TopBarProps) {
  const { t, language, setLanguage } = useTranslation();
  const { theme, setTheme } = useSettingsStore();
  const [maximized, setMaximized] = useState(false);
  const [kiroRunning, setKiroRunning] = useState<boolean | null>(null);

  const pageTitle = t.nav[currentPage];

  useEffect(() => {
    let active = true;
    const checkKiro = () => {
      invoke<boolean>("check_kiro_running")
        .then((running) => {
          if (active) setKiroRunning(running);
        })
        .catch(() => {
          if (active) setKiroRunning(false);
        });
    };
    checkKiro();
    const timer = window.setInterval(checkKiro, 5000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    const win = getCurrentWindow();
    win.isMaximized().then((m) => {
      setMaximized(m);
      onMaximizedChange?.(m);
    }).catch(() => {});
  }, [onMaximizedChange]);

  const handleMinimize = () => {
    getCurrentWindow().minimize().catch(() => {});
  };

  const handleToggleMaximize = async () => {
    try {
      const win = getCurrentWindow();
      await win.toggleMaximize();
      const next = await win.isMaximized();
      setMaximized(next);
      onMaximizedChange?.(next);
    } catch {
      // Tarayıcı önizlemesinde yoksay
    }
  };

  const handleHideToTray = () => {
    getCurrentWindow().hide().catch(() => {});
  };

  return (
    <header
      data-tauri-drag-region
      className="flex h-14 shrink-0 select-none items-center justify-between border-b border-border/70 bg-card/40 pl-5 pr-3 backdrop-blur-xl"
    >
      <div data-tauri-drag-region className="flex items-center gap-3">
        <h1 data-tauri-drag-region className="text-base font-semibold tracking-tight">
          {pageTitle}
        </h1>
        <SharkPill
          dotColor={kiroRunning === true ? "emerald" : kiroRunning === false ? "rose" : "amber"}
          pulse={kiroRunning === true}
        >
          <span className="text-muted-foreground">Kiro IDE:</span>
          <span>
            {kiroRunning === null
              ? "Kontrol ediliyor..."
              : kiroRunning
              ? "Açık"
              : "Kapalı"}
          </span>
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

        {/* Özel Pencere Kontrolleri: Alta Al, Büyüt/Küçült, Tepsiye Gizle */}
        <div className="ml-2 flex items-center gap-1 border-l border-border/60 pl-2">
          <button
            onClick={handleMinimize}
            title="Alta Al"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={handleToggleMaximize}
            title={maximized ? "Küçült" : "Büyüt"}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            {maximized ? <Copy className="h-3 w-3" /> : <Square className="h-3 w-3" />}
          </button>
          <button
            onClick={handleHideToTray}
            title="Tepsiye Küçült (Kapat)"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-rose-500/20 hover:text-rose-400"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
