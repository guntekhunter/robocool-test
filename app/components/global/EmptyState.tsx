import React, { ReactNode } from "react";

export interface EmptyStateProps {
  message?: string;
  title?: string;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({
  message = "Tidak ada data yang ditemukan",
  title,
  icon,
  action,
  className = "",
}: EmptyStateProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-8 text-center text-slate-500 ${className}`}
    >
      {icon && <div className="mb-2 text-slate-400">{icon}</div>}
      {title && <h4 className="text-sm font-semibold text-slate-700">{title}</h4>}
      <p className="text-xs text-slate-500 max-w-sm mt-0.5">{message}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
