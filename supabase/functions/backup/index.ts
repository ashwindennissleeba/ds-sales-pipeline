// Supabase Edge Function: backup
// Exports every CRM table to a JSON snapshot in the private `backups` storage bucket
// and records it in public.backups. Scheduled daily by pg_cron (see supabase/cron.sql),
// and can be triggered by an admin from Settings → Data.
// Uses the built-in SUPABASE_SERVICE_ROLE_KEY secret — no extra configuration.
import { createClient } from "npm:@supabase/supabase-js@2";

const TABLES = [
  "roles", "profiles", "categories", "companies", "contacts", "communications", "opportunities", "stage_history",
  "tenders", "quotation_revisions", "activities", "vendor_registrations", "awards", "documents", "targets", "ai_drafts",
];
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const admin = createClient(url, serviceKey);

  // Allow: cron (service-role bearer) or a signed-in admin
  const auth = req.headers.get("Authorization") ?? "";
  let kind = "scheduled";
  if (auth !== `Bearer ${serviceKey}`) {
    const userClient = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
    const { data: isAdmin } = await userClient.rpc("is_admin");
    if (!isAdmin) return new Response(JSON.stringify({ error: "Admins only" }), { status: 403, headers: cors });
    kind = "manual";
  }

  const snapshot: Record<string, unknown[]> = {};
  const counts: Record<string, number> = {};
  for (const t of TABLES) {
    const rows: unknown[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await admin.from(t).select("*").range(from, from + 999);
      if (error) return new Response(JSON.stringify({ error: `${t}: ${error.message}` }), { status: 500, headers: cors });
      rows.push(...(data ?? []));
      if (!data || data.length < 1000) break;
    }
    snapshot[t] = rows;
    counts[t] = rows.length;
  }
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const path = `${stamp.slice(0, 7)}/backup-${stamp}.json`;
  const body = JSON.stringify({ created_at: new Date().toISOString(), tables: snapshot });
  const { error: upErr } = await admin.storage.from("backups").upload(path, new Blob([body], { type: "application/json" }));
  if (upErr) return new Response(JSON.stringify({ error: upErr.message }), { status: 500, headers: cors });
  await admin.from("backups").insert({ storage_path: path, size_bytes: body.length, row_counts: counts, kind });

  // Retention: keep the most recent 60 backups
  const { data: old } = await admin.from("backups").select("id,storage_path").order("created_at", { ascending: false }).range(60, 500);
  if (old?.length) {
    await admin.storage.from("backups").remove(old.map((o) => o.storage_path));
    await admin.from("backups").delete().in("id", old.map((o) => o.id));
  }
  return new Response(JSON.stringify({ ok: true, path, counts }), { headers: { ...cors, "Content-Type": "application/json" } });
});
