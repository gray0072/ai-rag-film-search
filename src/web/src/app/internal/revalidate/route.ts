import { timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import { expiresAtOnce, tagsToRevalidate } from "@/server/cache";
import { revalidateSecret } from "@/server/config";

/**
 * `POST /internal/revalidate` (I24, spec 11 §4, FR-SEO-10): the API and the Worker call it after a TMDB import, a seed
 * load or a reindex, with the shared secret as a bearer token and `{ movies: [ids] }` or `{ catalog: true }`.
 * - `movie:{id}` expires at once (`expire: 0`): the next request of that movie's page renders it with fresh data.
 * - `movies`, `collections` and `catalog` are marked stale (`"max"`): the next request of a page that uses them still gets the cached
 *   page and refreshes it in the background, so the request after it is fresh. Every movie page uses `movies` (slug
 *   lookup, similar movies): expiring it at once would make every page wait for the API, and fail while it is down.
 * Not routed by Caddy: only the services inside the network reach it (deploy/Caddyfile).
 */
export async function POST(request: Request) {
  if (!authorized(request.headers.get("authorization"))) {
    return Response.json({ title: "Unauthorized", status: 401 }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    body = undefined;
  }
  const tags = tagsToRevalidate(body);
  if (!tags) {
    return Response.json({ title: "Bad Request", status: 400 }, { status: 400 });
  }

  for (const tag of tags) {
    revalidateTag(tag, expiresAtOnce(tag) ? { expire: 0 } : "max");
  }
  return Response.json({ revalidated: tags });
}

function authorized(header: string | null): boolean {
  const secret = revalidateSecret();
  const token = header?.startsWith("Bearer ") ? header.slice("Bearer ".length) : undefined;
  if (!secret || !token) {
    return false;
  }
  const expected = Buffer.from(secret);
  const actual = Buffer.from(token);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
