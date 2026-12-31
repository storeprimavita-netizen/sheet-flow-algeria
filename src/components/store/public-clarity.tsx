import { getPublicClarity } from "@/lib/store/clarity";
import { ClarityTracking } from "./clarity-tracking";
import { Suspense } from "react";

/** Mount inside an already validated page, keeping existing not-found layout boundaries intact. */
export function PublicClarity({ store }: { store: string }) {
  return <Suspense fallback={null}><LoadedClarity store={store} /></Suspense>;
}

async function LoadedClarity({ store }: { store: string }) {
  let project: string | null = null;
  try { project = await getPublicClarity(store); } catch { /* Analytics cannot make checkout unavailable. */ }
  return project ? <ClarityTracking key={store} store={store} project={project}
    production={process.env.VERCEL === "1" && process.env.VERCEL_ENV === "production"} /> : null;
}
