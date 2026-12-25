import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { z } from "zod";

const envelope = z.object({ iv: z.string(), tag: z.string(), data: z.string() });
const credentials = z.record(z.string(), z.string().min(1));

function key(version: string): Buffer {
  if (!/^[A-Z0-9_]{1,30}$/.test(version)) throw new Error("Invalid courier key version");
  const value = process.env[`COURIER_ENCRYPTION_KEY_${version}`];
  if (!value || !/^[a-f0-9]{64}$/i.test(value)) throw new Error("Courier encryption key unavailable");
  return Buffer.from(value, "hex");
}

/** Bind authenticated ciphertext to its full tenant/store/courier identity. */
export function sealCourierCredentials(value: unknown, scope: string, version: string): string {
  const plain = credentials.parse(value);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(version), iv);
  cipher.setAAD(Buffer.from(scope));
  const data = Buffer.concat([cipher.update(JSON.stringify(plain), "utf8"), cipher.final()]);
  return JSON.stringify({ iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64"), data: data.toString("base64") });
}

export function openCourierCredentials(value: string, scope: string, version: string): Record<string, string> {
  const parsed = envelope.parse(JSON.parse(value));
  const decipher = createDecipheriv("aes-256-gcm", key(version), Buffer.from(parsed.iv, "base64"));
  decipher.setAAD(Buffer.from(scope));
  decipher.setAuthTag(Buffer.from(parsed.tag, "base64"));
  return credentials.parse(JSON.parse(Buffer.concat([
    decipher.update(Buffer.from(parsed.data, "base64")), decipher.final(),
  ]).toString("utf8")));
}
