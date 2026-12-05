import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Activity, Copy, Network, Play, RefreshCw, Square } from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { NumberTicker, ShimmerButton } from "@/components/magic";
import { SpotlightCard } from "@/components/eldora";
import { SharkPill } from "@/components/21st";
import { useAccountsStore } from "@/stores/accounts";

interface ProxyRequestLog {
  id: string;
  time: number;
  path: string;
  model: string;
  accountEmail: string;
  accountIdp: string;
  status: number;
  error?: string;
}

interface ProxyStatus {
  running: boolean;
  port: number;
  strategy: "round-robin" | "sticky";
  poolSize: number;
  totalRequests: number;
  successRequests: number;
  failedRequests: number;
  recentLogs: ProxyRequestLog[];
}

export function ProxyPage() {
  const { accounts } = useAccountsStore();
  const [status, setStatus] = useState<ProxyStatus | null>(null);
  const [port, setPort] = useState(8787);
  const [apiKey, setApiKey] = useState("");
  const [strategy, setStrategy] = useState<"round-robin" | "sticky">("round-robin");
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const fetchStatus = async () => {
    try {
      const s = await invoke<ProxyStatus>("get_proxy_status");
      setStatus(s);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  useEffect(() => {
    fetchStatus();
    const timer = window.setInterval(fetchStatus, 3000);
    return () => window.clearInterval(timer);
  }, []);

  const handleStart = async () => {
    setError(null);
    try {
      const s = await invoke<ProxyStatus>("start_proxy", {
        port,
        apiKey: apiKey.trim() || null,
        strategy,
        accounts,
      });
      setStatus(s);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const handleStop = async () => {
    setError(null);
    try {
      const s = await invoke<ProxyStatus>("stop_proxy");
      setStatus(s);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const handleSyncPool = async () => {
    try {
      const s = await invoke<ProxyStatus>("update_proxy_pool", {
        accounts,
        strategy,
      });
      setStatus(s);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const baseUrl = `http://127.0.0.1:${status?.port || port}/v1`;

  return (
    <div className="space-y-5">
      {/* KPI Cards */}
      <div className="grid gap-4 md:grid-cols-3">
        <SpotlightCard>
          <p className="text-xs text-muted-foreground">Havuzdaki Aktif Hesap</p>
          <p className="mt-2 text-2xl font-bold">
            <NumberTicker value={status?.poolSize ?? 0} />
          </p>
          <p className="mt-1 text-xs text-muted-foreground">402/403/429 otomatik failover</p>
        </SpotlightCard>

        <SpotlightCard>
          <p className="text-xs text-muted-foreground">Toplam İstek / Başarılı</p>
          <p className="mt-2 text-2xl font-bold">
            <NumberTicker value={status?.totalRequests ?? 0} />
            <span className="ml-2 text-sm font-normal text-emerald-400">
              ({status?.successRequests ?? 0} OK)
            </span>
          </p>
        </SpotlightCard>

        <SpotlightCard>
          <p className="text-xs text-muted-foreground">Hatalı İstek</p>
          <p className="mt-2 text-2xl font-bold text-rose-400">
            <NumberTicker value={status?.failedRequests ?? 0} />
          </p>
        </SpotlightCard>
      </div>

      {/* Control Panel */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Network className="h-4 w-4 text-[var(--accent-primary)]" />
              <span>Rust Axum API Reverse Proxy</span>
            </CardTitle>
            <CardDescription>
              OpenAI (`/v1/chat/completions`, `/v1/models`) &amp; Claude (`/v1/messages`) uyumlu
            </CardDescription>
          </div>
          <SharkPill dotColor={status?.running ? "emerald" : "amber"} pulse={Boolean(status?.running)}>
            {status?.running ? `Çalışıyor (:${status.port})` : "Durduruldu"}
          </SharkPill>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 md:grid-cols-3">
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Port</label>
              <input
                type="number"
                value={port}
                disabled={Boolean(status?.running)}
                onChange={(e) => setPort(Number(e.target.value) || 8787)}
                className="h-9 w-full rounded-lg border border-input bg-background/70 px-3 text-xs outline-none"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">API Key (Opsiyonel)</label>
              <input
                type="text"
                value={apiKey}
                disabled={Boolean(status?.running)}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="sk-kiro-local..."
                className="h-9 w-full rounded-lg border border-input bg-background/70 px-3 text-xs outline-none"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Rotasyon Stratejisi</label>
              <div className="flex gap-2">
                <Button
                  variant={strategy === "round-robin" ? "accent" : "outline"}
                  size="sm"
                  className="flex-1"
                  onClick={() => setStrategy("round-robin")}
                >
                  Round-Robin
                </Button>
                <Button
                  variant={strategy === "sticky" ? "accent" : "outline"}
                  size="sm"
                  className="flex-1"
                  onClick={() => setStrategy("sticky")}
                >
                  Sticky
                </Button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/70 bg-background/50 p-3">
            <code className="text-xs text-foreground">{baseUrl}</code>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  navigator.clipboard.writeText(baseUrl);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
              >
                <Copy className="h-3.5 w-3.5" />
                <span>{copied ? "Kopyalandı" : "Base URL Kopyala"}</span>
              </Button>
              <Button variant="outline" size="sm" onClick={handleSyncPool}>
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Havuzu Güncelle</span>
              </Button>
              {status?.running ? (
                <Button variant="destructive" size="sm" onClick={handleStop}>
                  <Square className="h-3.5 w-3.5" />
                  <span>Durdur</span>
                </Button>
              ) : (
                <ShimmerButton onClick={handleStart} className="h-8 px-4 text-xs">
                  <Play className="h-3.5 w-3.5" />
                  <span>Proxy Başlat</span>
                </ShimmerButton>
              )}
            </div>
          </div>

          {error && (
            <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-400">
              {error}
            </p>
          )}
        </CardContent>
      </Card>

      {/* Live Proxy Logs */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <Activity className="h-4 w-4 text-[var(--accent-primary)]" />
            <span>Canlı İstek Logları</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {!status?.recentLogs.length ? (
            <p className="py-6 text-center text-xs text-muted-foreground">Henüz proxy isteği yok.</p>
          ) : (
            <div className="space-y-2">
              {status.recentLogs.slice(0, 15).map((log) => (
                <div
                  key={log.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-background/40 px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2 truncate">
                    <Badge variant={log.status === 200 ? "success" : "danger"}>{log.status}</Badge>
                    <span className="font-mono">{log.path}</span>
                    <span className="text-muted-foreground">{log.model}</span>
                    <Badge variant="outline">{log.accountIdp}</Badge>
                    <span className="truncate text-muted-foreground">{log.accountEmail}</span>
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
    </div>
  );
}
