export function clarityAllowed(input: { production: boolean; consent: boolean; gpc: boolean; project: string; pathname: string }) {
  // Verified custom domains expose the same public routes without the /s/store prefix.
  const route = input.pathname.replace(/^\/s\/[^/]+(?=\/|$)/, "") || "/";
  const publicRoute = /^\/(?:[a-z0-9-]{2,40}|collections\/all|policies\/[a-z0-9-]{2,40})?\/?$/.test(route)
    && !["/app", "/api", "/login", "/auth", "/no-access"].includes(route.replace(/\/$/, ""));
  return input.production && input.consent && !input.gpc && /^[a-z0-9]{5,32}$/.test(input.project)
    && publicRoute;
}

type ClarityCall = ((...args: unknown[]) => void) & { q?: unknown[][] };
type Host = Window & { clarity?: ClarityCall; __mnwClarityProject?: string };

/** Called after hydration + explicit consent. Never inject arbitrary script URLs or identifiers. */
export function mountClarity(project: string, host: Host = window, doc: Document = document) {
  if (!/^[a-z0-9]{5,32}$/.test(project)) return () => {};
  // An existing runtime belongs to its original project for this document's lifetime.
  // Refuse cross-store reuse until a normal document navigation creates a clean runtime.
  if ((host.clarity && !host.__mnwClarityProject) ||
      (host.__mnwClarityProject && host.__mnwClarityProject !== project)) return () => {};
  let clarity: ClarityCall | undefined;
  let cancelled = false;
  let script: HTMLScriptElement | null = null;
  const load = () => {
    if (cancelled) return;
    const resumed = host.__mnwClarityProject === project;
    const queue: unknown[][] = [];
    clarity = host.clarity ?? Object.assign((...args: unknown[]) => { queue.push(args); }, { q: queue });
    host.clarity = clarity;
    host.__mnwClarityProject = project;
    clarity("consentv2", { analytics_Storage: "granted", ad_Storage: "denied" });
    if (resumed) { clarity("start"); return; }
    script = doc.createElement("script");
    script.async = true;
    script.fetchPriority = "low";
    script.referrerPolicy = "origin";
    script.src = "https://www.clarity.ms/tag/" + project;
    doc.head.appendChild(script);
  };
  // load is nonessential and runs in a later task after the page is interactive.
  const timer = host.setTimeout(load, 0);
  return () => {
    cancelled = true;
    host.clearTimeout(timer);
    script?.remove();
    // Consent denial alone allows cookieless collection; stop the runtime as well.
    if (clarity) {
      host.clarity?.("consentv2", { analytics_Storage: "denied", ad_Storage: "denied" });
      host.clarity?.("stop");
    }
  };
}
