"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminProfile } from "@/lib/rbac";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { domainHostname, proveDomain } from "@/lib/store/domains";

export async function domainAction(input: unknown) {
  const { workspaceId } = await requireAdminProfile();
  const fields = z
    .discriminatedUnion("action", [
      z
        .object({
          action: z.literal("request"),
          store: z.uuid(),
          host: z.string().max(254),
        })
        .strict(),
      z
        .object({
          action: z.enum(["verify", "deactivate", "remove"]),
          store: z.uuid(),
          id: z.uuid(),
        })
        .strict(),
    ])
    .safeParse(input);
  if (!fields.success) return "invalid" as const;
  const data = fields.data,
    db = await createClient();
  const owner = await db
    .from("stores")
    .select("id")
    .eq("workspace_id", workspaceId)
    .eq("id", data.store)
    .maybeSingle();
  if (!owner.data || owner.error) return "invalid" as const;
  if (data.action === "request") {
    const hostname = domainHostname(data.host);
    if (!hostname) return "invalid" as const;
    const saved = await db
      .from("store_domains")
      .insert({ workspace_id: workspaceId, store_id: data.store, hostname });
    if (saved.error)
      return saved.error.code === "23505"
        ? ("conflict" as const)
        : ("failed" as const);
  } else {
    const found = await db
      .from("store_domains")
      .select("id,hostname,challenge,verified_at")
      .eq("id", data.id)
      .eq("workspace_id", workspaceId)
      .eq("store_id", data.store)
      .maybeSingle();
    if (!found.data || found.error) return "invalid" as const;
    if (data.action === "verify" && !found.data.verified_at) {
      const result = await proveDomain(await createAdminClient(), {
        id: data.id,
        hostname: found.data.hostname,
        challenge: found.data.challenge,
        storeId: data.store,
        workspaceId,
      });
      if (result !== "verified") return result;
    } else if (data.action === "deactivate") {
      const result = await db.rpc("deactivate_store_domain", {
        p_id: data.id,
        p_store: data.store,
      });
      if (result.error || !result.data) return "failed" as const;
    } else if (data.action === "remove") {
      const result = await db
        .from("store_domains")
        .delete()
        .eq("id", data.id)
        .eq("workspace_id", workspaceId)
        .eq("store_id", data.store)
        .select("id");
      if (result.error || !result.data.length) return "failed" as const;
    }
  }
  revalidatePath("/app/store/settings/domains");
  return "saved" as const;
}
