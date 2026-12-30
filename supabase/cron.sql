-- =====================================================================
-- OPTIONAL scheduled jobs (run once in the Supabase SQL editor AFTER deploying the edge functions).
-- Requires the pg_cron and pg_net extensions (Database → Extensions → enable both).
-- Replace <PROJECT_REF> and <SERVICE_ROLE_KEY> (Project Settings → API). Keep this key secret.
-- All times are Saudi Arabia time (UTC+3); cron runs in UTC.
-- =====================================================================

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Daily automated backup at 02:00 Riyadh (23:00 UTC)
select cron.schedule('ds-daily-backup', '0 23 * * *', $$
  select net.http_post(
    url := 'https://<PROJECT_REF>.supabase.co/functions/v1/backup',
    headers := jsonb_build_object('Authorization', 'Bearer <SERVICE_ROLE_KEY>', 'Content-Type', 'application/json'),
    body := '{}'::jsonb);
$$);

-- Daily follow-up digest email at 07:30 Riyadh (04:30 UTC), Sunday–Thursday
select cron.schedule('ds-daily-digest', '30 4 * * 0-4', $$
  select net.http_post(
    url := 'https://<PROJECT_REF>.supabase.co/functions/v1/reminders-digest',
    headers := jsonb_build_object('Authorization', 'Bearer <SERVICE_ROLE_KEY>', 'Content-Type', 'application/json'),
    body := '{}'::jsonb);
$$);

-- Mark lapsed vendor registrations as expired every night (no edge function needed)
select cron.schedule('ds-expire-vendors', '5 21 * * *', $$ select public.expire_vendor_registrations(); $$);
