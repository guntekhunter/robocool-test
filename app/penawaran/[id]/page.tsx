import { Suspense } from "react";
import OversDetail from "./OversDetail";

export default function Page() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#f5f7fa]">
          <p className="text-sm text-slate-400">Memuat penawaran…</p>
        </div>
      }
    >
      <OversDetail />
    </Suspense>
  );
}
