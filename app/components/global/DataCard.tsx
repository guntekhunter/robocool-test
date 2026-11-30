import React, { ReactNode } from "react";

export interface DataCardProps {
  title?: ReactNode;
  subtitle?: ReactNode;
  headerActions?: ReactNode;
  children: ReactNode;
  className?: string;
  headerClassName?: string;
  bodyClassName?: string;
  noPadding?: boolean;
}

export function DataCard({
  title,
  subtitle,
  headerActions,
  children,
  className = "",
  headerClassName = "",
  bodyClassName = "",
  noPadding = false,
}: DataCardProps) {
  const hasHeader = title || subtitle || headerActions;

  return (
    <div
      className={`overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm ${className}`}
    >
      {hasHeader && (
        <div
          className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-100 px-4 py-3 ${headerClassName}`}
        >
          <div>
            {title && (
              <h3 className="text-sm font-bold text-slate-800">{title}</h3>
            )}
            {subtitle && (
              <p className="text-[11px] text-slate-400">{subtitle}</p>
            )}
          </div>
          {headerActions && (
            <div className="flex items-center gap-2">{headerActions}</div>
          )}
        </div>
      )}
      <div className={noPadding ? bodyClassName : `p-4 ${bodyClassName}`}>
        {children}
      </div>
    </div>
  );
}
