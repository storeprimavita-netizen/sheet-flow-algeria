import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

const local = /^http:\/\/(?:127\.0\.0\.1|localhost):/.test(process.env.LOCAL_SUPABASE_URL ?? "");
describe.skipIf(!local)("store checkout transactions on local Postgres",()=>{
  for (const [name,script] of [
    ["exact accepted order, replay, stale prices and restricted grants","check-store-checkout.sql"],
    ["mixed offer checkout, stock, return and same-store replacement","check-store-fulfillment.sql"],
  ]) {
    test(name,()=>{
      const output = execFileSync("docker",["exec","-i","supabase_db_mnw-erp","psql","-U","postgres","-d","postgres"],{
        input:readFileSync("scripts/"+script,"utf8"),encoding:"utf8",
      });
      expect(output).toMatch(/BEGIN\s+DO\s+ROLLBACK/);
    });
  }
});
