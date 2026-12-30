-- =====================================================================
-- Business logic triggers, activity history, row-level security,
-- storage buckets, realtime, and RPC helpers.
-- =====================================================================

create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();

-- Users may not elevate their own role/active flag unless admin.
create or replace function public.guard_profile_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (new.role is distinct from old.role or new.is_active is distinct from old.is_active) and not public.is_admin() then
    raise exception 'Only administrators can change roles or deactivate users';
  end if;
  return new;
end $$;
create trigger profiles_guard before update on public.profiles for each row execute function public.guard_profile_update();

-- ---------------------------------------------------------------------
-- Opportunity stage changes: timestamps, history, auto-award
-- ---------------------------------------------------------------------
create or replace function public.opportunity_before_stage() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' or new.stage is distinct from old.stage then
    new.stage_changed_at = now();
    if new.stage in ('project_awarded','po_received') and new.won_at is null then new.won_at = now(); end if;
    if new.stage = 'project_awarded' then new.probability = 100; end if;
    if new.stage = 'lost' then new.lost_at = now(); new.probability = 0; end if;
    if new.stage not in ('project_awarded','po_received') then new.won_at = null; end if;
    if new.stage <> 'lost' then new.lost_at = null; end if;
  end if;
  return new;
end $$;
create trigger opp_before_stage before insert or update on public.opportunities
for each row execute function public.opportunity_before_stage();

create or replace function public.opportunity_after_stage() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.stage is distinct from old.stage then
    insert into public.stage_history (opportunity_id, from_stage, to_stage, changed_by)
    values (new.id, case when tg_op = 'UPDATE' then old.stage end, new.stage, auth.uid());
    if new.stage = 'project_awarded' then
      insert into public.awards (opportunity_id, company_id, contract_value, estimated_cost, scope, owner_id, is_sample)
      values (new.id, new.company_id, coalesce(new.quotation_value, new.estimated_value, 0), new.estimated_cost,
              new.scope, new.owner_id, new.is_sample)
      on conflict (opportunity_id) do nothing;
    end if;
  end if;
  -- Auto follow-up reminder from "next follow-up date" (10:00 Riyadh time)
  if new.next_follow_up is not null and (tg_op = 'INSERT' or new.next_follow_up is distinct from old.next_follow_up) then
    delete from public.activities
     where opportunity_id = new.id and auto_generated and type = 'follow_up' and status = 'pending';
    insert into public.activities (type, title, due_at, company_id, opportunity_id, owner_id, auto_generated, is_sample)
    values ('follow_up', 'Follow up: ' || new.project_name,
            (new.next_follow_up::text || ' 10:00:00+03')::timestamptz,
            new.company_id, new.id, new.owner_id, true, new.is_sample);
  end if;
  return null;
end $$;
create trigger opp_after_stage after insert or update on public.opportunities
for each row execute function public.opportunity_after_stage();

-- Tender submission deadline → automatic reminder activity
create or replace function public.tender_after_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.submission_deadline is not null and (tg_op = 'INSERT' or new.submission_deadline is distinct from old.submission_deadline) then
    delete from public.activities where tender_id = new.id and auto_generated and type = 'tender_submission' and status = 'pending';
    insert into public.activities (type, title, due_at, company_id, opportunity_id, tender_id, owner_id, auto_generated, is_sample)
    values ('tender_submission', 'Submit: ' || new.title || ' (' || new.ref_no || ')', new.submission_deadline,
            new.company_id, new.opportunity_id, new.id, new.owner_id, true, new.is_sample);
  end if;
  if new.status in ('submitted','won','lost','cancelled','no_bid') then
    update public.activities set status = 'done', completed_at = now()
     where tender_id = new.id and auto_generated and type = 'tender_submission' and status = 'pending';
  end if;
  return null;
end $$;
create trigger tenders_after after insert or update on public.tenders
for each row execute function public.tender_after_change();

-- Vendor registration expiry → automatic renewal reminder
create or replace function public.vendor_after_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.expiry_date is not null and (tg_op = 'INSERT' or new.expiry_date is distinct from old.expiry_date
       or new.renewal_reminder_days is distinct from old.renewal_reminder_days) then
    delete from public.activities where vendor_registration_id = new.id and auto_generated and status = 'pending';
    insert into public.activities (type, title, due_at, company_id, vendor_registration_id, owner_id, auto_generated, is_sample)
    values ('renewal', 'Renew vendor registration: ' || coalesce(new.portal_name, 'portal'),
            ((new.expiry_date - new.renewal_reminder_days)::text || ' 09:00:00+03')::timestamptz,
            new.company_id, new.id, new.owner_id, true, new.is_sample);
  end if;
  return null;
end $$;
create trigger vendor_after after insert or update on public.vendor_registrations
for each row execute function public.vendor_after_change();

-- Mark registrations expired (run daily by cron; also callable)
create or replace function public.expire_vendor_registrations() returns int
language sql security definer set search_path = public as $$
  with u as (update public.vendor_registrations set status = 'expired'
             where status = 'approved' and expiry_date < (now() at time zone 'Asia/Riyadh')::date returning 1)
  select count(*)::int from u;
$$;

-- ---------------------------------------------------------------------
-- Activity history (audit)
-- ---------------------------------------------------------------------
create or replace function public.audit_trigger() returns trigger
language plpgsql security definer set search_path = public as $$
declare rec jsonb; label text;
begin
  rec := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  label := coalesce(rec->>'project_name', rec->>'name', rec->>'title', rec->>'full_name', rec->>'portal_name', rec->>'po_number', rec->>'file_name', '');
  insert into public.audit_log (table_name, record_id, action, summary, changed_by, old_data, new_data)
  values (tg_table_name, (rec->>'id')::uuid, lower(tg_op), label, auth.uid(),
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['companies','contacts','opportunities','tenders','quotation_revisions','activities',
                           'communications','vendor_registrations','awards','documents','targets','ai_drafts','categories','profiles','roles']
  loop
    execute format('create trigger %I_audit after insert or update or delete on public.%I for each row execute function public.audit_trigger()', t, t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------
alter table public.roles                enable row level security;
alter table public.profiles             enable row level security;
alter table public.categories           enable row level security;
alter table public.companies            enable row level security;
alter table public.contacts             enable row level security;
alter table public.opportunities        enable row level security;
alter table public.stage_history        enable row level security;
alter table public.tenders              enable row level security;
alter table public.quotation_revisions  enable row level security;
alter table public.activities           enable row level security;
alter table public.communications       enable row level security;
alter table public.vendor_registrations enable row level security;
alter table public.awards               enable row level security;
alter table public.documents            enable row level security;
alter table public.targets              enable row level security;
alter table public.ai_drafts            enable row level security;
alter table public.audit_log            enable row level security;
alter table public.backups              enable row level security;

-- roles / profiles
create policy roles_read   on public.roles for select to authenticated using (true);
create policy roles_write  on public.roles for all    to authenticated using (public.is_admin()) with check (public.is_admin());
create policy profiles_read on public.profiles for select to authenticated using (true);
create policy profiles_self on public.profiles for update to authenticated using (id = auth.uid() or public.is_admin()) with check (id = auth.uid() or public.is_admin());

-- categories
create policy cat_read  on public.categories for select to authenticated using (true);
create policy cat_write on public.categories for insert to authenticated with check (public.has_perm('clients','write'));
create policy cat_upd   on public.categories for update to authenticated using (public.has_perm('settings','write'));
create policy cat_del   on public.categories for delete to authenticated using (public.has_perm('settings','delete') and is_custom);

-- Owned records: read = module read + (view_all or own); write = module write + (view_all or own)
do $$
declare r record;
begin
  for r in select * from (values
    ('companies','clients'), ('opportunities','opportunities'), ('tenders','tenders'),
    ('activities','activities'), ('vendor_registrations','vendors'), ('awards','awards')) as v(tbl, module)
  loop
    execute format($f$create policy %1$s_sel on public.%1$I for select to authenticated
      using (public.has_perm(%2$L,'read') and (public.can_view_all() or owner_id = auth.uid() or owner_id is null))$f$, r.tbl, r.module);
    execute format($f$create policy %1$s_ins on public.%1$I for insert to authenticated
      with check (public.has_perm(%2$L,'write'))$f$, r.tbl, r.module);
    execute format($f$create policy %1$s_upd on public.%1$I for update to authenticated
      using (public.has_perm(%2$L,'write') and (public.can_view_all() or owner_id = auth.uid() or owner_id is null))
      with check (public.has_perm(%2$L,'write'))$f$, r.tbl, r.module);
    execute format($f$create policy %1$s_del on public.%1$I for delete to authenticated
      using (public.has_perm(%2$L,'delete') and (public.can_view_all() or owner_id = auth.uid()))$f$, r.tbl, r.module);
  end loop;
end $$;

-- Child records inherit the parent's module permission (parent visibility enforced by FK reads in the app)
do $$
declare r record;
begin
  for r in select * from (values
    ('contacts','clients'), ('communications','clients'), ('quotation_revisions','tenders'),
    ('stage_history','opportunities'), ('targets','forecast')) as v(tbl, module)
  loop
    execute format($f$create policy %1$s_sel on public.%1$I for select to authenticated using (public.has_perm(%2$L,'read'))$f$, r.tbl, r.module);
    execute format($f$create policy %1$s_ins on public.%1$I for insert to authenticated with check (public.has_perm(%2$L,'write'))$f$, r.tbl, r.module);
    execute format($f$create policy %1$s_upd on public.%1$I for update to authenticated using (public.has_perm(%2$L,'write'))$f$, r.tbl, r.module);
    execute format($f$create policy %1$s_del on public.%1$I for delete to authenticated using (public.has_perm(%2$L,'delete') or public.has_perm(%2$L,'write'))$f$, r.tbl, r.module);
  end loop;
end $$;

-- documents: any module reader can see; writers can upload; uploader or admins can delete
create policy docs_sel on public.documents for select to authenticated using (true);
create policy docs_ins on public.documents for insert to authenticated with check (uploaded_by = auth.uid());
create policy docs_del on public.documents for delete to authenticated using (uploaded_by = auth.uid() or public.is_admin());

-- AI drafts: own drafts; managers (view_all) can see/approve all
create policy ai_sel on public.ai_drafts for select to authenticated using (created_by = auth.uid() or public.can_view_all());
create policy ai_ins on public.ai_drafts for insert to authenticated with check (public.has_perm('ai','write'));
create policy ai_upd on public.ai_drafts for update to authenticated using (created_by = auth.uid() or public.can_view_all());
create policy ai_del on public.ai_drafts for delete to authenticated using (created_by = auth.uid() or public.is_admin());

-- audit & backups
create policy audit_sel  on public.audit_log for select to authenticated using (public.has_perm('audit','read') or changed_by = auth.uid());
create policy backups_sel on public.backups  for select to authenticated using (public.is_admin());

-- ---------------------------------------------------------------------
-- Storage: private buckets for documents and backups
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('documents','documents', false, 52428800), ('backups','backups', false, null)
on conflict (id) do nothing;

create policy "docs read"   on storage.objects for select to authenticated using (bucket_id = 'documents');
create policy "docs upload" on storage.objects for insert to authenticated with check (bucket_id = 'documents');
create policy "docs delete" on storage.objects for delete to authenticated using (bucket_id = 'documents' and (owner = auth.uid() or public.is_admin()));
create policy "backups admin read" on storage.objects for select to authenticated using (bucket_id = 'backups' and public.is_admin());

-- ---------------------------------------------------------------------
-- Realtime
-- ---------------------------------------------------------------------
alter publication supabase_realtime add table
  public.companies, public.contacts, public.opportunities, public.tenders, public.quotation_revisions,
  public.activities, public.communications, public.vendor_registrations, public.awards, public.documents,
  public.targets, public.ai_drafts, public.categories, public.profiles;

-- ---------------------------------------------------------------------
-- RPC helpers (security invoker → RLS still applies)
-- ---------------------------------------------------------------------
create or replace function public.global_search(q text)
returns table (kind text, id uuid, title text, subtitle text)
language sql stable security invoker set search_path = public as $$
  (select 'company', c.id, c.name, coalesce(c.brand, '') || case when c.city is not null then ' · ' || c.city else '' end
     from public.companies c
    where c.name ilike '%'||q||'%' or c.brand ilike '%'||q||'%' or c.email ilike '%'||q||'%' or c.phone ilike '%'||q||'%'
    limit 8)
  union all
  (select 'contact', ct.company_id, ct.full_name, coalesce(ct.designation,'') || ' · ' || coalesce(co.name,'')
     from public.contacts ct left join public.companies co on co.id = ct.company_id
    where ct.full_name ilike '%'||q||'%' or ct.email ilike '%'||q||'%' or ct.mobile ilike '%'||q||'%'
    limit 8)
  union all
  (select 'opportunity', o.id, o.project_name, o.ref_no || ' · ' || coalesce(o.location,'')
     from public.opportunities o
    where o.project_name ilike '%'||q||'%' or o.ref_no ilike '%'||q||'%' or o.location ilike '%'||q||'%'
    limit 8)
  union all
  (select 'tender', t.id, t.title, t.ref_no || ' · ' || t.tender_type
     from public.tenders t
    where t.title ilike '%'||q||'%' or t.ref_no ilike '%'||q||'%' or t.client_ref ilike '%'||q||'%'
    limit 8);
$$;

-- Fuzzy duplicate detection for companies
create or replace function public.find_similar_companies(p_name text, p_email text default null, p_phone text default null, p_exclude uuid default null)
returns table (id uuid, name text, brand text, city text, score real)
language sql stable security invoker set search_path = public as $$
  select c.id, c.name, c.brand, c.city,
         greatest(similarity(lower(c.name), lower(coalesce(p_name,''))),
                  case when p_email is not null and p_email <> '' and lower(c.email) = lower(p_email) then 1 else 0 end,
                  case when p_phone is not null and length(regexp_replace(p_phone,'\D','','g')) >= 7
                        and right(regexp_replace(c.phone,'\D','','g'), 9) = right(regexp_replace(p_phone,'\D','','g'), 9) then 1 else 0 end)::real as score
    from public.companies c
   where (p_exclude is null or c.id <> p_exclude)
     and (similarity(lower(c.name), lower(coalesce(p_name,''))) > 0.45
          or (p_email is not null and p_email <> '' and lower(c.email) = lower(p_email))
          or (p_phone is not null and length(regexp_replace(p_phone,'\D','','g')) >= 7
              and right(regexp_replace(c.phone,'\D','','g'), 9) = right(regexp_replace(p_phone,'\D','','g'), 9)))
   order by score desc
   limit 5;
$$;

-- Bulk stage/owner/priority update used by the bulk-edit toolbar
create or replace function public.bulk_update_opportunities(p_ids uuid[], p_changes jsonb)
returns int language plpgsql security invoker set search_path = public as $$
declare n int;
begin
  update public.opportunities set
    stage       = coalesce(p_changes->>'stage', stage),
    priority    = coalesce(p_changes->>'priority', priority),
    owner_id    = coalesce((p_changes->>'owner_id')::uuid, owner_id),
    category_id = coalesce((p_changes->>'category_id')::uuid, category_id),
    probability = coalesce((p_changes->>'probability')::int, probability),
    next_follow_up = coalesce((p_changes->>'next_follow_up')::date, next_follow_up)
  where id = any(p_ids);
  get diagnostics n = row_count;
  return n;
end $$;
