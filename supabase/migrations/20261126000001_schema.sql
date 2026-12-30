-- =====================================================================
-- Dennis Sleeba Sales Pipeline — core schema
-- Connect. Follow Up. Convert. Grow.
-- Run on a fresh Supabase project (supabase db push, or paste into SQL editor in order).
-- =====================================================================

create extension if not exists pgcrypto;
create extension if not exists pg_trgm;

-- ---------------------------------------------------------------------
-- Roles & permissions (configurable from Settings → Users & Roles)
-- permissions JSON: { "<module>": ["read","write","delete"], "view_all": true }
-- Modules: dashboard, clients, opportunities, tenders, activities, vendors,
--          awards, forecast, reports, ai, settings, users, audit
-- ---------------------------------------------------------------------
create table public.roles (
  key         text primary key,
  name        text not null,
  description text,
  permissions jsonb not null default '{}'::jsonb,
  is_system   boolean not null default false,
  created_at  timestamptz not null default now()
);

insert into public.roles (key, name, description, is_system, permissions) values
('admin','Administrator','Full access including users, roles and settings', true, '{
  "view_all": true,
  "dashboard":["read"],"clients":["read","write","delete"],"opportunities":["read","write","delete"],
  "tenders":["read","write","delete"],"activities":["read","write","delete"],"vendors":["read","write","delete"],
  "awards":["read","write","delete"],"forecast":["read","write","delete"],"reports":["read","write"],
  "ai":["read","write"],"settings":["read","write","delete"],"users":["read","write"],"audit":["read"]}'),
('manager','Sales Manager','Sees the whole team pipeline, sets targets, approves communications', true, '{
  "view_all": true,
  "dashboard":["read"],"clients":["read","write","delete"],"opportunities":["read","write","delete"],
  "tenders":["read","write","delete"],"activities":["read","write","delete"],"vendors":["read","write","delete"],
  "awards":["read","write"],"forecast":["read","write"],"reports":["read","write"],
  "ai":["read","write"],"settings":["read"],"users":["read"],"audit":["read"]}'),
('sales','Business Development Executive','Works own clients, opportunities and follow-ups', true, '{
  "view_all": false,
  "dashboard":["read"],"clients":["read","write"],"opportunities":["read","write"],
  "tenders":["read","write"],"activities":["read","write","delete"],"vendors":["read","write"],
  "awards":["read"],"forecast":["read"],"reports":["read"],"ai":["read","write"],"settings":["read"]}'),
('viewer','Viewer','Read-only access to everything', true, '{
  "view_all": true,
  "dashboard":["read"],"clients":["read"],"opportunities":["read"],"tenders":["read"],"activities":["read"],
  "vendors":["read"],"awards":["read"],"forecast":["read"],"reports":["read"],"settings":["read"]}');

create table public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  full_name  text,
  email      text,
  phone      text,
  designation text,
  role       text not null default 'sales' references public.roles(key) on update cascade,
  is_active  boolean not null default true,
  language   text not null default 'en' check (language in ('en','ar')),
  theme      text not null default 'light' check (theme in ('light','dark')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- First user to sign up becomes admin; everyone else starts as 'sales'.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  select count(*) into n from public.profiles;
  insert into public.profiles (id, email, full_name, role)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email,'@',1)),
          case when n = 0 then 'admin' else 'sales' end);
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- Permission helpers (security definer so policies can read roles without recursion)
create or replace function public.has_perm(p_module text, p_action text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles p join public.roles r on r.key = p.role
    where p.id = auth.uid() and p.is_active
      and coalesce(r.permissions -> p_module, '[]'::jsonb) ? p_action
  );
$$;

create or replace function public.can_view_all() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select (r.permissions ->> 'view_all')::boolean
                   from public.profiles p join public.roles r on r.key = p.role
                   where p.id = auth.uid() and p.is_active), false);
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin' and is_active);
$$;

-- Generic updated_at trigger
create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- ---------------------------------------------------------------------
-- Reference: industry categories
-- ---------------------------------------------------------------------
create table public.categories (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique,
  name_ar    text,
  color      text not null default '#1e3a8a',
  is_custom  boolean not null default true,
  sort_order int not null default 100,
  created_at timestamptz not null default now()
);

insert into public.categories (name, name_ar, color, is_custom, sort_order) values
('F&B','الأغذية والمشروبات','#dc2626',false,1),
('Gyms','الصالات الرياضية','#ea580c',false,2),
('Fashion Retail','تجزئة الأزياء','#db2777',false,3),
('Jewellery','المجوهرات','#ca8a04',false,4),
('Hospitality','الضيافة','#0891b2',false,5),
('Developers','المطورون العقاريون','#1e3a8a',false,6),
('Automotives','السيارات','#475569',false,7),
('Consultants','الاستشاريون','#7c3aed',false,8),
('Shopping Malls','المراكز التجارية','#059669',false,9),
('Commercial Projects','المشاريع التجارية','#2563eb',false,10);

-- ---------------------------------------------------------------------
-- Clients
-- ---------------------------------------------------------------------
create table public.companies (
  id              uuid primary key default gen_random_uuid(),
  name            text not null,
  brand           text,
  category_id     uuid references public.categories(id) on delete set null,
  industry        text,
  phone           text,
  email           text,
  website         text,
  linkedin        text,
  office_location text,
  city            text,
  country         text default 'Saudi Arabia',
  maps_url        text,
  cr_number       text,
  vat_number      text,
  source          text,
  status          text not null default 'prospect' check (status in ('prospect','active','inactive','blacklisted')),
  notes           text,
  owner_id        uuid references public.profiles(id) on delete set null default auth.uid(),
  is_sample       boolean not null default false,
  created_by      uuid default auth.uid(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index companies_name_trgm on public.companies using gin (name gin_trgm_ops);
create index companies_owner on public.companies(owner_id);
create trigger companies_touch before update on public.companies for each row execute function public.touch_updated_at();

create table public.contacts (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.companies(id) on delete cascade,
  full_name   text not null,
  designation text,
  mobile      text,
  whatsapp    text,
  email       text,
  linkedin    text,
  is_primary  boolean not null default false,
  notes       text,
  is_sample   boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index contacts_company on public.contacts(company_id);
create index contacts_name_trgm on public.contacts using gin (full_name gin_trgm_ops);
create trigger contacts_touch before update on public.contacts for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------
-- Opportunities
-- ---------------------------------------------------------------------
create sequence public.opportunity_ref_seq;

create table public.opportunities (
  id                  uuid primary key default gen_random_uuid(),
  ref_no              text not null unique default ('OPP-' || lpad(nextval('public.opportunity_ref_seq')::text, 5, '0')),
  project_name        text not null,
  company_id          uuid references public.companies(id) on delete set null,
  contact_id          uuid references public.contacts(id) on delete set null,
  category_id         uuid references public.categories(id) on delete set null,
  work_type           text default 'Interior Fit-out',
  location            text,
  city                text,
  scope               text,
  stage               text not null default 'new_lead' check (stage in (
                        'new_lead','initial_contact','meeting_scheduled','vendor_registration','prequalification',
                        'project_identified','site_survey','rfq_received','estimation','quotation_submitted',
                        'revised_quotation','negotiation','awaiting_approval','po_received','project_awarded','lost','on_hold')),
  estimated_value     numeric(14,2) default 0,
  quotation_value     numeric(14,2),
  estimated_cost      numeric(14,2),
  probability         int not null default 10 check (probability between 0 and 100),
  expected_award_date date,
  priority            text not null default 'medium' check (priority in ('low','medium','high','critical')),
  next_follow_up      date,
  source              text,
  lost_reason         text,
  remarks             text,
  stage_changed_at    timestamptz not null default now(),
  won_at              timestamptz,
  lost_at             timestamptz,
  sort_index          double precision not null default 0,
  owner_id            uuid references public.profiles(id) on delete set null default auth.uid(),
  is_sample           boolean not null default false,
  created_by          uuid default auth.uid(),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index opp_stage on public.opportunities(stage);
create index opp_company on public.opportunities(company_id);
create index opp_owner on public.opportunities(owner_id);
create index opp_name_trgm on public.opportunities using gin (project_name gin_trgm_ops);
create trigger opp_touch before update on public.opportunities for each row execute function public.touch_updated_at();

create table public.stage_history (
  id             bigserial primary key,
  opportunity_id uuid not null references public.opportunities(id) on delete cascade,
  from_stage     text,
  to_stage       text not null,
  changed_by     uuid default auth.uid(),
  changed_at     timestamptz not null default now()
);
create index stage_history_opp on public.stage_history(opportunity_id);

-- ---------------------------------------------------------------------
-- Tenders & quotations
-- ---------------------------------------------------------------------
create sequence public.tender_ref_seq;

create table public.tenders (
  id                  uuid primary key default gen_random_uuid(),
  ref_no              text not null unique default ('TQ-' || lpad(nextval('public.tender_ref_seq')::text, 5, '0')),
  title               text not null,
  opportunity_id      uuid references public.opportunities(id) on delete set null,
  company_id          uuid references public.companies(id) on delete set null,
  tender_type         text not null default 'RFQ' check (tender_type in ('RFQ','BOQ','Tender','Direct Quotation','Design & Build')),
  client_ref          text,
  received_date       date,
  site_visit_date     date,
  clarification_deadline timestamptz,
  submission_deadline timestamptz,
  status              text not null default 'received' check (status in ('received','in_estimation','submitted','revised','won','lost','cancelled','no_bid')),
  estimated_cost      numeric(14,2),
  notes               text,
  owner_id            uuid references public.profiles(id) on delete set null default auth.uid(),
  is_sample           boolean not null default false,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index tenders_deadline on public.tenders(submission_deadline);
create trigger tenders_touch before update on public.tenders for each row execute function public.touch_updated_at();

create table public.quotation_revisions (
  id              uuid primary key default gen_random_uuid(),
  tender_id       uuid not null references public.tenders(id) on delete cascade,
  revision_no     int not null default 0,
  quote_date      date default current_date,
  gross_amount    numeric(14,2) not null default 0,
  discount_pct    numeric(6,2) not null default 0,
  discount_amount numeric(14,2) generated always as (round(gross_amount * discount_pct / 100, 2)) stored,
  net_amount      numeric(14,2) generated always as (round(gross_amount - gross_amount * discount_pct / 100, 2)) stored,
  estimated_cost  numeric(14,2) not null default 0,
  gross_profit    numeric(14,2) generated always as (round(gross_amount - gross_amount * discount_pct / 100 - estimated_cost, 2)) stored,
  margin_pct      numeric(7,2) generated always as (
                    case when gross_amount - gross_amount * discount_pct / 100 > 0
                    then round((gross_amount - gross_amount * discount_pct / 100 - estimated_cost) * 100
                               / (gross_amount - gross_amount * discount_pct / 100), 2) else 0 end) stored,
  vat_pct         numeric(5,2) not null default 15,
  status          text not null default 'draft' check (status in ('draft','submitted','accepted','rejected','superseded')),
  notes           text,
  is_sample       boolean not null default false,
  created_by      uuid default auth.uid(),
  created_at      timestamptz not null default now(),
  unique (tender_id, revision_no)
);

-- ---------------------------------------------------------------------
-- Activities / follow-ups (calls, meetings, emails, WhatsApp, site visits, tender submissions)
-- ---------------------------------------------------------------------
create table public.activities (
  id              uuid primary key default gen_random_uuid(),
  type            text not null default 'call' check (type in ('call','meeting','email','whatsapp','site_visit','tender_submission','follow_up','renewal','other')),
  title           text not null,
  description     text,
  due_at          timestamptz not null,
  duration_min    int default 30,
  location        text,
  status          text not null default 'pending' check (status in ('pending','done','cancelled')),
  outcome         text,
  completed_at    timestamptz,
  reminder_min    int default 30,
  company_id      uuid references public.companies(id) on delete cascade,
  contact_id      uuid references public.contacts(id) on delete set null,
  opportunity_id  uuid references public.opportunities(id) on delete cascade,
  tender_id       uuid references public.tenders(id) on delete cascade,
  vendor_registration_id uuid,
  auto_generated  boolean not null default false,
  owner_id        uuid references public.profiles(id) on delete set null default auth.uid(),
  is_sample       boolean not null default false,
  created_by      uuid default auth.uid(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index activities_due on public.activities(due_at) where status = 'pending';
create index activities_owner on public.activities(owner_id);
create trigger activities_touch before update on public.activities for each row execute function public.touch_updated_at();

-- Communication history (logged interactions)
create table public.communications (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid references public.companies(id) on delete cascade,
  contact_id     uuid references public.contacts(id) on delete set null,
  opportunity_id uuid references public.opportunities(id) on delete set null,
  channel        text not null default 'call' check (channel in ('call','email','whatsapp','meeting','site_visit','linkedin','letter','other')),
  direction      text not null default 'outbound' check (direction in ('inbound','outbound')),
  subject        text,
  summary        text,
  occurred_at    timestamptz not null default now(),
  created_by     uuid default auth.uid(),
  is_sample      boolean not null default false,
  created_at     timestamptz not null default now()
);
create index comms_company on public.communications(company_id, occurred_at desc);

-- ---------------------------------------------------------------------
-- Vendor registrations
-- ---------------------------------------------------------------------
create table public.vendor_registrations (
  id                   uuid primary key default gen_random_uuid(),
  company_id           uuid not null references public.companies(id) on delete cascade,
  portal_name          text,
  vendor_code          text,
  category_registered  text,
  submitted_date       date,
  status               text not null default 'not_started' check (status in ('not_started','in_progress','submitted','under_review','approved','rejected','expired')),
  approved_date        date,
  expiry_date          date,
  renewal_reminder_days int not null default 30,
  contact_name         text,
  contact_email        text,
  notes                text,
  owner_id             uuid references public.profiles(id) on delete set null default auth.uid(),
  is_sample            boolean not null default false,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create trigger vendor_touch before update on public.vendor_registrations for each row execute function public.touch_updated_at();
alter table public.activities add constraint activities_vendor_fk
  foreign key (vendor_registration_id) references public.vendor_registrations(id) on delete cascade;

-- ---------------------------------------------------------------------
-- Project award & handover
-- ---------------------------------------------------------------------
create table public.awards (
  id               uuid primary key default gen_random_uuid(),
  opportunity_id   uuid unique references public.opportunities(id) on delete cascade,
  company_id       uuid references public.companies(id) on delete set null,
  contract_value   numeric(14,2) not null default 0,
  estimated_cost   numeric(14,2),
  po_number        text,
  po_date          date,
  award_date       date default current_date,
  start_date       date,
  completion_date  date,
  scope            text,
  payment_terms    text,
  advance_pct      numeric(5,2),
  retention_pct    numeric(5,2),
  handover_status  text not null default 'pending' check (handover_status in ('pending','in_progress','handed_over')),
  project_manager  text,
  handover_notes   text,
  owner_id         uuid references public.profiles(id) on delete set null default auth.uid(),
  is_sample        boolean not null default false,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create trigger awards_touch before update on public.awards for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------
-- Documents (metadata; files live in the private 'documents' storage bucket)
-- ---------------------------------------------------------------------
create table public.documents (
  id           uuid primary key default gen_random_uuid(),
  entity_type  text not null check (entity_type in ('company','opportunity','tender','revision','vendor','award','activity')),
  entity_id    uuid not null,
  doc_type     text not null default 'Other',
  file_name    text not null,
  storage_path text not null unique,
  size_bytes   bigint,
  mime_type    text,
  expiry_date  date,
  uploaded_by  uuid default auth.uid(),
  created_at   timestamptz not null default now()
);
create index documents_entity on public.documents(entity_type, entity_id);

-- ---------------------------------------------------------------------
-- Sales targets (month null = annual target; user_id null = team target)
-- ---------------------------------------------------------------------
create table public.targets (
  id           uuid primary key default gen_random_uuid(),
  year         int not null,
  month        int check (month between 1 and 12),
  user_id      uuid references public.profiles(id) on delete cascade,
  target_value numeric(14,2) not null default 0,
  gp_target    numeric(14,2) default 0,
  is_sample    boolean not null default false,
  created_at   timestamptz not null default now()
);
create unique index targets_unique on public.targets (year, coalesce(month, 0), coalesce(user_id, '00000000-0000-0000-0000-000000000000'::uuid));

-- ---------------------------------------------------------------------
-- AI drafts (approval workflow — nothing is sent without approval)
-- ---------------------------------------------------------------------
create table public.ai_drafts (
  id             uuid primary key default gen_random_uuid(),
  kind           text not null check (kind in ('email','whatsapp','meeting_summary','business_card','report','other')),
  prompt         text,
  input          jsonb,
  output         text,
  subject        text,
  recipient      text,
  status         text not null default 'pending_approval' check (status in ('pending_approval','approved','rejected','sent','saved')),
  company_id     uuid references public.companies(id) on delete set null,
  opportunity_id uuid references public.opportunities(id) on delete set null,
  created_by     uuid default auth.uid(),
  approved_by    uuid,
  approved_at    timestamptz,
  sent_at        timestamptz,
  created_at     timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Activity history (audit log) and backups registry
-- ---------------------------------------------------------------------
create table public.audit_log (
  id          bigserial primary key,
  table_name  text not null,
  record_id   uuid,
  action      text not null,
  summary     text,
  changed_by  uuid,
  changed_at  timestamptz not null default now(),
  old_data    jsonb,
  new_data    jsonb
);
create index audit_changed_at on public.audit_log(changed_at desc);
create index audit_record on public.audit_log(record_id);

create table public.backups (
  id           uuid primary key default gen_random_uuid(),
  storage_path text not null,
  size_bytes   bigint,
  row_counts   jsonb,
  kind         text not null default 'scheduled',
  created_at   timestamptz not null default now()
);
