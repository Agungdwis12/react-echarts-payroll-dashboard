import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface GradientCardProps {
  title: string;
  value: string | number;
  description?: string;
  icon?: ReactNode;
  className?: string;
  valueClassName?: string;
  children?: ReactNode;
  accent?: "navy" | "blue" | "cyan" | "purple" | "green" | "yellow" | "red";
}

export function GradientCard({ title, value, description, icon, className, valueClassName, children }: GradientCardProps) {
  return (
    <div
      className={cn(
        "group relative flex min-h-[116px] min-w-0 flex-col overflow-hidden rounded-3xl p-3",
        "border border-blue-300/15",
        "bg-gradient-to-br from-[#132F5C] via-[#0C1D3B] to-[#060D1F]",
        "shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_16px_40px_-20px_rgba(0,0,0,0.6)]",
        "transition-all duration-300 hover:-translate-y-0.5",
        "hover:border-blue-300/30 hover:shadow-[0_18px_40px_-18px_rgba(37,99,235,0.55)]",
        "motion-reduce:transition-none motion-reduce:hover:translate-y-0",
        className,
      )}
    >
      {/* Decorative line */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-blue-200/60 to-transparent" />

      {/* KPI Title */}
      <p className="min-w-0 pt-0.5 text-[10px] font-semibold uppercase tracking-[0.10em] text-blue-100/80">{title}</p>

      {/* KPI Value + Icon */}
      <div className="mt-1 flex min-w-0 items-center justify-between gap-2">
        <p className={cn("min-w-0 break-words text-[18px] font-extrabold leading-tight tracking-tight tabular-nums text-white", valueClassName)}>{value}</p>

        {icon && <div className="flex shrink-0 items-center justify-center text-blue-100">{icon}</div>}
      </div>

      {/* Description */}
      {description && <p className="mt-1 text-[10px] font-medium leading-snug text-slate-300">{description}</p>}

      {/* Additional Content */}
      {children && <div className="mt-auto pt-2">{children}</div>}
    </div>
  );
}
