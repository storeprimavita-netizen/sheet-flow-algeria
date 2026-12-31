"use server";

import { revalidatePath } from "next/cache";
import { invalidateStorePublic } from "@/lib/store/invalidate";
import { saveMetaSettings } from "@/lib/integrations/meta-admin";

export async function updateMetaSettings(storeId: string, updatedAt: string | null, _previous: string, form: FormData) {
  const result = await saveMetaSettings({
    storeId,
    updatedAt,
    datasetId: form.get("dataset"),
    graphVersion: form.get("version"),
    enabled: form.get("enabled") === "on",
    lifecycle: form.get("lifecycle") === "on",
    purchaseTrigger: form.get("trigger"),
    accessToken: form.get("token") ?? "",
    testEventCode: form.get("code") ?? "",
    clearTestCode: form.get("clearCode") === "on",
  });
  if (result === "saved") {
    invalidateStorePublic();
    revalidatePath("/app/store/tracking");
  }
  return result;
}
