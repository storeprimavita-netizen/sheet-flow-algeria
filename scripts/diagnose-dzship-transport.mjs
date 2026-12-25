// Read-only sandbox rate diagnostics. No credentials, parcels, retries or machine settings.
import { lookup } from "node:dns/promises";
import { getDefaultResultOrder } from "node:dns";
import { getDefaultAutoSelectFamily } from "node:net";
import https from "node:https";
import { gunzipSync, inflateSync, brotliDecompressSync } from "node:zlib";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const url = "https://freeship.dzbuild.com/v1/rates";
const payload = JSON.stringify({ courier: "sandbox", query: { toWilaya: 16, deliveryType: "home" } });
const headers = { "Content-Type": "application/json", Accept: "application/json", "User-Agent": "node" };
const classify = (status, body) => {
  if (status === 401 || status === 403) return "http_auth_or_edge_rejection";
  if (status === 400 || status === 422) return "provider_validation";
  if (status === 429) return "rate_limited";
  if (status < 200 || status >= 300) return "http_failure";
  try {
    const value = JSON.parse(body);
    return typeof value.deliveryFee === "number" && value.currency === "DZD" &&
      (value.returnFee === undefined || typeof value.returnFee === "number") ? "valid_rate" : "response_schema";
  } catch { return "response_parsing"; }
};
const errorCode = (error) => String(error.cause?.code ?? error.code ?? error.name).replace(/[^a-zA-Z0-9_-]/g, "");
const results = [];

async function fetchProbe() {
  const started = performance.now();
  try {
    const response = await fetch(url, { method: "POST", redirect: "error", cache: "no-store", headers,
      body: payload, signal: AbortSignal.timeout(30000) });
    const body = await response.text();
    results.push({ client: "application-fetch", status: response.status, result: classify(response.status, body), totalMs: performance.now()-started });
  } catch (error) { results.push({ client: "application-fetch", result: "transport", code: errorCode(error), totalMs: performance.now()-started }); }
}

async function nativeProbe() {
  const started = performance.now(); const timings = {};
  await new Promise((resolve) => {
    let settled = false;
    const finish = (result) => { if (!settled) { settled = true; results.push(result); resolve(); } };
    const request = https.request(url, { method: "POST", headers, signal: AbortSignal.timeout(30000),
      ALPNProtocols: ["http/1.1"] }, (response) => {
      timings.firstByteMs = performance.now()-started;
      const chunks = []; let size = 0;
      response.on("data", (chunk) => { size += chunk.length; if (size>65536) request.destroy(new Error("response_too_large")); else chunks.push(chunk); });
      response.on("error", (error) => finish({ client: "node-https", result: "transport", code: errorCode(error), ...timings, totalMs: performance.now()-started }));
      response.on("end", () => {
        let body = Buffer.concat(chunks);
        try {
          if (response.headers["content-encoding"] === "gzip") body = gunzipSync(body);
          if (response.headers["content-encoding"] === "deflate") body = inflateSync(body);
          if (response.headers["content-encoding"] === "br") body = brotliDecompressSync(body);
          finish({ client: "node-https", status: response.statusCode, result: classify(response.statusCode, body.toString("utf8")), ...timings, totalMs: performance.now()-started });
        } catch { finish({ client: "node-https", result: "response_decoding", ...timings }); }
      });
    });
    request.on("socket", (socket) => {
      socket.on("lookup", (_error, _address, family) => { timings.lookupMs = performance.now()-started; timings.family = family; });
      socket.on("connect", () => { timings.connectMs = performance.now()-started; });
      socket.on("secureConnect", () => { timings.tlsMs = performance.now()-started; timings.tlsAuthorized = socket.authorized; });
    });
    request.on("error", (error) => finish({ client: "node-https", result: "transport", code: errorCode(error), ...timings, totalMs: performance.now()-started }));
    request.end(payload);
  });
}

async function curlProbe() {
  let stdout = ""; let failure;
  try {
    ({ stdout } = await promisify(execFile)(process.platform === "win32" ? "curl.exe" : "curl", [
      "--silent", "--show-error", "--http1.1", "--max-time", "30", "--request", "POST",
      ...Object.entries(headers).flatMap(([key,value]) => ["--header", `${key}: ${value}`]),
      "--data-binary", payload, "--write-out", "\n__CURL_META__%{json}", url,
    ], { maxBuffer: 1048576 }));
  } catch (error) { stdout = String(error.stdout ?? ""); failure = errorCode(error); }
  const marker = stdout.lastIndexOf("\n__CURL_META__");
  try {
    const metadata = JSON.parse(stdout.slice(marker+14));
    results.push({ client: "curl-http1.1", status: metadata.http_code, result: metadata.http_code ? classify(metadata.http_code, stdout.slice(0,marker)) : "transport",
      code: failure, lookupMs: metadata.time_namelookup*1000, connectMs: metadata.time_connect*1000,
      tlsMs: metadata.time_appconnect*1000, totalMs: metadata.time_total*1000 });
  } catch { results.push({ client: "curl-http1.1", result: "tooling_or_transport", code: failure ?? "metadata_unavailable" }); }
}

const dnsStart = performance.now(); let dns;
try { dns = { lookupMs: performance.now()-dnsStart, families: (await lookup("freeship.dzbuild.com", { all: true })).map((row) => row.family) }; dns.lookupMs = performance.now()-dnsStart; }
catch (error) { dns = { lookupMs: performance.now()-dnsStart, code: errorCode(error) }; }
for (const probe of process.argv.includes("--reverse") ? [curlProbe,nativeProbe,fetchProbe] : [fetchProbe,nativeProbe,curlProbe]) await probe();
console.log(JSON.stringify({ request: { url, method: "POST", body: JSON.parse(payload), headers, credentials: "none" },
  runtime: { node: process.version, openssl: process.versions.openssl, dnsOrder: getDefaultResultOrder(), autoSelectFamily: getDefaultAutoSelectFamily(),
    proxyEnvironmentConfigured: !!(process.env.HTTPS_PROXY || process.env.HTTP_PROXY) }, dns, results }, null, 2));
