import { Zap } from "lucide-react";
import { ClerkLoadingPlaceholder } from "@/components/auth/clerk-auth-frame";

export default function LoginLoading() {
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-[var(--background)] px-4 py-12">
      <div className="mb-6 flex items-center gap-2.5">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border)] bg-[#08090B] text-[#CDF22B]">
          <Zap className="h-5 w-5" aria-hidden="true" />
        </span>
        <span className="text-xl font-semibold tracking-tight text-[var(--ww-text)]">
          WattWise
        </span>
      </div>
      <div className="w-full max-w-md">
        <ClerkLoadingPlaceholder />
      </div>
    </div>
  );
}
