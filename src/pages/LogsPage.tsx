import { ScrollText, Trash2 } from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { useAccountsStore } from "@/stores/accounts";

export function LogsPage() {
  const { logs, clearLogs } = useAccountsStore();

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle className="flex items-center gap-2">
            <ScrollText className="h-4 w-4 text-[var(--accent-primary)]" />
            <span>Sistem &amp; Geçiş Günlükleri</span>
          </CardTitle>
          <CardDescription>Token yenileme, Kiro.exe geçişleri ve otomatik geçiş kayıtları</CardDescription>
        </div>
        <Button variant="outline" size="sm" onClick={clearLogs} disabled={logs.length === 0}>
          <Trash2 className="h-3.5 w-3.5" />
          <span>Temizle</span>
        </Button>
      </CardHeader>
      <CardContent>
        {logs.length === 0 ? (
          <p className="py-8 text-center text-xs text-muted-foreground">Henüz log kaydı yok.</p>
        ) : (
          <div className="space-y-2">
            {logs.map((log) => (
              <div
                key={log.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-border/60 bg-background/50 px-3 py-2 text-xs"
              >
                <div className="flex items-center gap-2">
                  <Badge
                    variant={
                      log.level === "error"
                        ? "danger"
                        : log.level === "warn"
                        ? "warning"
                        : "secondary"
                    }
                  >
                    {log.level.toUpperCase()}
                  </Badge>
                  <span>{log.message}</span>
                </div>
                <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                  {new Date(log.time).toLocaleTimeString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
