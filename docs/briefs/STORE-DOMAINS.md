# Custom domain lifecycle

Status is PARTIALLY COMPLETE. Local database and fixture tests pass. Hosting-provider domain registration, public DNS and certificate provisioning remain externally unverified.

## Ownership and scope

An active workspace administrator chooses a store and requests a normalized hostname. The page lists only that workspace's stores and domain rows. Invalid hostnames, IPs, private/reserved suffixes and application deployment hosts are rejected. Unverified claims do not reserve a hostname globally. A unique verified-host index plus serialized proof recording permits one verified owner at a time.

The backend checks an exact TXT value at _mnw-store.<hostname>. TXT fragments within one record are joined. A timeout, missing record or mismatch makes no ownership change. Recording binds the row ID, workspace, store, hostname and current challenge. A reset rotates the challenge and invalidates an in-flight response.

A successful current proof lasts 30 days. Another correctly proven claim can release an expired prior claim in the same transaction. The former claim loses routing and its challenge rotates. Existing unknown expiry data is displayed as unrecorded; activation requires a current expiry.

## Certificate provisioning and activation

The deployment operator attaches the hostname to the hosting provider, configures the provider's required DNS records and obtains a valid certificate. Those external steps require provider access and owner DNS control. No actual provider operation was performed in this task.

The service-only attest_store_domain_tls RPC records ready, failed or revoked outcomes against the exact domain ID, hostname and current challenge. A ready result requires current DNS proof, a future certificate expiry, a provider identifier and a bounded certificate/deployment evidence reference. Workspace administrators cannot write or call the certificate attestation boundary. The evidence reference must contain no credential or token.

After readiness is recorded, the store administrator explicitly activates the hostname. The activation transaction verifies current proof and certificate expiry. A configured hostname cannot route until activation. Resolution requires active state, current proof/certificate, ready TLS status and a live store. Expiry and revocation fail closed.

Deactivation stops routing while retaining current proofs for reactivation. Reset clears proofs, certificate metadata and activation, releases verified ownership and issues a new challenge. Removal deletes the scoped request and immediately stops resolution. Both reset and removal have explicit confirmation in the admin interface. Configuration changes use the existing audited row history.

## Operator procedure

1. Obtain the merchant's registrar and hosting-provider authorization. Register or select the hostname using that provider.
2. Add the hostname to the deployment and configure DNS according to the hosting provider.
3. Have the merchant add the displayed TXT ownership record and check it from the admin page.
4. Inspect the provider's issued certificate for the exact hostname and record its actual expiry and non-secret evidence reference.
5. Call attest_store_domain_tls using a backend service role with domain ID, hostname, current challenge, ready outcome, certificate expiry, provider and evidence. The operation is local-only during development. A production database call retains owner authorization requirements.
6. The merchant activates the ready domain. Verify HTTPS, store routing, checkout, receipt and deactivation at the actual public hostname.
7. Record renewed certificate data before expiry. A revoked or failed provider result must be attested promptly. Refresh DNS proof before its displayed expiry.

No operator test may mark a real certificate ready merely because a TLS timestamp exists. The synthetic fixture provider/evidence used by tests establishes database behavior only.

## Routing and application compatibility

The proxy validates exact host syntax and catches invalid port parsing. Canonical application requests have internal domain headers removed. A verified, TLS-ready active hostname maps public storefront pages to its store. Other stores' /s paths, app login/auth pages, webhooks and admin cron routes are refused on custom hosts. Only the required public checkout/tracking APIs and static assets are allowed.

Checkout and recovery compare the custom host's exact HTTPS origin and store identity. Relative navigation and receipt paths remain on the merchant hostname. Cookies are host-scoped, and the private receipt still needs its signed HttpOnly proof. Canonical application and existing webhook paths retain their established routes.

## Verification evidence

- domains.test.ts and domain-routing.test.ts passed six fixture tests covering normalized hosts, exact DNS fragments, immutable proof identity, stale challenge, unavailable DNS, expiry readiness, malformed Host ports, routing boundaries and checkout origin checks.
- domains.rls.test.ts passed five actual local Postgres tests. Directory visibility remained covered. Domain cases exercised foreign workspace/anonymous/role-downgrade denial, prohibited client attestation, explicit activation, deactivation/reactivation, operator revocation, reset, expiry, concurrent proof claims and transfer of an expired claim.
- All database fixtures used synthetic hostnames and injected DNS responses. They were cleaned through the workspace test helper.
- Migration 00123 was applied locally by the coordinating agent and database types regenerated through the project workflow.
- Domain server-action tests passed five authorization cases: rejected unexpected certificate fields, foreign store/domain IDs, guarded service-client creation, immutable verification identity and readiness-gated activation.
- Combined local domain, routing, server-action and checkout database run: 22 passed / 0 skipped across five files. The custom-host checkout test uses an APP_URL different from the merchant hostname.
- domain-http.test.ts passed four actual HTTP cases twice against the mandated shared dev-up server at http://localhost:3000 (4.01s and 4.75s). Synthetic Host headers exercised the real Next proxy/matcher, active storefront mapping, foreign/private/unverified refusal, custom HTTPS-origin acceptance, wrong-origin rejection, forged canonical metadata removal, quote/submit/repeated submit yielding exactly one persisted order, private receipt isolation and deactivation. No external DNS resolution or real certificate was represented as verified.
- Initial cold development route compilation exceeded the unchanged five-second test timeout. Existing server logs showed route compilation work; warmed reruns passed without changing timeouts or assertions. A test fixture was corrected to supply the existing required stop-desk fee, and the missing-cookie receipt assertion was aligned to its actual HTTP 404 handler rather than an RSC-specific marker.
- TypeScript noEmit passed; translation parity passed with 2,250 keys per locale at the recorded revision.
- Screenshot self-critique remains BLOCKED: computer-use inventory exposed native Chrome only, and binding its observed window timed out after 111 seconds before a usable state. No browser screenshot or visual acceptance is claimed. Actual HTTP checks do not substitute for visual review.
- External public DNS, provider registration and TLS issuance remain BLOCKED by merchant/provider access. Production domain activation is not verified.
