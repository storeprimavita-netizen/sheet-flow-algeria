import "server-only";

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { z } from "zod";

const secretsSchema = z.object({
  accessToken: z.string().regex(/^[!-~]{1,4096}$/),
  testEventCode: z.string().regex(/^[\w-]{1,100}$/).optional(),
}).strict();

type Secrets = z.infer<typeof secretsSchema>;
type Scope = { workspaceId: string; storeId: string; datasetId: string };
const envelope = z.object({ iv: z.string(), tag: z.string(), data: z.string() }).strict();

function key(version: string) {
  if (!/^[A-Z0-9_]{1,30}$/.test(version)) throw new Error("Tracking key unavailable");
  const value = process.env["TRACKING_ENCRYPTION_KEY_" + version];
  if (!value || !/^[a-f0-9]{64}$/i.test(value)) throw new Error("Tracking key unavailable");
  return Buffer.from(value, "hex");
}

export function trackingEncryptionReady(): boolean {
  try {
    key(process.env.TRACKING_ENCRYPTION_ACTIVE_VERSION ?? "");
    return true;
  } catch {
    return false;
  }
}

function aad(scope: Scope, version: string) {
  return Buffer.from(JSON.stringify(["meta", scope.workspaceId, scope.storeId, scope.datasetId, version]));
}

export function sealTrackingSecrets(scope: Scope, input: Secrets) {
  const version = process.env.TRACKING_ENCRYPTION_ACTIVE_VERSION ?? "";
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(version), iv);
  cipher.setAAD(aad(scope, version));
  const data = Buffer.concat([cipher.update(JSON.stringify(secretsSchema.parse(input)), "utf8"), cipher.final()]);
  return {
    version,
    secret: JSON.stringify({ iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64"), data: data.toString("base64") }),
  };
}

export function openTrackingSecrets(scope: Scope, version: string, secret: string): Secrets {
  try {
    const blob = envelope.parse(JSON.parse(secret));
    const iv = Buffer.from(blob.iv, "base64");
    const tag = Buffer.from(blob.tag, "base64");
    if (iv.length !== 12 || tag.length !== 16) throw new Error("Invalid envelope");
    const decipher = createDecipheriv("aes-256-gcm", key(version), iv, { authTagLength: 16 });
    decipher.setAAD(aad(scope, version));
    decipher.setAuthTag(tag);
    const data = Buffer.concat([decipher.update(Buffer.from(blob.data, "base64")), decipher.final()]);
    return secretsSchema.parse(JSON.parse(data.toString("utf8")));
  } catch {
    throw new Error("Tracking credential unavailable");
  }
}
