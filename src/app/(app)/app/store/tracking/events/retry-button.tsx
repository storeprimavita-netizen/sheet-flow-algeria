"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { queueEventRetry } from "./actions";

export function RetryEventButton({ id, updatedAt }: { id: string; updatedAt: string }) {
  const t = useTranslations("trackingEvents");
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<"retried" | "retryUnavailable" | null>(null);
  async function retry() {
    setBusy(true);
    setResult(null);
    try {
      const saved = await queueEventRetry({ id, updatedAt });
      setResult(saved.ok ? "retried" : "retryUnavailable");
      if (saved.ok) router.refresh();
    } catch {
      setResult("retryUnavailable");
    } finally {
      setBusy(false);
    }
  }
  return <div className="space-y-2">
    <Button type="button" variant="outline" size="sm" disabled={busy} onClick={retry}>
      <RotateCw className="h-4 w-4" />{t(busy ? "retrying" : "retry")}
    </Button>
    {result && <p role="status" className="max-w-60 text-xs text-muted-foreground">{t(result)}</p>}
  </div>;
}
