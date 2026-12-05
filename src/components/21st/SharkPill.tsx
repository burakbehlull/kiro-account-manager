import * as React from "react";
import { cn } from "@/lib/utils";

interface SharkPillProps extends React.HTMLAttributes<HTMLDivElement> {
  dotColor?: "emerald" | "amber" | "rose" | "accent";
  pulse?: boolean;
}

/**
 * 21st.dev / Shark UI tarzı canlı durum kapsülü
 */
export function SharkPill({
  className,
  children,
  dotColor = "emerald",
  pulse = false,
  ...props
}: SharkPillProps) {
  const dotClass = {
    emerald: "bg-emerald-400",
    amber: "bg-amber-400",
    rose: "bg-rose-400",
    accent: "bg-[var(--accent-primary)]",
  }[dotColor];

  return (
    <div
      className={cn(
        "inline-flex items-center gap-2 rounded-full border border-border/80 bg-secondary/70 px-3 py-1 text-xs font-medium backdrop-blur-sm",
        className
      )}
      {...props}
    >
      <span className="relative flex h-2 w-2">
        {pulse && (
          <span
            className={cn(
              "absolute inline-flex h-full w-full animate-ping rounded-full opacity-75",
              dotClass
            )}
          />
        )}
        <span className={cn("relative inline-flex h-2 w-2 rounded-full", dotClass)} />
      </span>
      {children}
    </div>
  );
}
