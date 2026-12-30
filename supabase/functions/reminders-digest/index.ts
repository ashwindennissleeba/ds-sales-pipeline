// Supabase Edge Function: reminders-digest
// Emails each active user a daily digest of overdue and today's follow-ups, tender deadlines
// in the next 3 days, and vendor registrations expiring within their reminder window.
// Also marks lapsed vendor registrations as expired.
//
// REQUIRES (for email): `supabase secrets set RESEND_API_KEY=re_... DIGEST_FROM="Sales Pipeline <crm@yourdomain.com>"`
// Without RESEND_API_KEY the function still runs and returns the digest JSON (useful for testing).
import { createClient } from "npm:@supabase/supabase-js@2";

const fmt = (d: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Riyadh", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(d));

Deno.serve(async (req) => {
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  if ((req.headers.get("Authorization") ?? "") !== `Bearer ${serviceKey}`) return new Response("Forbidden", { status: 403 });
  const db = createClient(Deno.env.get("SUPABASE_URL")!, serviceKey);
  await db.rpc("expire_vendor_registrations");

  const endOfToday = new Date(); endOfToday.setUTCHours(20, 59, 59, 999); // 23:59 Riyadh (UTC+3)
  const in3 = new Date(Date.now() + 3 * 86400000).toISOString();

  const { data: users } = await db.from("profiles").select("id,email,full_name").eq("is_active", true);
  const { data: acts } = await db.from("activities").select("id,title,type,due_at,owner_id").eq("status", "pending").lte("due_at", endOfToday.toISOString()).order("due_at");
  const { data: tenders } = await db.from("tenders").select("id,ref_no,title,submission_deadline,owner_id").in("status", ["received", "in_estimation"]).lte("submission_deadline", in3).gte("submission_deadline", new Date().toISOString());

  const resendKey = Deno.env.get("RESEND_API_KEY");
  const from = Deno.env.get("DIGEST_FROM") ?? "Dennis Sleeba Sales Pipeline <onboarding@resend.dev>";
  const appUrl = Deno.env.get("APP_URL") ?? "";
  const results: unknown[] = [];

  for (const u of users ?? []) {
    const mine = (acts ?? []).filter((a) => a.owner_id === u.id);
    const myTenders = (tenders ?? []).filter((t) => t.owner_id === u.id);
    if (!mine.length && !myTenders.length) continue;
    const overdue = mine.filter((a) => new Date(a.due_at) < new Date());
    const today = mine.filter((a) => new Date(a.due_at) >= new Date());
    const li = (s: string, red = false) => `<li style="margin:4px 0;${red ? "color:#dc2626;font-weight:600" : ""}">${s}</li>`;
    const html = `<div style="font-family:Arial,sans-serif;color:#0b1f4b">
      <h2 style="color:#0b1f4b;margin:0">Dennis Sleeba Sales Pipeline</h2>
      <p style="color:#c8102e;margin:2px 0 16px">Connect. Follow Up. Convert. Grow.</p>
      <p>Good morning ${u.full_name ?? ""}, here is your follow-up digest.</p>
      ${overdue.length ? `<h3 style="color:#dc2626">Overdue (${overdue.length})</h3><ul>${overdue.map((a) => li(`${a.title} — due ${fmt(a.due_at)}`, true)).join("")}</ul>` : ""}
      ${today.length ? `<h3>Today (${today.length})</h3><ul>${today.map((a) => li(`${a.title} — ${fmt(a.due_at)}`)).join("")}</ul>` : ""}
      ${myTenders.length ? `<h3>Tender deadlines (next 3 days)</h3><ul>${myTenders.map((t) => li(`${t.ref_no} ${t.title} — ${fmt(t.submission_deadline)}`)).join("")}</ul>` : ""}
      ${appUrl ? `<p><a href="${appUrl}/follow-ups" style="background:#0b1f4b;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">Open follow-ups</a></p>` : ""}
    </div>`;
    if (resendKey && u.email) {
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from, to: u.email, subject: `Follow-ups: ${overdue.length} overdue, ${today.length} today`, html }),
      });
      results.push({ user: u.email, status: r.status });
    } else results.push({ user: u.email, overdue: overdue.length, today: today.length, tenders: myTenders.length, emailed: false });
  }
  return new Response(JSON.stringify({ ok: true, results }), { headers: { "Content-Type": "application/json" } });
});
