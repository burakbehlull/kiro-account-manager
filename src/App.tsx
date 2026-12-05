import { useEffect, useState } from "react";
import { Sidebar, type PageId } from "@/components/layout/Sidebar";
import { TopBar } from "@/components/layout/TopBar";
import { DashboardPage } from "@/pages/DashboardPage";
import { MatrixPage } from "@/pages/MatrixPage";
import { SettingsPage } from "@/pages/SettingsPage";
import { SectionPlaceholder } from "@/pages/PlaceholderPages";
import { AddAccountModal } from "@/components/accounts/AddAccountModal";
import { ACCENT_PRESETS, useSettingsStore } from "@/stores/settings";
import { useAccountsStore } from "@/stores/accounts";
import { useTranslation } from "@/hooks/useTranslation";
import type { IdpType } from "@/types/account";

export function App() {
  const [currentPage, setCurrentPage] = useState<PageId>("dashboard");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [modalProvider, setModalProvider] = useState<IdpType | undefined>(undefined);
  const [modalEmail, setModalEmail] = useState<string>("");

  const { theme, accentColor } = useSettingsStore();
  const { loadVault } = useAccountsStore();
  const { t } = useTranslation();

  useEffect(() => {
    loadVault();
  }, [loadVault]);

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
        return (
          <SectionPlaceholder
            title={t.nav.accounts}
            description="Tüm hesap listesi, filtreleme ve toplu işlemler"
            stepHint="Adım 5 ile genişletilecek."
          />
        );
      case "proxy":
        return (
          <SectionPlaceholder
            title={t.nav.proxy}
            description="OpenAI ve Claude uyumlu Rust Axum Reverse Proxy"
            stepHint="Adım 7 ile aktif edilecek."
          />
        );
      case "machineId":
        return (
          <SectionPlaceholder
            title={t.nav.machineId}
            description="Cihaz kimliği okuma, değiştirme ve yedekleme"
            stepHint="Adım 6 ile aktif edilecek."
          />
        );
      case "logs":
        return (
          <SectionPlaceholder
            title={t.nav.logs}
            description="Hesap yenileme, geçiş ve proxy istek günlükleri"
            stepHint="Adım 6 ve Adım 7 ile aktif edilecek."
          />
        );
      case "settings":
        return <SettingsPage />;
    }
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-background text-foreground">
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
