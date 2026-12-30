// Supabase Edge Function: ai-assistant
// Drafts emails / WhatsApp messages, summarises meetings, extracts business-card details,
// and writes management reports using the Anthropic Messages API.
//
// REQUIRES: `supabase secrets set ANTHROPIC_API_KEY=sk-ant-...`
// OPTIONAL: `supabase secrets set AI_MODEL=claude-sonnet-5-5`
//
// Nothing is ever sent from here — the app stores the output as a draft that a user must approve.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const COMPANY_CONTEXT = `You assist the business development team of an interior fit-out, MEP, civil works and general contracting company operating in Saudi Arabia and the GCC.
Clients include F&B brands, gyms, fashion retail, jewellery, hospitality, developers, automotive showrooms, consultants, shopping malls and commercial projects.
Write in a professional, warm, concise Gulf business tone. Currency is SAR. Dates are DD/MM/YYYY.
Never invent prices, dates, or commitments that are not in the provided context — use clear [placeholders] instead.`;

type Task = "email" | "whatsapp" | "meeting_summary" | "business_card" | "report";

const TASK_PROMPTS: Record<Task, string> = {
  email: `Draft a business email. Return JSON only: {"subject": string, "body": string}. Body is plain text with line breaks, signed with [Your Name] unless a sender name is given.`,
  whatsapp: `Draft a WhatsApp message. Keep it short (under 90 words), friendly and professional, no markdown, at most one emoji. Return JSON only: {"body": string}.`,
  meeting_summary: `Turn the meeting notes into a structured summary. Return JSON only: {"subject": string, "body": string} where body contains sections: Attendees, Key Discussion Points, Decisions, Action Items (owner – due date), Next Steps.`,
  business_card: `Extract the details from this business card image. Return JSON only with keys:
{"company_name": string|null, "brand": string|null, "full_name": string|null, "designation": string|null, "mobile": string|null, "phone": string|null, "whatsapp": string|null, "email": string|null, "website": string|null, "linkedin": string|null, "address": string|null, "city": string|null, "country": string|null}
Use international format for phone numbers (+966 ...) when the country is evident. Use null when a field is absent. If text is Arabic and English, prefer the English.`,
  report: `Write a concise management report from the CRM data provided. Return JSON only: {"subject": string, "body": string}. Body uses plain-text headings: Executive Summary, Pipeline Health, Wins & Losses, Key Risks, Upcoming Deadlines, Recommended Actions. Quote figures exactly as given in SAR.`,
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    // Verify the caller is a signed-in user of this project
    const authHeader = req.headers.get("Authorization") ?? "";
    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await supabase.auth.getUser();
    if (userErr || !userData.user) return json({ error: "Not authenticated" }, 401);
    const { data: allowed } = await supabase.rpc("has_perm", { p_module: "ai", p_action: "write" });
    if (!allowed) return json({ error: "Your role does not include the AI assistant" }, 403);

    const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
    if (!apiKey) return json({ error: "AI is not configured. Set the ANTHROPIC_API_KEY secret on the Supabase project." }, 501);

    const { task, instructions, context, image_base64, media_type, language } = await req.json();
    if (!TASK_PROMPTS[task as Task]) return json({ error: "Unknown task" }, 400);

    const content: unknown[] = [];
    if (image_base64) {
      content.push({ type: "image", source: { type: "base64", media_type: media_type || "image/jpeg", data: image_base64 } });
    }
    content.push({
      type: "text",
      text: `${TASK_PROMPTS[task as Task]}
${language === "ar" ? "Write the output in Arabic." : "Write the output in English."}

Instructions from the user:
${instructions || "(none)"}

CRM context (JSON):
${JSON.stringify(context ?? {}, null, 2).slice(0, 60000)}`,
    });

    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({
        model: Deno.env.get("AI_MODEL") || "claude-sonnet-5-5",
        max_tokens: 2000,
        system: COMPANY_CONTEXT,
        messages: [{ role: "user", content }],
      }),
    });
    if (!res.ok) return json({ error: `AI provider error (${res.status}): ${await res.text()}` }, 502);
    const data = await res.json();
    const text: string = (data.content ?? []).filter((c: { type: string }) => c.type === "text").map((c: { text: string }) => c.text).join("\n");
    const match = text.match(/\{[\s\S]*\}/);
    let parsed: Record<string, unknown> = { body: text };
    if (match) { try { parsed = JSON.parse(match[0]); } catch { /* keep raw */ } }
    return json({ result: parsed });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}
