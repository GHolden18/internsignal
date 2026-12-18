// Download link: checks the token, then returns the master PDF stamped with the
// buyer's email on every page. Master lives in private storage: playbook/master.pdf.
import { createClient } from "npm:@supabase/supabase-js@2";
import { stampPdf } from "../_shared/stamp.ts";
import { sha256Hex } from "../_shared/util.ts";

const env = (k: string) => Deno.env.get(k) ?? "";
// Supabase serves HTML from functions as plain text, so these messages are plain text.
const page = (title: string, msg: string, status: number) => new Response(
  `InternSignal\n\n${title}\n\n${msg}\n\nEmail founder@calsteadstudios.com from the address you bought with, and we'll send a fresh link.\n`,
  { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });

Deno.serve(async (req) => {
  const t = new URL(req.url).searchParams.get("t");
  if (!t || t.length < 20) return page("That link isn't valid", "The download link looks incomplete.", 400);
  const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
  const { data: o } = await db.from("playbook_orders").select("id, email, product, expires_at, downloads, max_downloads, stripe_session").eq("token_hash", await sha256Hex(t)).maybeSingle();
  if (!o || o.product === "season") return page("That link isn't valid", "We couldn't find this download.", 404);
  if (new Date(o.expires_at) < new Date()) return page("This link has expired", "Download links last 7 days.", 410);
  if (o.downloads >= o.max_downloads) return page("Download limit reached", "This link has been used the maximum number of times.", 429);

  const { data: file, error } = await db.storage.from("playbook").download("master.pdf");
  if (error || !file) { console.error(error); return page("Something went wrong", "The playbook file isn't available right now.", 503); }
  const ref = o.stripe_session.slice(-8).toUpperCase();
  const pdf = await stampPdf(new Uint8Array(await file.arrayBuffer()), o.email, ref);
  await db.from("playbook_orders").update({ downloads: o.downloads + 1 }).eq("id", o.id);
  return new Response(pdf, { headers: {
    "Content-Type": "application/pdf",
    "Content-Disposition": `attachment; filename="The Internship Playbook.pdf"`,
    "Cache-Control": "private, no-store",
  } });
});
