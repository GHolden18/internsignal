// InternSignal `hit`: logs one cookie-free site event (page view, signup, checkout click, purchase).
// Stores no IP, user agent, email or visitor id: only the page, the ?src= tag, the referring site's host.
// Deployed with verify_jwt off; the site calls it with navigator.sendBeacon (text/plain, no preflight).
import { createClient } from "jsr:@supabase/supabase-js@2";
import { limiter } from "../_shared/limit.ts";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const KINDS = new Set(["view", "signup", "checkout_click", "purchase", "confirm"]);
const PRODUCTS = new Set(["trial", "playbook", "bundle", "season", "monthly"]);
const allowed = limiter(60); // a minute. A real visitor sends a few
const ORIGINS = new Set(["https://internsignal.com", "https://www.internsignal.com"]);
const tag = (v: unknown) => {
  const s = String(v ?? "").trim().toLowerCase().slice(0, 80);
  return /^[a-z0-9][a-z0-9._-]*$/.test(s) ? s : null;
};

Deno.serve(async (req) => {
  const origin = req.headers.get("origin") ?? "";
  const cors = { "Access-Control-Allow-Origin": ORIGINS.has(origin) ? origin : "https://internsignal.com", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "content-type", Vary: "Origin" };
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return new Response("POST only", { status: 405, headers: cors });
  // Only count events sent from the site itself.
  if (origin && !ORIGINS.has(origin)) return new Response(null, { status: 204, headers: cors });
  if (!allowed(req)) return new Response(null, { status: 429, headers: cors });
  let b: Record<string, unknown>;
  try { b = JSON.parse((await req.text()).slice(0, 2000)); } catch { return new Response("bad json", { status: 400, headers: cors }); }
  const kind = String(b.k ?? "");
  if (!KINDS.has(kind)) return new Response("bad kind", { status: 400, headers: cors });
  let path = String(b.p ?? "/").slice(0, 200);
  if (!path.startsWith("/")) path = "/";
  const host = String(b.r ?? "").toLowerCase().slice(0, 100);
  const row = {
    kind,
    path,
    src: tag(b.s),
    first_src: tag(b.f),
    ref_host: /^[a-z0-9.-]+$/.test(host) && host !== "internsignal.com" && host !== "www.internsignal.com" ? host : null,
    product: PRODUCTS.has(String(b.x)) ? String(b.x) : null,
  };
  const { error } = await db.from("site_events").insert(row);
  if (error) console.error(error.message);
  return new Response(null, { status: 204, headers: cors });
});
