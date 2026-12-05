import { Mail, Plus } from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { SpotlightCard } from "@/components/eldora";
import { useTranslation } from "@/hooks/useTranslation";

export function MatrixPage() {
  const { t } = useTranslation();

  const providers = [
    { key: "Google", label: t.providers.Google, desc: "Doğrudan Google OAuth (PKCE)" },
    { key: "BuilderId", label: t.providers.BuilderId, desc: "Amazon / AWS Builder ID (OIDC)" },
    { key: "Github", label: t.providers.Github, desc: "Aynı mail ile açılmış GitHub OAuth" },
  ] as const;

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
          <div className="grid gap-4 md:grid-cols-3">
            {providers.map((p) => (
              <SpotlightCard key={p.key} className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">{p.label}</span>
                  <Badge variant="outline">Slot Boş</Badge>
                </div>
                <p className="text-xs text-muted-foreground">{p.desc}</p>
                <Button variant="outline" size="sm" className="w-full" disabled>
                  <Plus className="h-3.5 w-3.5" />
                  <span>Adım 4&apos;te Bağlanacak</span>
                </Button>
              </SpotlightCard>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
