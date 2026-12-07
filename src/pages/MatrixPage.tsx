import { useState } from "react";
import { Download, Mail, Plus, RefreshCw, Search, Trash2, Zap } from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { SpotlightCard } from "@/components/eldora";
import { useAccountsStore } from "@/stores/accounts";
import { useTranslation } from "@/hooks/useTranslation";
import { groupAccountsByEmail, type IdpType } from "@/types/account";

interface MatrixPageProps {
  onOpenAddForSlot: (provider: IdpType, email?: string) => void;
}

export function MatrixPage({ onOpenAddForSlot }: MatrixPageProps) {
  const { t } = useTranslation();
  const {
    accounts,
    activeAccountId,
    refreshAccountUsage,
    refreshAllAccounts,
    importFromKiroIde,
    removeAccount,
    switchToKiroIde,
  } = useAccountsStore();

  const [query, setQuery] = useState("");
  const [refreshingAll, setRefreshingAll] = useState(false);
  const [importingIde, setImportingIde] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  const groups = groupAccountsByEmail(accounts).filter((g) =>
    g.email.toLowerCase().includes(query.trim().toLowerCase())
  );

  const providers: Array<{ key: IdpType; label: string }> = [
    { key: "Google", label: t.providers.Google },
    { key: "BuilderId", label: t.providers.BuilderId },
    { key: "Github", label: t.providers.Github },
  ];

  const handleRefreshAll = async () => {
    setRefreshingAll(true);
    try {
      await refreshAllAccounts();
    } finally {
      setRefreshingAll(false);
    }
  };

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Mail className="h-4 w-4 text-[var(--accent-primary)]" />
              <span>{t.nav.matrix} (1 Mail = 3 Hesap)</span>
            </CardTitle>
            <CardDescription>{t.wizard.subtitle}</CardDescription>
          </div>
          <div className="flex items-center gap-2">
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
            <Button
              variant="accent"
              size="sm"
              disabled={importingIde}
              onClick={async () => {
                setImportingIde(true);
                setImportError(null);
                try {
                  await importFromKiroIde();
                } catch (e) {
                  setImportError(e instanceof Error ? e.message : String(e));
                } finally {
                  setImportingIde(false);
                }
              }}
            >
              <Download className="h-3.5 w-3.5" />
              <span>{importingIde ? "Alınıyor..." : "Kiro IDE'den Al"}</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleRefreshAll}
              disabled={refreshingAll || accounts.length === 0}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshingAll ? "animate-spin" : ""}`} />
              <span>Tümünü Yenile</span>
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {importError && (
            <div className="mb-4 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-400">
              {importError}
            </div>
          )}
          {groups.length === 0 ? (
            <div className="grid gap-4 md:grid-cols-3">
              {providers.map((p) => (
                <SpotlightCard key={p.key} className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold">{p.label}</span>
                    <Badge variant="outline">Slot Boş</Badge>
                  </div>
                  <Button
                    variant="accent"
                    size="sm"
                    className="w-full"
                    onClick={() => onOpenAddForSlot(p.key)}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Bağla</span>
                  </Button>
                </SpotlightCard>
              ))}
            </div>
          ) : (
            <div className="space-y-4">
              {groups.map((group) => (
                <Card key={group.email} className="border-border/70 bg-background/40">
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-sm font-semibold">{group.email}</CardTitle>
                      <Badge variant="accent">
                        Kalan: {group.totalRemainingCredits.toFixed(1)} /{" "}
                        {group.totalLimitCredits.toFixed(0)}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="grid gap-3 md:grid-cols-3">
                    {providers.map((p) => {
                      const slot = group.slots[p.key];
                      const isActive = slot && slot.id === activeAccountId;
                      return (
                        <SpotlightCard key={p.key} className="space-y-2.5 p-4">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold">{p.label}</span>
                            {slot ? (
                              <Badge
                                variant={
                                  isActive
                                    ? "success"
                                    : slot.status === "banned" || slot.status === "error"
                                    ? "danger"
                                    : slot.status === "exhausted"
                                    ? "warning"
                                    : "secondary"
                                }
                              >
                                {isActive ? "Kiro'da Aktif" : t.status[slot.status]}
                              </Badge>
                            ) : (
                              <Badge variant="outline">Boş</Badge>
                            )}
                          </div>

                          {slot ? (
                            <>
                              <p className="text-xs text-muted-foreground">
                                Kredi:{" "}
                                {slot.usage
                                  ? `${(slot.usage.limit - slot.usage.current).toFixed(1)} / ${slot.usage.limit}`
                                  : "Sorgulanmadı"}
                              </p>
                              <div className="flex items-center gap-1.5">
                                <Button
                                  variant={isActive ? "accent" : "outline"}
                                  size="sm"
                                  className="flex-1 text-xs"
                                  onClick={() => switchToKiroIde(slot.id)}
                                >
                                  <Zap className="h-3 w-3" />
                                  <span>{isActive ? "Aktif" : "Aktif Yap"}</span>
                                </Button>
                                <Button
                                  variant="outline"
                                  size="icon"
                                  className="h-8 w-8"
                                  onClick={() => refreshAccountUsage(slot.id)}
                                  title={t.common.refresh}
                                >
                                  <RefreshCw className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  variant="outline"
                                  size="icon"
                                  className="h-8 w-8 text-rose-400"
                                  onClick={() => removeAccount(slot.id)}
                                  title={t.common.delete}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            </>
                          ) : (
                            <Button
                              variant="outline"
                              size="sm"
                              className="w-full text-xs"
                              onClick={() => onOpenAddForSlot(p.key, group.email)}
                            >
                              <Plus className="h-3.5 w-3.5" />
                              <span>Slotu Bağla</span>
                            </Button>
                          )}
                        </SpotlightCard>
                      );
                    })}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
