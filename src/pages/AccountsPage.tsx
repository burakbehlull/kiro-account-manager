import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Download, Lock, RefreshCw, Search, Trash2, Upload, Zap } from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { useAccountsStore } from "@/stores/accounts";
import { useTranslation } from "@/hooks/useTranslation";
import type { AppVaultData, IdpType } from "@/types/account";

export function AccountsPage() {
  const { t } = useTranslation();
  const {
    accounts,
    activeAccountId,
    switchToKiroIde,
    refreshAccountUsage,
    removeAccount,
    upsertAccount,
    addLog,
  } = useAccountsStore();

  const [query, setQuery] = useState("");
  const [idpFilter, setIdpFilter] = useState<IdpType | "ALL">("ALL");
  const [vaultPassword, setVaultPassword] = useState("");
  const [exportPayload, setExportPayload] = useState("");
  const [vaultMsg, setVaultMsg] = useState<string | null>(null);

  const filtered = accounts.filter((acc) => {
    const matchesQuery =
      !query.trim() ||
      acc.email.toLowerCase().includes(query.trim().toLowerCase()) ||
      acc.idp.toLowerCase().includes(query.trim().toLowerCase());
    const matchesIdp = idpFilter === "ALL" || acc.idp === idpFilter;
    return matchesQuery && matchesIdp;
  });

  const handleEncryptedExport = async () => {
    if (!vaultPassword.trim()) {
      setVaultMsg("Lütfen şifreleme parolası girin.");
      return;
    }
    try {
      const vault = await invoke<AppVaultData>("load_vault");
      const hex = await invoke<string>("export_encrypted_vault", {
        data: vault,
        password: vaultPassword,
      });
      setExportPayload(hex);
      setVaultMsg("AES-256-GCM ile şifrelenmiş yedek üretildi.");
    } catch (e) {
      setVaultMsg(e instanceof Error ? e.message : String(e));
    }
  };

  const handleEncryptedImport = async () => {
    if (!vaultPassword.trim() || !exportPayload.trim()) {
      setVaultMsg("Lütfen parola ve şifreli yedek metnini girin.");
      return;
    }
    try {
      const imported = await invoke<AppVaultData>("import_encrypted_vault", {
        payloadHex: exportPayload.trim(),
        password: vaultPassword,
      });
      for (const acc of imported.accounts || []) {
        await upsertAccount(acc);
      }
      addLog("info", `[Import] ${imported.accounts?.length ?? 0} hesap şifreli yedekten içe aktarıldı.`);
      setVaultMsg(`${imported.accounts?.length ?? 0} hesap başarıyla içe aktarıldı.`);
    } catch (e) {
      setVaultMsg(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>{t.nav.accounts}</CardTitle>
            <CardDescription>Tüm hesapları filtrele, Kiro.exe&apos;ye aktar veya yenile</CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t.common.search}
                className="h-8 rounded-lg border border-input bg-background/70 pl-8 pr-3 text-xs outline-none focus:border-[var(--accent-primary)]"
              />
            </div>
            {(["ALL", "Google", "BuilderId", "Github"] as const).map((f) => (
              <Button
                key={f}
                variant={idpFilter === f ? "accent" : "outline"}
                size="sm"
                onClick={() => setIdpFilter(f)}
              >
                {f === "ALL" ? "Tümü" : f === "BuilderId" ? "Amazon" : f}
              </Button>
            ))}
          </div>
        </CardHeader>
        <CardContent>
          {filtered.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">
              Kriterlere uyan hesap bulunamadı.
            </p>
          ) : (
            <div className="space-y-2">
              {filtered.map((acc) => {
                const isActive = acc.id === activeAccountId;
                const rem = acc.usage ? Math.max(0, acc.usage.limit - acc.usage.current) : null;
                return (
                  <div
                    key={acc.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/70 bg-background/40 px-4 py-3 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <Badge variant="outline">{acc.idp}</Badge>
                      <span className="font-semibold">{acc.email || acc.id}</span>
                      <Badge variant={isActive ? "success" : "secondary"}>
                        {isActive ? "Kiro'da Aktif" : t.status[acc.status]}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="tabular-nums text-muted-foreground">
                        {rem !== null ? `${rem.toFixed(1)} / ${acc.usage?.limit}` : "Kota bilinmiyor"}
                      </span>
                      <Button
                        variant={isActive ? "accent" : "outline"}
                        size="sm"
                        onClick={() => switchToKiroIde(acc.id)}
                      >
                        <Zap className="h-3 w-3" />
                        <span>{isActive ? "Aktif" : "Aktif Yap"}</span>
                      </Button>
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => refreshAccountUsage(acc.id)}
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-8 w-8 text-rose-400"
                        onClick={() => removeAccount(acc.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Adım 6.5: Parola Korumalı (AES-256-GCM) Dışa/İçe Aktarım */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <Lock className="h-4 w-4 text-[var(--accent-primary)]" />
            <span>Parola Korumalı (AES-256-GCM) Yedekleme &amp; Aktarım</span>
          </CardTitle>
          <CardDescription>
            Hesap ve token verilerini parolayla şifreleyip dışa veya içe aktarın
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <input
              type="password"
              value={vaultPassword}
              onChange={(e) => setVaultPassword(e.target.value)}
              placeholder="Yedekleme parolası..."
              className="h-9 flex-1 rounded-lg border border-input bg-background/70 px-3 text-xs outline-none focus:border-[var(--accent-primary)]"
            />
            <Button variant="outline" size="sm" onClick={handleEncryptedExport}>
              <Download className="h-3.5 w-3.5" />
              <span>Şifreli Dışa Aktar</span>
            </Button>
            <Button variant="accent" size="sm" onClick={handleEncryptedImport}>
              <Upload className="h-3.5 w-3.5" />
              <span>Şifreli İçe Aktar</span>
            </Button>
          </div>
          <textarea
            rows={3}
            value={exportPayload}
            onChange={(e) => setExportPayload(e.target.value)}
            placeholder="Şifreli yedek çıktısı (hex) burada görünür veya içe aktarmak için buraya yapıştırın..."
            className="w-full rounded-lg border border-input bg-background/70 p-3 font-mono text-[11px] outline-none focus:border-[var(--accent-primary)]"
          />
          {vaultMsg && <p className="text-xs text-muted-foreground">{vaultMsg}</p>}
        </CardContent>
      </Card>
    </div>
  );
}
