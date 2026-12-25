# DZShip transport comparison

`scripts/diagnose-dzship-transport.mjs` performs credential-free sandbox rate requests only. It compares application fetch, native Node HTTPS and curl with the same URL, JSON body, Content-Type, Accept, User-Agent, HTTP/1.1 intent and no authentication. All use a 30-second overall budget matching the existing application signal; the script never creates parcels, retries creation, changes machine DNS or changes application timeouts.

Request: POST https://freeship.dzbuild.com/v1/rates, courier sandbox, toWilaya 16, deliveryType home. Schema check matches deliveryFee numeric / currency DZD / optional numeric returnFee. Curl timing metadata and Node socket lookup/connect/TLS events distinguish transport failure from HTTP authentication, validation and response-decoding results. No outbound secret configuration or raw response body is logged.

## Current results

Node v22.21.1, OpenSSL 3.5.4, verbatim DNS order, automatic address-family selection enabled; no HTTP(S) proxy environment configured.

| Run order | Client | HTTP/result | Total | DNS/TLS evidence |
|---|---|---|---:|---|
| fetch→HTTPS→curl | fetch | 200 / valid_rate | 634 ms | Pre-run lookup 1,462 ms |
| same | HTTPS | 200 / valid_rate | 539 ms | IPv6; lookup 32 ms, TLS 205 ms, certificate authorized |
| same | curl | 200 / valid_rate | 823 ms | DNS 243 ms, TLS 632 ms |
| curl→HTTPS→fetch | curl | 200 / valid_rate | 881 ms | DNS 16 ms, TLS 434 ms |
| same | HTTPS | 200 / valid_rate | 701 ms | IPv6; lookup 17 ms, TLS 226 ms, certificate authorized |
| same | fetch | 200 / valid_rate | 814 ms | Pre-run lookup 8 ms |

Latest application sandbox lifecycle then passed: rates, stop desks, sandbox shipment creation, tracking/event persistence, PDF label, cancellation and unchanged order delivery status (1 opt-in test passed). No real courier called.

## Assessment

There is no currently reproduced URL/body/header/authentication/parsing discrepancy. Matching User-Agent and reversing client order did not produce rejection. Verified IPv6 TLS success contradicts a blanket conclusion that IPv6 or Node certificate validation is broken. Earlier failures were fetch transport failures before an HTTP response, with separate observed Node DNS lookup latency of 8,756 ms. This supports intermittent local connection setup as a contributor, but the exact cause of every historical timeout is not conclusively reproduced by the now-successful probes. No application transport rewrite, blind timeout increase or retry was introduced.

If it recurs, rerun the script while failing and retain only its safe timing/error-code output. Compare DNS/connect/TLS progression with platform networking diagnostics. Keep transport failures separate from HTTP authentication/provider validation and from any unknown creation outcome. A rate-fetch failure before the lifecycle's create step does not settle an unrelated pending creation.
