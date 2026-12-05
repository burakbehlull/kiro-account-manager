import {
  LayoutDashboard,
  Grid2x2,
  Users,
  Network,
  Cpu,
  ScrollText,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/hooks/useTranslation";

export type PageId =
  | "dashboard"
  | "matrix"
  | "accounts"
  | "proxy"
  | "machineId"
  | "logs"
  | "settings";

interface SidebarProps {
  currentPage: PageId;
  onNavigate: (page: PageId) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
}

export function Sidebar({
  currentPage,
  onNavigate,
  collapsed,
  onToggleCollapse,
}: SidebarProps) {
  const { t } = useTranslation();

  const items: Array<{ id: PageId; label: string; icon: typeof LayoutDashboard }> = [
    { id: "dashboard", label: t.nav.dashboard, icon: LayoutDashboard },
    { id: "matrix", label: t.nav.matrix, icon: Grid2x2 },
    { id: "accounts", label: t.nav.accounts, icon: Users },
    { id: "proxy", label: t.nav.proxy, icon: Network },
    { id: "machineId", label: t.nav.machineId, icon: Cpu },
    { id: "logs", label: t.nav.logs, icon: ScrollText },
    { id: "settings", label: t.nav.settings, icon: Settings },
  ];

  return (
    <aside
      className={cn(
        "flex h-full flex-col border-r border-border/70 bg-card/50 backdrop-blur-xl transition-all duration-300",
        collapsed ? "w-[68px]" : "w-[228px]"
      )}
    >
      {/* Brand Header */}
      <div className="flex h-14 items-center justify-between border-b border-border/60 px-3.5">
        <div className="flex items-center gap-2.5 overflow-hidden">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-primary)] text-white shadow-[0_0_14px_var(--accent-glow)]">
            <Sparkles className="h-4 w-4" />
          </div>
          {!collapsed && (
            <div className="truncate">
              <p className="text-sm font-semibold tracking-tight">Kiro Manager</p>
              <p className="text-[10px] text-muted-foreground">Tauri v2 • Multi-IdP</p>
            </div>
          )}
        </div>
        <button
          onClick={onToggleCollapse}
          className="cursor-pointer rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
          title={collapsed ? "Genişlet" : "Daralt"}
        >
          {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1 p-2.5">
        {items.map((item) => {
          const Icon = item.icon;
          const active = currentPage === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onNavigate(item.id)}
              className={cn(
                "group relative flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all",
                active
                  ? "bg-[var(--accent-primary)]/15 text-[var(--accent-primary)] shadow-xs"
                  : "text-muted-foreground hover:bg-accent/70 hover:text-foreground"
              )}
            >
              {active && (
                <span className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-[var(--accent-primary)]" />
              )}
              <Icon className="h-4 w-4 shrink-0" />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </button>
          );
        })}
      </nav>

      {/* Footer */}
      {!collapsed && (
        <div className="border-t border-border/60 p-3">
          <div className="rounded-lg border border-border/60 bg-background/50 p-2.5 text-[11px] text-muted-foreground">
            <span className="font-medium text-foreground">v0.0.1</span> • AES-256-GCM
          </div>
        </div>
      )}
    </aside>
  );
}
