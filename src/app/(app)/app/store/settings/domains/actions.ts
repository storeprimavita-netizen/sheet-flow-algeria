"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminProfile } from "@/lib/rbac";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { domainHostname, proveDomain } from "@/lib/store/domains";

const fields = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("request"),
    store: z.uuid(),
    host: z.string().max(254),
  }).strict(),
  z.object({
    action: z.enum(["verify", "activate", "deactivate", "reset", "remove"]),
    store: z.uuid(),
    id: z.uuid(),
  }).strict(),
]);

export async function domainAction(input: unknown) {
  const { workspaceId } = await requireAdminProfile();
  const parsed = fields.safeParse(input);
  if (!parsed.success) return "invalid" as const;
  const data = parsed.data;
  const db = await createClient();
  const owner = await db.from("stores").select("id")
    .eq("workspace_id", workspaceId).eq("id", data.store).maybeSingle();
  if (!owner.data || owner.error) return "invalid" as const;

  if (data.action === "request") {
    const hostname = domainHostname(data.host);
    if (!hostname) return "invalid" as const;
    const result = await db.from("store_domains").insert({
      workspace_id: workspaceId,
      store_id: data.store,
      hostname,
    });
    if (result.error) return result.error.code === "23505" ? "conflict" as const : "failed" as const;
  } else {
    const found = await db.from("store_domains")
      .select("id,hostname,challenge")
      .eq("id", data.id).eq("workspace_id", workspaceId).eq("store_id", data.store).maybeSingle();
    if (!found.data || found.error) return "invalid" as const;

    if (data.action === "verify") {
      const result = await proveDomain(await createAdminClient(), {
        id: data.id,
        hostname: found.data.hostname,
        challenge: found.data.challenge,
        storeId: data.store,
        workspaceId,
      });
      if (result !== "verified") return result;
    } else if (data.action === "remove") {
      const result = await db.from("store_domains").delete()
        .eq("id", data.id).eq("workspace_id", workspaceId).eq("store_id", data.store).select("id");
      if (result.error || !result.data.length) return "failed" as const;
    } else {
      const procedures = {
        activate: "activate_store_domain",
        deactivate: "deactivate_store_domain",
        reset: "reset_store_domain",
      } as const;
      const result = await db.rpc(procedures[data.action], { p_id: data.id, p_store: data.store });
      if (result.error) return "failed" as const;
      if (!result.data) return data.action === "activate" ? "notReady" as const : "changed" as const;
    }
  }
  revalidatePath("/app/store/settings/domains");
  return "saved" as const;
}
