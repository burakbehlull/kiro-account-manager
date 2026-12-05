import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Cpu, RefreshCw, RotateCcw, Shuffle } from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { SpotlightCard } from "@/components/eldora";

interface MachineIdInfo {
  currentId: string;
  originalId: string | null;
  os: string;
}

export function MachineIdPage() {
  const [info, setInfo] = useState<MachineIdInfo | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const loadInfo = async () => {
    setLoading(true);
    try {
      const res = await invoke<MachineIdInfo>("get_machine_id_info");
      setInfo(res);
      setStatusMsg(null);
    } catch (e) {
      setStatusMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInfo();
  }, []);

  const handleRandomize = async () => {
    setLoading(true);
    try {
      const newId = await invoke<string>("generate_random_machine_id");
      const res = await invoke<MachineIdInfo>("set_os_machine_id", { newId });
      setInfo(res);
      setStatusMsg(`Machine ID güncellendi: ${res.currentId}`);
    } catch (e) {
      setStatusMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  const handleRestore = async () => {
    setLoading(true);
    try {
      const res = await invoke<MachineIdInfo>("restore_original_machine_id");
      setInfo(res);
      setStatusMsg("Orijinal Machine ID geri yüklendi.");
    } catch (e) {
      setStatusMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-[var(--accent-primary)]" />
            <span>Machine ID Yönetimi</span>
          </CardTitle>
          <CardDescription>
            Hesaplar arası cihaz kimliği çakışmasını önlemek için sistem Machine ID değerini yönetin
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <SpotlightCard className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">Mevcut Machine ID</span>
                <Badge variant="accent">{info?.os || "..."}</Badge>
              </div>
              <p className="break-all font-mono text-sm font-semibold">
                {info?.currentId || "Okunuyor..."}
              </p>
            </SpotlightCard>

            <SpotlightCard className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">Orijinal Yedek</span>
                <Badge variant="success">Yedeklendi</Badge>
              </div>
              <p className="break-all font-mono text-sm text-muted-foreground">
                {info?.originalId || "—"}
              </p>
            </SpotlightCard>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button variant="accent" size="sm" onClick={handleRandomize} disabled={loading}>
              <Shuffle className="h-3.5 w-3.5" />
              <span>Rastgele Üret &amp; Uygula</span>
            </Button>
            <Button variant="outline" size="sm" onClick={handleRestore} disabled={loading}>
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Orijinale Dön</span>
            </Button>
            <Button variant="outline" size="sm" onClick={loadInfo} disabled={loading}>
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Yenile</span>
            </Button>
          </div>

          {statusMsg && (
            <p className="rounded-lg border border-border/70 bg-background/50 p-3 text-xs text-muted-foreground">
              {statusMsg}
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
