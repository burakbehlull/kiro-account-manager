import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import {
  ArrowRightLeft,
  Calendar,
  CheckCircle2,
  Download,
  Mail,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Zap,
} from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { BorderBeam, NumberTicker, ShimmerButton } from "@/components/magic";
import { SpotlightCard } from "@/components/eldora";
import { CircularGauge, SharkPill } from "@/components/21st";
import { useAccountsStore } from "@/stores/accounts";
import { useTranslation } from "@/hooks/useTranslation";
import { groupAccountsByEmail } from "@/types/account";

interface DashboardPageProps {
  onNavigateMatrix: () => void;
}

interface UpdateCheckResult {
  currentVersion: string;
  latestVersion: string | null;
  hasUpdate: boolean;
  installMode: "msi" | "portable";
  releaseUrl: string;
  downloadUrl: string | null;
  releaseNotes: string | null;
  error: string | null;
}

export function DashboardPage({ onNavigateMatrix }: DashboardPageProps) {
  const { t } = useTranslation();
  const {
    accounts,
    activeAccountId,
    lastSwitchNotice,
    refreshingAll,
    refreshAllAccounts,
    switchToKiroIde,
    rollbackKiroIde,
  } = useAccountsStore();

  const [updateInfo, setUpdateInfo] = useState<UpdateCheckResult | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);

  const checkUpdates = async () => {
    setCheckingUpdate(true);
    try {
      const res = await invoke<UpdateCheckResult>("check_for_updates");
      setUpdateInfo(res);
    } catch {
      setUpdateInfo({
        currentVersion: "0.0.1",
        latestVersion: null,
        hasUpdate: false,
        installMode: "portable",
        releaseUrl: "https://github.com/burakbehlull/kiro-account-manager/releases/",
        downloadUrl: null,
        releaseNotes: null,
        error: null,
      });
    } finally {
      setCheckingUpdate(false);
    }
  };

  useEffect(() => {
    checkUpdates();
  }, []);

  const groups = groupAccountsByEmail(accounts);
  const activeAccount = accounts.find((a) => a.id === activeAccountId) || null;

  const totalLimit = accounts.reduce((sum, a) => sum + (a.usage?.limit ?? 0), 0);
  const totalUsed = accounts.reduce((sum, a) => sum + (a.usage?.current ?? 0), 0);
  const totalRemaining = Math.max(0, totalLimit - totalUsed);

  const activeRemaining = activeAccount?.usage
    ? Math.max(0, activeAccount.usage.limit - activeAccount.usage.current)
    : 0;
  const activeLimit = activeAccount?.usage?.limit ?? 100;

  const activeCount = accounts.filter((a) => a.status === "active").length;

  const handleSwitchNext = async () => {
    const candidates = accounts.filter((a) => a.id !== activeAccountId && a.status === "active");
    if (candidates.length > 0) {
      await switchToKiroIde(candidates[0].id);
    }
  };

  return (
    <div className="space-y-6">
      {lastSwitchNotice && (
        <div className="flex items-center justify-between rounded-xl border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/10 px-4 py-2.5 text-xs">
          <span>{lastSwitchNotice}</span>
          <Button variant="outline" size="sm" onClick={rollbackKiroIde}>
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Önceki Oturuma Dön</span>
          </Button>
        </div>
      )}

      {/* Update Status Box */}
      <SpotlightCard className="relative flex flex-wrap items-center justify-between gap-4 py-3.5">
        {updateInfo?.hasUpdate && <BorderBeam size={140} duration={8} />}
        <div className="flex items-center gap-3">
          {updateInfo?.hasUpdate ? (
            <div className="rounded-lg bg-amber-500/15 p-2 text-amber-400">
              <Download className="h-4 w-4" />
            </div>
          ) : (
            <div className="rounded-lg bg-emerald-500/15 p-2 text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          )}
          <div>
            {updateInfo?.hasUpdate ? (
              <>
                <p className="text-sm font-semibold text-amber-400">
                  Güncelleme var ({updateInfo.latestVersion})
                </p>
                <p className="text-xs text-muted-foreground">
                  Mevcut sürüm: v{updateInfo.currentVersion} → Yeni sürüm hazır
                </p>
              </>
            ) : (
              <>
                <p className="text-sm font-semibold">
                  Güncel sürüm v{updateInfo?.currentVersion || "0.0.1"}
                </p>
                <p className="text-xs text-muted-foreground">
                  GitHub Releases üzerinden otomatik kontrol ediliyor
                </p>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={checkUpdates}
            disabled={checkingUpdate}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checkingUpdate ? "animate-spin" : ""}`} />
            <span>Kontrol Et</span>
          </Button>
          {updateInfo?.hasUpdate && (
            <ShimmerButton
              onClick={() => openUrl(updateInfo.downloadUrl || updateInfo.releaseUrl)}
              className="h-8 px-4 text-xs"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Yeni Sürümü İndir</span>
            </ShimmerButton>
          )}
        </div>
      </SpotlightCard>

      {/* Top KPI Row */}
      <div className="grid gap-4 md:grid-cols-3">
        <SpotlightCard className="relative">
          <BorderBeam size={160} duration={12} />
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2">
                <p className="text-xs font-medium text-muted-foreground">{t.dashboard.totalCredits}</p>
                <button
                  onClick={() => refreshAllAccounts()}
                  disabled={refreshingAll || accounts.length === 0}
                  title="Tüm hesapların kredi toplamını yenile"
                  className="cursor-pointer rounded p-0.5 text-muted-foreground hover:text-foreground disabled:opacity-40"
                >
                  <RefreshCw className={`h-3 w-3 ${refreshingAll ? "animate-spin text-[var(--accent-primary)]" : ""}`} />
                </button>
              </div>
              <p className="mt-2 text-3xl font-bold">
                <NumberTicker value={totalRemaining} decimals={1} />
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {refreshingAll
                  ? "Hesaplar sorgulanıyor..."
                  : `Kullanılan: ${totalUsed.toFixed(1)} / ${totalLimit.toFixed(0)}`}
              </p>
            </div>
            <CircularGauge
              value={totalRemaining}
              max={totalLimit || 100}
              size={88}
              strokeWidth={8}
              label="Havuz"
            />
          </div>
        </SpotlightCard>

        <SpotlightCard>
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">{t.dashboard.uniqueEmails}</p>
              <p className="mt-2 text-3xl font-bold">
                <NumberTicker value={groups.length} />
              </p>
              <p className="mt-1 text-xs text-muted-foreground">Gmail + Amazon + GitHub Matrisi</p>
            </div>
            <div className="rounded-lg bg-[var(--accent-primary)]/15 p-2.5 text-[var(--accent-primary)]">
              <Mail className="h-5 w-5" />
            </div>
          </div>
        </SpotlightCard>

        <SpotlightCard>
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">{t.dashboard.totalAccounts}</p>
              <p className="mt-2 text-3xl font-bold">
                <NumberTicker value={accounts.length} />
              </p>
              <div className="mt-2 flex items-center gap-1.5">
                <Badge variant="success">{activeCount} Aktif</Badge>
                <Badge variant="accent">AES-256-GCM</Badge>
              </div>
            </div>
            <div className="rounded-lg bg-emerald-500/15 p-2.5 text-emerald-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
          </div>
        </SpotlightCard>
      </div>

      {/* Active Account & Quota Reset Summary */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="relative overflow-hidden">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>{t.dashboard.activeAccount}</CardTitle>
                <CardDescription>Kiro.exe (~/.aws/sso/cache/kiro-auth-token.json)</CardDescription>
              </div>
              <SharkPill dotColor={activeAccount ? "emerald" : "amber"} pulse={Boolean(activeAccount)}>
                {activeAccount ? `${activeAccount.idp}` : "Seçili hesap yok"}
              </SharkPill>
            </div>
          </CardHeader>
          <CardContent className="flex items-center justify-between gap-4">
            {activeAccount ? (
              <div className="flex items-center gap-4">
                <CircularGauge
                  value={activeRemaining}
                  max={activeLimit}
                  size={84}
                  strokeWidth={7}
                  label="Kalan"
                />
                <div className="space-y-1">
                  <p className="text-sm font-semibold">{activeAccount.email || activeAccount.id}</p>
                  <p className="text-xs text-muted-foreground">
                    Kredi: {activeRemaining.toFixed(1)} / {activeLimit}
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                Matris sayfasından bir hesap seçip Kiro IDE&apos;ye aktarabilirsiniz.
              </p>
            )}

            <div className="flex flex-col gap-2">
              <Button variant="accent" size="sm" onClick={handleSwitchNext} disabled={activeCount < 1}>
                <ArrowRightLeft className="h-3.5 w-3.5" />
                <span>{t.dashboard.switchNext}</span>
              </Button>
              <Button variant="outline" size="sm" onClick={onNavigateMatrix}>
                <span>{t.nav.matrix}</span>
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-[var(--accent-primary)]" />
              <span>Kota Sıfırlanma ve Tüketim Özeti</span>
            </CardTitle>
            <CardDescription>Bağlı hesapların kredi ve yenilenme durumu</CardDescription>
          </CardHeader>
          <CardContent>
            {accounts.length === 0 ? (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Zap className="h-4 w-4 text-[var(--accent-primary)]" />
                <span>Henüz hesap eklenmedi. Sağ üstten &quot;Hesap Ekle&quot; ile başlayın.</span>
              </div>
            ) : (
              <div className="space-y-2">
                {accounts.slice(0, 4).map((acc) => {
                  const rem = acc.usage ? Math.max(0, acc.usage.limit - acc.usage.current) : 0;
                  return (
                    <div
                      key={acc.id}
                      className="flex items-center justify-between rounded-lg border border-border/60 bg-background/40 px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2 truncate">
                        <Badge variant="outline">{acc.idp}</Badge>
                        <span className="truncate font-medium">{acc.email || acc.id}</span>
                      </div>
                      <span className="tabular-nums text-muted-foreground">
                        {acc.usage ? `${rem.toFixed(1)} / ${acc.usage.limit}` : "—"}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
