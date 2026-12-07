import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { openUrl } from "@tauri-apps/plugin-opener";
import {
  CheckCircle2,
  Download,
  ExternalLink,
  GitBranch,
  Loader2,
  Mail,
  Shield,
  Sparkles,
  X,
} from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { ShimmerButton } from "@/components/magic";
import { useAccountsStore } from "@/stores/accounts";
import { useTranslation } from "@/hooks/useTranslation";
import type { Account, IdpType } from "@/types/account";
import { cn } from "@/lib/utils";

interface AddAccountModalProps {
  open: boolean;
  initialProvider?: IdpType;
  initialEmail?: string;
  onClose: () => void;
}

interface SocialAuthStartResult {
  authUrl: string;
  state: string;
  redirectUri: string;
}

interface OidcAuthStartResult {
  userCode: string;
  verificationUri: string;
  expiresIn: number;
  interval: number;
}

interface AuthPollResult {
  status: "pending" | "completed" | "failed";
  account?: Account;
  error?: string;
}

const WIZARD_ORDER: IdpType[] = ["Google", "BuilderId", "Github"];

export function AddAccountModal({
  open,
  initialProvider,
  initialEmail = "",
  onClose,
}: AddAccountModalProps) {
  const { t } = useTranslation();
  const { upsertAccount, importFromKiroIde } = useAccountsStore();

  const [mode, setMode] = useState<"single" | "wizard">("single");
  const [selectedProvider, setSelectedProvider] = useState<IdpType>(initialProvider || "Google");
  const [wizardEmail, setWizardEmail] = useState(initialEmail);
  const [wizardStep, setWizardStep] = useState(0);
  const [completedSlots, setCompletedSlots] = useState<IdpType[]>([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [socialAuthUrl, setSocialAuthUrl] = useState<string | null>(null);
  const [callbackInput, setCallbackInput] = useState("");
  const [oidcData, setOidcData] = useState<OidcAuthStartResult | null>(null);

  const pollTimerRef = useRef<number | null>(null);

  const activeProvider: IdpType =
    mode === "wizard" ? WIZARD_ORDER[wizardStep] : selectedProvider;

  useEffect(() => {
    if (initialProvider) {
      setSelectedProvider(initialProvider);
      setMode("single");
    }
    if (initialEmail) {
      setWizardEmail(initialEmail);
    }
  }, [initialProvider, initialEmail, open]);

  useEffect(() => {
    if (!open) return;

    const unlistenOk = listen<Account>("social-auth-completed", async (event) => {
      await handleSuccess(event.payload);
    });
    const unlistenErr = listen<string>("social-auth-error", (event) => {
      setError(event.payload || "Sosyal giriş başarısız oldu");
      setLoading(false);
    });

    return () => {
      unlistenOk.then((fn) => fn());
      unlistenErr.then((fn) => fn());
      if (pollTimerRef.current) {
        window.clearInterval(pollTimerRef.current);
      }
    };
  }, [open, mode, wizardStep, completedSlots, activeProvider]);

  if (!open) return null;

  const resetAuthSteps = () => {
    if (pollTimerRef.current) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    invoke("cancel_social_auth").catch(() => {});
    setSocialAuthUrl(null);
    setCallbackInput("");
    setOidcData(null);
    setError(null);
  };

  const handleSuccess = async (account: Account) => {
    await upsertAccount(account);
    resetAuthSteps();

    if (mode === "wizard") {
      const nextCompleted = Array.from(new Set([...completedSlots, activeProvider]));
      setCompletedSlots(nextCompleted);
      if (wizardStep < WIZARD_ORDER.length - 1) {
        setWizardStep((s) => s + 1);
      } else {
        onClose();
      }
    } else {
      onClose();
    }
  };

  const handleStartAuth = async (provider: IdpType) => {
    resetAuthSteps();
    setLoading(true);
    try {
      if (provider === "Google" || provider === "Github") {
        const res = await invoke<SocialAuthStartResult>("start_social_auth", {
          provider,
          expectedEmail: wizardEmail.trim() || null,
        });
        setSocialAuthUrl(res.authUrl);
        await openUrl(res.authUrl);
      } else {
        const res = await invoke<OidcAuthStartResult>("start_oidc_auth", {
          region: "us-east-1",
          startUrl: null,
          expectedEmail: wizardEmail.trim() || null,
        });
        setOidcData(res);
        await openUrl(res.verificationUri);

        pollTimerRef.current = window.setInterval(async () => {
          try {
            const poll = await invoke<AuthPollResult>("poll_oidc_auth");
            if (poll.status === "completed" && poll.account) {
              if (pollTimerRef.current) window.clearInterval(pollTimerRef.current);
              await handleSuccess(poll.account);
            } else if (poll.status === "failed") {
              if (pollTimerRef.current) window.clearInterval(pollTimerRef.current);
              setError(poll.error || "Amazon Builder ID girişi başarısız oldu");
            }
          } catch (e) {
            if (pollTimerRef.current) window.clearInterval(pollTimerRef.current);
            setError(e instanceof Error ? e.message : String(e));
          }
        }, Math.max(3, res.interval) * 1000);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteSocial = async () => {
    if (!callbackInput.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const account = await invoke<Account>("complete_social_auth", {
        callbackInput: callbackInput.trim(),
      });
      await handleSuccess(account);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
      <Card className="w-full max-w-xl border-border/80 bg-card shadow-2xl">
        <CardHeader className="flex flex-row items-start justify-between border-b border-border/60 pb-4">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Sparkles className="h-4 w-4 text-[var(--accent-primary)]" />
              <span>{t.wizard.title}</span>
            </CardTitle>
            <CardDescription className="mt-1">{t.wizard.subtitle}</CardDescription>
          </div>
          <button
            onClick={() => {
              resetAuthSteps();
              onClose();
            }}
            className="cursor-pointer rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </CardHeader>

        <CardContent className="space-y-5 pt-5">
          {/* Kiro IDE'den Tek Tıkla İçe Aktar */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--accent-primary)]/35 bg-[var(--accent-primary)]/10 p-3">
            <div className="text-xs">
              <p className="font-semibold text-foreground">Kiro IDE&apos;den Otomatik Al</p>
              <p className="text-muted-foreground">
                Kiro IDE&apos;de giriş yaptıysan URL kopyalamadan doğrudan içeri aktar
              </p>
            </div>
            <Button
              variant="accent"
              size="sm"
              disabled={loading}
              onClick={async () => {
                setLoading(true);
                setError(null);
                try {
                  await importFromKiroIde();
                  onClose();
                } catch (e) {
                  setError(e instanceof Error ? e.message : String(e));
                } finally {
                  setLoading(false);
                }
              }}
            >
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
              <span>Kiro IDE&apos;den Al</span>
            </Button>
          </div>

          {/* Mode Switcher */}
          <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted/50 p-1">
            <button
              onClick={() => {
                resetAuthSteps();
                setMode("single");
              }}
              className={cn(
                "cursor-pointer rounded-md py-2 text-xs font-medium transition-all",
                mode === "single"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Tek Sağlayıcı Ekle
            </button>
            <button
              onClick={() => {
                resetAuthSteps();
                setMode("wizard");
                setWizardStep(0);
                setCompletedSlots([]);
              }}
              className={cn(
                "cursor-pointer rounded-md py-2 text-xs font-medium transition-all",
                mode === "wizard"
                  ? "bg-[var(--accent-primary)] text-white shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {t.wizard.singleMailWizard}
            </button>
          </div>

          {/* Expected Email Input */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              Ana E-posta Adresi (Opsiyonel / Matris Gruplama için)
            </label>
            <input
              type="email"
              value={wizardEmail}
              onChange={(e) => setWizardEmail(e.target.value)}
              placeholder="ornek@gmail.com"
              className="w-full rounded-lg border border-input bg-background/70 px-3 py-2 text-sm outline-none focus:border-[var(--accent-primary)]"
            />
          </div>

          {/* Provider Selection */}
          {mode === "single" ? (
            <div className="grid grid-cols-3 gap-2.5">
              {(
                [
                  { id: "Google", label: "Gmail (Google)", icon: Mail },
                  { id: "BuilderId", label: "Amazon (Builder ID)", icon: Shield },
                  { id: "Github", label: "GitHub", icon: GitBranch },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = selectedProvider === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      resetAuthSteps();
                      setSelectedProvider(item.id);
                    }}
                    className={cn(
                      "flex cursor-pointer flex-col items-center gap-2 rounded-xl border p-3 text-center text-xs font-medium transition-all",
                      active
                        ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/15 text-foreground"
                        : "border-border/70 bg-background/40 text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-border/70 bg-background/40 p-3">
              {WIZARD_ORDER.map((idp, idx) => {
                const done = completedSlots.includes(idp);
                const current = wizardStep === idx;
                return (
                  <div
                    key={idp}
                    className={cn(
                      "flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium",
                      done && "bg-emerald-500/15 text-emerald-400",
                      current && !done && "bg-[var(--accent-primary)]/20 text-[var(--accent-primary)]",
                      !current && !done && "text-muted-foreground"
                    )}
                  >
                    {done && <CheckCircle2 className="h-3.5 w-3.5" />}
                    <span>
                      {idx + 1}. {idp === "BuilderId" ? "Amazon" : idp}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {/* Auth Action Area */}
          {!socialAuthUrl && !oidcData && (
            <div className="flex items-center justify-between gap-3">
              {mode === "wizard" && wizardStep < WIZARD_ORDER.length - 1 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    resetAuthSteps();
                    setWizardStep((s) => s + 1);
                  }}
                >
                  Bu Adımı Atla
                </Button>
              )}
              <ShimmerButton
                onClick={() => handleStartAuth(activeProvider)}
                disabled={loading}
                className="ml-auto"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ExternalLink className="h-4 w-4" />}
                <span>
                  {activeProvider === "Google"
                    ? t.wizard.addGoogle
                    : activeProvider === "BuilderId"
                    ? t.wizard.addAmazon
                    : t.wizard.addGithub}
                </span>
              </ShimmerButton>
            </div>
          )}

          {/* Social OAuth Auto-Capture Waiting + Fallback */}
          {socialAuthUrl && (
            <div className="space-y-3 rounded-xl border border-border/70 bg-background/60 p-4">
              <div className="flex items-center gap-2 text-xs font-medium text-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-primary)]" />
                <span>
                  Tarayıcıda giriş yapıp &quot;Aç&quot; dediğinizde oturum otomatik olarak yakalanacaktır...
                </span>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Otomatik yakalanmazsa yönlendirilen <code className="text-foreground">kiro://...</code> adresini
                veya <code className="text-foreground">code</code> parametresini aşağıya yapıştırabilirsiniz:
              </p>
              <input
                type="text"
                value={callbackInput}
                onChange={(e) => setCallbackInput(e.target.value)}
                placeholder="kiro://kiro.kiroAgent/authenticate-success?code=..."
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-xs outline-none focus:border-[var(--accent-primary)]"
              />
              <div className="flex justify-end gap-2">
                <Button variant="outline" size="sm" onClick={() => openUrl(socialAuthUrl)}>
                  Linki Tekrar Aç
                </Button>
                <Button variant="accent" size="sm" onClick={handleCompleteSocial} disabled={loading}>
                  {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Bağlantıyı Tamamla</span>
                </Button>
              </div>
            </div>
          )}

          {/* OIDC Device Code Waiting */}
          {oidcData && (
            <div className="space-y-3 rounded-xl border border-border/70 bg-background/60 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">Amazon Builder ID Onay Kodu:</span>
                <Badge variant="accent" className="font-mono text-sm tracking-wider">
                  {oidcData.userCode}
                </Badge>
              </div>
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-primary)]" />
                <span>Tarayıcıda onay bekleniyor... (otomatik algılanacak)</span>
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-400">
              {error}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
