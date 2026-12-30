"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

interface LoadSampleDatasetButtonProps {
  variant?: "secondary" | "outline" | "default";
  size?: "default" | "sm";
  label?: string;
  onLoaded?: () => void;
}

export function LoadSampleDatasetButton({
  variant = "outline",
  size = "default",
  label = "Load sample bills & tariff",
  onLoaded,
}: LoadSampleDatasetButtonProps) {
  const router = useRouter();
  const { pushToast } = useToast();
  const [loading, setLoading] = React.useState(false);

  async function handleSeed() {
    setLoading(true);
    try {
      const res = await fetch("/api/v1/demo-seed", { method: "POST" });
      const body = (await res.json()) as {
        message?: string;
        error?: { message?: string };
      };

      if (!res.ok) {
        pushToast({
          title: "Could not load sample data",
          description: body.error?.message ?? "Please try again.",
          tone: "error",
        });
        return;
      }

      pushToast({
        title: "Sample dataset ready",
        description:
          body.message ??
          "Loaded sample verified bills, anomaly baseline, and default tariff.",
        tone: "success",
      });

      if (onLoaded) {
        onLoaded();
      } else {
        router.refresh();
      }
    } catch {
      pushToast({
        title: "Network error",
        description: "Unable to load sample data right now.",
        tone: "error",
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      onClick={handleSeed}
      disabled={loading}
    >
      <Sparkles className="h-4 w-4 text-[var(--ww-accent)]" aria-hidden="true" />
      {loading ? "Loading sample data..." : label}
    </Button>
  );
}
