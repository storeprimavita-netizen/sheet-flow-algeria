export type DomainReadiness = {
  active: boolean;
  verified_at: string | null;
  verified_expires_at: string | null;
  tls_ready_at: string | null;
  tls_expires_at: string | null;
  tls_status: string;
};

export function domainReadiness(row: DomainReadiness, now = Date.now()) {
  if (!row.verified_at) return "pending";
  if (row.verified_expires_at && Date.parse(row.verified_expires_at) <= now) return "ownershipExpired";
  if (row.tls_status === "revoked") return "tlsRevoked";
  if (row.tls_status === "failed") return "tlsFailed";
  if (!row.tls_ready_at || row.tls_status !== "ready") return "tlsPending";
  if (row.tls_expires_at && Date.parse(row.tls_expires_at) <= now) return "tlsExpired";
  return row.active ? "active" : "ready";
}

export function canActivateDomain(row: DomainReadiness, now = Date.now()) {
  return !!row.verified_at && !!row.verified_expires_at && Date.parse(row.verified_expires_at) > now
    && row.tls_status === "ready" && !!row.tls_ready_at
    && !!row.tls_expires_at && Date.parse(row.tls_expires_at) > now;
}
