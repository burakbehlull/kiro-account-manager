import * as React from "react";
import { cn } from "@/lib/utils";

interface ShimmerButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  shimmerColor?: string;
}

export function ShimmerButton({
  className,
  children,
  shimmerColor = "rgba(255,255,255,0.35)",
  ...props
}: ShimmerButtonProps) {
  return (
    <button
      style={{ "--shimmer-color": shimmerColor, "--speed": "2.6s" } as React.CSSProperties}
      className={cn(
        "group relative inline-flex cursor-pointer items-center justify-center gap-2 overflow-hidden rounded-lg",
        "bg-[var(--accent-primary)] px-4 py-2 text-sm font-medium text-white shadow-md transition-all",
        "hover:scale-[1.01] hover:shadow-[0_0_20px_var(--accent-glow)] active:scale-[0.99]",
        "disabled:pointer-events-none disabled:opacity-50",
        className
      )}
      {...props}
    >
      <span
        className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/25 to-transparent transition-transform duration-700 group-hover:translate-x-full"
      />
      <span className="relative z-10 flex items-center gap-2">{children}</span>
    </button>
  );
}
