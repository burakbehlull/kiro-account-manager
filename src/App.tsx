import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { invoke } from "@tauri-apps/api/core";
import { Sidebar, type PageId } from "@/components/layout/Sidebar";
import { TopBar } from "@/components/layout/TopBar";
import { DashboardPage } from "@/pages/DashboardPage";
import { MatrixPage } from "@/pages/MatrixPage";
import { AccountsPage } from "@/pages/AccountsPage";
import { ProxyPage } from "@/pages/ProxyPage";
import { MachineIdPage } from "@/pages/MachineIdPage";
import { LogsPage } from "@/pages/LogsPage";
import { SettingsPage } from "@/pages/SettingsPage";
import { AddAccountModal } from "@/components/accounts/AddAccountModal";
import { ACCENT_PRESETS, useSettingsStore } from "@/stores/settings";
import { useAccountsStore } from "@/stores/accounts";
import type { IdpType } from "@/types/account";

export function App() {
  const [currentPage, setCurrentPage] = useState<PageId>("dashboard");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [modalProvider, setModalProvider] = useState<IdpType | undefined>(undefined);
  const [modalEmail, setModalEmail] = useState<string>("");

  const { theme, accentColor } = useSettingsStore();
  const {
    accounts,
    activeAccountId,
    loadVault,
    refreshAllAccounts,
    switchToKiroIde,
  } = useAccountsStore();

  useEffect(() => {
    loadVault().then(() => {
      refreshAllAccounts();
    });
  }, [loadVault, refreshAllAccounts]);

  // Uygulama genelinde sağ tık bağlam menüsünü kapat
  useEffect(() => {
    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };
    document.addEventListener("contextmenu", handleContextMenu);
    return () => document.removeEventListener("contextmenu", handleContextMenu);
  }, []);

  // Arka planda 5 dakikada bir kota/token yenileme ve oto-geçiş kontrolü
  useEffect(() => {
    const timer = window.setInterval(() => {
      refreshAllAccounts();
    }, 5 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [refreshAllAccounts]);

  // Sistem tepsisi tooltip güncellemesi
  useEffect(() => {
    const active = accounts.find((a) => a.id === activeAccountId);
    const text = active
      ? `Kiro Manager • ${active.email} (${active.idp})`
      : "Kiro Account Manager";
    invoke("update_tray_tooltip", { text }).catch(() => {});
  }, [accounts, activeAccountId]);

  // Sistem tepsisinden "Sıradaki Hesaba Geç" olayı
  useEffect(() => {
    const unlistenPromise = listen("tray-switch-next", () => {
      const state = useAccountsStore.getState();
      const activeList = state.accounts.filter((a) => a.status === "active");
      if (activeList.length === 0) return;
      const idx = activeList.findIndex((a) => a.id === state.activeAccountId);
      const next = activeList[(idx + 1) % activeList.length];
      if (next) {
        switchToKiroIde(next.id);
      }
    });
    return () => {
      unlistenPromise.then((unlisten) => unlisten());
    };
  }, [switchToKiroIde]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    const preset = ACCENT_PRESETS[accentColor];
    document.documentElement.style.setProperty("--accent-primary", preset.primary);
    document.documentElement.style.setProperty("--accent-glow", preset.glow);
  }, [theme, accentColor]);

  const openAddModal = (provider?: IdpType, email = "") => {
    setModalProvider(provider);
    setModalEmail(email);
    setAddModalOpen(true);
  };

  const renderPage = () => {
    switch (currentPage) {
      case "dashboard":
        return <DashboardPage onNavigateMatrix={() => setCurrentPage("matrix")} />;
      case "matrix":
        return <MatrixPage onOpenAddForSlot={(p, email) => openAddModal(p, email || "")} />;
      case "accounts":
        return <AccountsPage />;
      case "proxy":
        return <ProxyPage />;
      case "machineId":
        return <MachineIdPage />;
      case "logs":
        return <LogsPage />;
      case "settings":
        return <SettingsPage />;
    }
  };

  return (
    <div
      className={`flex h-screen w-screen overflow-hidden bg-background text-foreground ${
        isMaximized ? "" : "rounded-2xl border border-border/80 shadow-2xl"
      }`}
    >
      <Sidebar
        currentPage={currentPage}
        onNavigate={setCurrentPage}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
      />
      <div className="flex flex-1 flex-col overflow-hidden">
        <TopBar
          currentPage={currentPage}
          onOpenAddWizard={() => openAddModal()}
          onMaximizedChange={setIsMaximized}
        />
        <main className="flex-1 overflow-y-auto p-6">{renderPage()}</main>
      </div>

      <AddAccountModal
        open={addModalOpen}
        initialProvider={modalProvider}
        initialEmail={modalEmail}
        onClose={() => setAddModalOpen(false)}
      />
    </div>
  );
}

export default App;
