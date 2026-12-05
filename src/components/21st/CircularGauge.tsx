import { cn } from "@/lib/utils";

interface CircularGaugeProps {
  value: number;
  max?: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
  sublabel?: string;
  className?: string;
}

/**
 * 21st.dev / Gauge UI tarzı dairesel kredi/kota göstergesi
 */
export function CircularGauge({
  value,
  max = 100,
  size = 132,
  strokeWidth = 10,
  label,
  sublabel,
  className,
}: CircularGaugeProps) {
  const safeMax = max <= 0 ? 100 : max;
  const pct = Math.max(0, Math.min(100, (value / safeMax) * 100));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (pct / 100) * circumference;

  const strokeColor =
    pct > 40 ? "var(--accent-primary)" : pct > 15 ? "#f59e0b" : "#f43f5e";

  return (
    <div
      className={cn("relative inline-flex items-center justify-center", className)}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-muted/40"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-all duration-700 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-xl font-bold tabular-nums tracking-tight">
          {Math.round(pct)}%
        </span>
        {label && <span className="text-[11px] font-medium text-muted-foreground">{label}</span>}
        {sublabel && <span className="text-[10px] text-muted-foreground/80">{sublabel}</span>}
      </div>
    </div>
  );
}
