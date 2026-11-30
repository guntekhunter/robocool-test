import React from "react";

export interface StatusBadgeProps {
  status: string;
  variant?: "order" | "payment" | "commission" | "general";
  size?: "xs" | "sm" | "md";
  className?: string;
}

export function StatusBadge({
  status,
  variant = "general",
  size = "sm",
  className = "",
}: StatusBadgeProps) {
  const norm = (status || "").toLowerCase().trim();

  let colorClasses = "bg-slate-100 text-slate-600 border-slate-200";

  if (variant === "payment" || norm === "lunas" || norm === "paid") {
    if (norm === "lunas" || norm === "paid" || norm === "dibayar") {
      colorClasses = "bg-emerald-50 text-emerald-700 border-emerald-200";
    } else if (norm === "belum lunas" || norm === "unpaid" || norm === "pending") {
      colorClasses = "bg-rose-50 text-rose-700 border-rose-200";
    } else if (norm === "sebagian" || norm === "partial") {
      colorClasses = "bg-amber-50 text-amber-700 border-amber-200";
    }
  } else if (variant === "order") {
    if (norm === "selesai" || norm === "completed" || norm === "done") {
      colorClasses = "bg-emerald-50 text-emerald-700 border-emerald-200";
    } else if (norm === "proses" || norm === "pengerjaan" || norm === "in_progress") {
      colorClasses = "bg-blue-50 text-blue-700 border-blue-200";
    } else if (norm === "menunggu" || norm === "pending" || norm === "antrian") {
      colorClasses = "bg-amber-50 text-amber-700 border-amber-200";
    } else if (norm === "batal" || norm === "cancelled") {
      colorClasses = "bg-rose-50 text-rose-700 border-rose-200";
    }
  } else if (variant === "commission") {
    if (norm === "paid" || norm === "lunas" || norm === "disetor") {
      colorClasses = "bg-emerald-50 text-emerald-700 border-emerald-200";
    } else if (norm === "pending" || norm === "menunggu") {
      colorClasses = "bg-amber-50 text-amber-700 border-amber-200";
    } else if (norm === "hold" || norm === "tertahan") {
      colorClasses = "bg-rose-50 text-rose-700 border-rose-200";
    }
  } else {
    // General fallback mapping
    if (["selesai", "lunas", "aktif", "paid", "success"].includes(norm)) {
      colorClasses = "bg-emerald-50 text-emerald-700 border-emerald-200";
    } else if (["proses", "in_progress", "pengerjaan"].includes(norm)) {
      colorClasses = "bg-blue-50 text-blue-700 border-blue-200";
    } else if (["menunggu", "pending", "sebagian"].includes(norm)) {
      colorClasses = "bg-amber-50 text-amber-700 border-amber-200";
    } else if (["batal", "belum lunas", "hold", "failed", "unpaid"].includes(norm)) {
      colorClasses = "bg-rose-50 text-rose-700 border-rose-200";
    }
  }

  const sizeClasses =
    size === "xs"
      ? "px-1.5 py-0.5 text-[10px]"
      : size === "md"
      ? "px-3 py-1 text-xs"
      : "px-2 py-0.5 text-[11px]";

  return (
    <span
      className={`inline-flex items-center font-medium rounded-full border ${sizeClasses} ${colorClasses} ${className}`}
    >
      {status}
    </span>
  );
}
