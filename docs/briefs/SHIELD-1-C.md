# SHIELD-1-C — Administrator conversion of captured submissions

risk: high · surface: ui,security · lane: store · status: design awaiting independent review

## Existing requirement and boundary

D80 explicitly permits an administrator to convert a blocked checkout into an order. The00137 slice implements public same-request acceptance after unblock/expiry, but it does not implement administrator conversion while preserving the IP block. Releasing the whole IP merely to create one order is not an acceptable substitute. Optional hold is another mandatory slice and remains separate.

Use checkout_sessions and the existing transactional pricing/stock/customer/order/line/receipt machinery. Do not create a parallel checkout implementation, reuse stale captured prices, manufacture marketing consent or expose an administrative bypass in a public request.

## Proposed transaction design for review

1. Preview is administrator-authenticated and explicitly store/workspace/session scoped. Read the captured normalized buyer/selection, fetch the current published page/product/form and use the existing quote calculation. Display current quantities, prices, delivery and differences from the historical snapshot. A snapshot with missing products, invalid options or unavailable stock fails safely. No mutation occurs during preview.
2. Confirm takes a stable captured-session identity and expected version. The authenticated RPC derives active administrator/workspace itself. It obtains the same store/request advisory lock before locking the captured row, then the same IP/catalog/variant lock order. Reject foreign/nested identifiers before returning buyer details.
3. Extract the current implementation once into a private internal transaction function if needed. The public service-only wrapper always selects ordinary admission; the new administrator wrapper selects only the one scoped captured conversion after rechecking the active session role. No frontend-supplied mode, actor, workspace, IP, buyer or price can grant conversion authority. Keep private helper execution/grants explicit and the public RPC surface unambiguous.
4. The conversion path uses the capture's original request and digest. It revalidates current SQL pricing/stock/form rules and commits the customer/order/lines/private answers/receipt/converted link atomically. Public admission still enforces its existing IP/phone limits. Administrative admission must be reviewed against the existing explicit manual-order authority; do not accidentally make repeated public requests privileged.
5. Preserve the current IP block and its expiry/count evidence. Do not silently unblock other customers. Record the authenticated conversion actor, previous/new capture state and order identifier without leaking request proofs or buyer details into general logs. Keep order/shipment states and D28 calculations unchanged.
6. Lost acknowledgements, repeated clicks, a different process and simultaneous administrator/public requests must resolve the one existing order. A converted capture whose order was later removed must not recreate it. A stale expected version produces a conflict, not a fresh UUID/order.
7. Captured submissions currently retain no marketing attribution. Do not infer consent from a later admin click or send ad events. Any extension to retain an opted-in attribution snapshot requires explicit privacy/schema review; absent such evidence, conversion remains untracked externally. Ordinary checkout Purchase behavior is unchanged.

## Verification before acceptance

- Actual database races: two administrators, administrator versus public retry in both acquisition orders, expiry/unblock races and post-restart retry. Exactly one parent/receipt/line set and one conversion audit transition.
- Changed current price/offer/form/stock/page status rejects or requires a new preview, with no partial order or capture mutation. Force a late constraint failure and verify rollback.
- Anonymous users, both agent roles, inactive admins and foreign workspace/store/session substitutions are rejected. Direct public context flags cannot request the conversion path. Verify helper grants, search paths and generated types from a genuine fresh replay.
- Confirm that conversion does not remove the active IP block, expose the customer receipt proof, expand agent rights, change money formulas or fabricate consent/Purchase delivery.
- UI: current-versus-captured preview, explicit confirmation, pending/conflict/error/retry/converted states, scoped order link, EN/AR, themes and mobile screenshots. Browser-origin authorization currently blocks local visual verification and must be resolved through its normal approval path.

Independent security review must approve this design before implementing the high-risk helper extraction. No migration number is reserved by this document, and no conversion implementation or completion is claimed. Final review capacity was interrupted by workspace-credit exhaustion; other independent implementation and verification can continue.
