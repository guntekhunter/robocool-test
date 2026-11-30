import React, { ReactNode } from "react";

export interface StatCardProps {
  label: string;
  value: string | number;
  subtitle?: string | ReactNode;
  valueColor?: string;
  icon?: ReactNode;
  className?: string;
  onClick?: () => void;
}

export function StatCard({
  label,
  value,
  subtitle,
  valueColor = "text-slate-800",
  icon,
  className = "",
  onClick,
}: StatCardProps) {
  return (
    <div
      onClick={onClick}
      className={`rounded-xl border border-slate-200 bg-white px-4 py-3.5 shadow-sm transition-all ${
        onClick ? "cursor-pointer hover:border-slate-300 hover:shadow-md" : ""
      } ${className}`}
    >
      <div className="flex items-start justify-between">
        <p className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
          {label}
        </p>
        {icon && <div className="text-slate-400">{icon}</div>}
      </div>
      <p className={`mt-1 text-lg font-bold sm:text-xl ${valueColor}`}>{value}</p>
      {subtitle && (
        <div className="mt-1 text-[11px] text-slate-500 font-medium">
          {subtitle}
        </div>
      )}
    </div>
  );
}
