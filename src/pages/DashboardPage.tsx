import { ArrowRightLeft, Mail, ShieldCheck, Zap } from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { BorderBeam, NumberTicker } from "@/components/magic";
import { SpotlightCard } from "@/components/eldora";
import { CircularGauge, SharkPill } from "@/components/21st";
import { useTranslation } from "@/hooks/useTranslation";

interface DashboardPageProps {
  onNavigateMatrix: () => void;
}

export function DashboardPage({ onNavigateMatrix }: DashboardPageProps) {
  const { t } = useTranslation();

  return (
    <div className="space-y-6">
      {/* Top KPI Row */}
      <div className="grid gap-4 md:grid-cols-3">
        <SpotlightCard className="relative">
          <BorderBeam size={160} duration={12} />
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">{t.dashboard.totalCredits}</p>
              <p className="mt-2 text-3xl font-bold">
                <NumberTicker value={0} decimals={0} />
              </p>
              <p className="mt-1 text-xs text-muted-foreground">3 IdP havuzu birleşik</p>
            </div>
            <CircularGauge value={0} max={100} size={88} strokeWidth={8} label="Havuz" />
          </div>
        </SpotlightCard>

        <SpotlightCard>
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">{t.dashboard.uniqueEmails}</p>
              <p className="mt-2 text-3xl font-bold">
                <NumberTicker value={0} />
              </p>
              <p className="mt-1 text-xs text-muted-foreground">Gmail + Amazon + GitHub</p>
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
                <NumberTicker value={0} />
              </p>
              <div className="mt-2 flex items-center gap-1.5">
                <Badge variant="accent">AES-256-GCM</Badge>
                <Badge variant="success">Keyring</Badge>
              </div>
            </div>
            <div className="rounded-lg bg-emerald-500/15 p-2.5 text-emerald-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
          </div>
        </SpotlightCard>
      </div>

      {/* Active Account & Quick Matrix Card */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="relative overflow-hidden">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>{t.dashboard.activeAccount}</CardTitle>
                <CardDescription>Kiro.exe (~/.aws/sso/cache/kiro-auth-token.json)</CardDescription>
              </div>
              <SharkPill dotColor="amber">Seçili hesap yok</SharkPill>
            </div>
          </CardHeader>
          <CardContent className="flex items-center justify-between gap-4">
            <div className="space-y-1 text-sm text-muted-foreground">
              <p>Adım 4 tamamlandığında Gmail, Amazon veya GitHub ile hesap ekleyip tek tıkla Kiro IDE&apos;ye aktarabilirsin.</p>
            </div>
            <Button variant="accent" size="sm" onClick={onNavigateMatrix}>
              <ArrowRightLeft className="h-3.5 w-3.5" />
              <span>{t.nav.matrix}</span>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Zap className="h-4 w-4 text-[var(--accent-primary)]" />
              <span>Tek Mail → 3 Hesap Mimarisi</span>
            </CardTitle>
            <CardDescription>Aynı e-postayı 3 ayrı sağlayıcı ile bağla</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Badge variant="outline">1. {t.providers.Google}</Badge>
            <Badge variant="outline">2. {t.providers.BuilderId}</Badge>
            <Badge variant="outline">3. {t.providers.Github}</Badge>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
