import { beforeEach, expect, test, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  profile: vi.fn(), client: vi.fn(), admin: vi.fn(), from: vi.fn(),
  rpc: vi.fn(), proof: vi.fn(), revalidate: vi.fn(),
}));
vi.mock("@/lib/rbac", () => ({ requireAdminProfile: mocks.profile }));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.client }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: mocks.admin }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));
vi.mock("@/lib/store/domains", async original => ({
  ...await original<typeof import("@/lib/store/domains")>(),
  proveDomain: mocks.proof,
}));
import { domainAction } from "./actions";

const store = "00000000-0000-4000-8000-000000000001";
const id = "00000000-0000-4000-8000-000000000002";
const challenge = "00000000-0000-4000-8000-000000000003";
function read(data: unknown) {
  const query = { select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), maybeSingle: vi.fn() };
  query.maybeSingle.mockResolvedValue({ data, error: null });
  return query;
}
beforeEach(() => {
  vi.clearAllMocks();
  mocks.profile.mockResolvedValue({ role: "admin", workspaceId: "workspace" });
  mocks.client.mockResolvedValue({ from: mocks.from, rpc: mocks.rpc });
  mocks.admin.mockResolvedValue({});
});

test("role check precedes resource access", async () => {
  mocks.profile.mockRejectedValue(new Error("Forbidden"));
  await expect(domainAction({ action: "activate", store, id })).rejects.toThrow("Forbidden");
  expect(mocks.client).not.toHaveBeenCalled();
  expect(mocks.admin).not.toHaveBeenCalled();
});
test("unexpected TLS attestation inputs cannot enter the action boundary", async () => {
  expect(await domainAction({ action: "attest", store, id, tls_ready_at: "now" })).toBe("invalid");
  expect(await domainAction({ action: "request", store, host: "shop.merchant.dz", workspace_id: "foreign" })).toBe("invalid");
  expect(mocks.client).not.toHaveBeenCalled();
});
test("foreign store and mismatched domain ID never reach privileged DNS verification", async () => {
  mocks.from.mockReturnValueOnce(read(null));
  expect(await domainAction({ action: "verify", store, id })).toBe("invalid");
  mocks.from.mockReturnValueOnce(read({ id: store })).mockReturnValueOnce(read(null));
  expect(await domainAction({ action: "verify", store, id })).toBe("invalid");
  expect(mocks.admin).not.toHaveBeenCalled();
  expect(mocks.proof).not.toHaveBeenCalled();
});
test("DNS verification receives only stored identity after workspace checks", async () => {
  const ownership = read({ id: store });
  const domain = read({ id, hostname: "shop.merchant.dz", challenge });
  mocks.from.mockReturnValueOnce(ownership).mockReturnValueOnce(domain);
  mocks.proof.mockResolvedValue("verified");
  expect(await domainAction({ action: "verify", store, id })).toBe("saved");
  expect(ownership.eq).toHaveBeenCalledWith("workspace_id", "workspace");
  expect(domain.eq).toHaveBeenCalledWith("workspace_id", "workspace");
  expect(domain.eq).toHaveBeenCalledWith("store_id", store);
  expect(mocks.proof).toHaveBeenCalledWith({}, { id, hostname: "shop.merchant.dz", challenge, storeId: store, workspaceId: "workspace" });
});
test("activation reports stale proofs and refreshes only after the scoped RPC succeeds", async () => {
  mocks.from.mockImplementation(table => table === "stores" ? read({ id: store }) : read({ id, hostname: "shop.merchant.dz", challenge }));
  mocks.rpc.mockResolvedValueOnce({ data: false, error: null }).mockResolvedValueOnce({ data: true, error: null });
  expect(await domainAction({ action: "activate", store, id })).toBe("notReady");
  expect(mocks.revalidate).not.toHaveBeenCalled();
  expect(await domainAction({ action: "activate", store, id })).toBe("saved");
  expect(mocks.rpc).toHaveBeenCalledWith("activate_store_domain", { p_id: id, p_store: store });
  expect(mocks.revalidate).toHaveBeenCalledWith("/app/store/settings/domains");
});
