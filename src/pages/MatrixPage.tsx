import { Mail, Plus, RefreshCw, Trash2 } from "lucide-react";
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
  const { accounts, activeAccountId, refreshAccountUsage, removeAccount, setActiveAccount } =
    useAccountsStore();

  const groups = groupAccountsByEmail(accounts);

  const providers: Array<{ key: IdpType; label: string }> = [
    { key: "Google", label: t.providers.Google },
    { key: "BuilderId", label: t.providers.BuilderId },
    { key: "Github", label: t.providers.Github },
  ];

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Mail className="h-4 w-4 text-[var(--accent-primary)]" />
            <span>{t.nav.matrix} (1 Mail = 3 Hesap)</span>
          </CardTitle>
          <CardDescription>{t.wizard.subtitle}</CardDescription>
        </CardHeader>
        <CardContent>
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
                              <Badge variant={isActive ? "success" : "secondary"}>
                                {isActive ? "Aktif" : t.status[slot.status]}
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
                                  onClick={() => setActiveAccount(slot.id)}
                                >
                                  {isActive ? "Seçili" : "Seç"}
                                </Button>
                                <Button
                                  variant="outline"
                                  size="icon"
                                  className="h-8 w-8"
                                  onClick={() => refreshAccountUsage(slot.id)}
                                >
                                  <RefreshCw className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  variant="outline"
                                  size="icon"
                                  className="h-8 w-8 text-rose-400"
                                  onClick={() => removeAccount(slot.id)}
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
