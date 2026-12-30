-- =====================================================================
-- Removable sample data. Every sample row is flagged is_sample = true.
--   select public.load_sample_data();   -- loads demo data owned by the caller
--   select public.clear_sample_data();  -- removes ONLY sample rows
-- Both are also available from Settings → Data in the app.
-- =====================================================================

create or replace function public.riyadh_ts(d date, t text) returns timestamptz
language sql immutable as $$ select (d::text || ' ' || t || ':00+03')::timestamptz $$;

create or replace function public.load_sample_data() returns text
language plpgsql security invoker set search_path = public as $$
declare
  me uuid := auth.uid();
  today date := (now() at time zone 'Asia/Riyadh')::date;
  cat record;
  comp_ids uuid[] := '{}';
  contact_ids uuid[] := '{}';
  opp_ids uuid[] := '{}';
  cid uuid; ctid uuid; oid uuid; tid uuid; vid uuid;
  i int;
  companies jsonb := '[
    ["Al Nakheel Hospitality Group","Nakheel Hotels","Hospitality","Riyadh","King Fahd Rd, Al Olaya, Riyadh","+966 11 465 2200","info@nakheelhotels.sa","https://nakheelhotels.sa"],
    ["Qahwa House Trading","Qahwa House","F&B","Jeddah","Tahlia St, Al Andalus, Jeddah","+966 12 661 3040","projects@qahwahouse.sa","https://qahwahouse.sa"],
    ["FitZone Arabia","FitZone","Gyms","Riyadh","Takhassusi St, Al Mohammadiyah, Riyadh","+966 11 290 7711","expansion@fitzone.sa","https://fitzone.sa"],
    ["Lumière Fashion Co.","Lumière","Fashion Retail","Riyadh","Riyadh Park Mall, Riyadh","+966 11 512 8800","stores@lumiere-ksa.com","https://lumiere-ksa.com"],
    ["Al Thuraya Jewellers","Thuraya Gold","Jewellery","Jeddah","Red Sea Mall, Jeddah","+966 12 216 5500","fitout@thurayagold.sa","https://thurayagold.sa"],
    ["Rawabi Real Estate Development","Rawabi Developments","Developers","Dammam","King Saud St, Dammam","+966 13 833 0900","procurement@rawabidev.sa","https://rawabidev.sa"],
    ["Gulf Motors Company","Gulf Motors","Automotives","Riyadh","Exit 15, Eastern Ring Rd, Riyadh","+966 11 477 3300","facilities@gulfmotors.sa","https://gulfmotors.sa"],
    ["Bayt Design Consultants","Bayt Consultants","Consultants","Riyadh","Al Malqa, Riyadh","+966 11 810 4400","tenders@baytdesign.sa","https://baytdesign.sa"],
    ["Al Waha Mall Management","Al Waha Mall","Shopping Malls","Al Khobar","Prince Turki St, Al Khobar","+966 13 898 1200","leasing@alwahamall.sa","https://alwahamall.sa"],
    ["Najd Commercial Towers","Najd Towers","Commercial Projects","Riyadh","KAFD, Riyadh","+966 11 211 6600","fm@najdtowers.sa","https://najdtowers.sa"],
    ["Saffron Kitchen Concepts","Saffron","F&B","Riyadh","Boulevard City, Riyadh","+966 55 120 3344","ops@saffronkitchen.sa","https://saffronkitchen.sa"],
    ["Emirates Coastal Hotels","Coastal Hotels","Hospitality","Dubai","Business Bay, Dubai, UAE","+971 4 330 9900","projects@coastalhotels.ae","https://coastalhotels.ae"]
  ]'::jsonb;
  contacts jsonb := '[
    ["Faisal Al Harbi","Projects Director","+966 50 341 2290"],["Sara Al Qahtani","Procurement Manager","+966 55 902 1183"],
    ["Omar Haddad","Head of Expansion","+966 54 773 4410"],["Nora Al Saud","Store Planning Manager","+966 56 230 8871"],
    ["Khalid Bin Nasser","Operations Director","+966 50 118 6624"],["Ahmed Al Zahrani","Development Manager","+966 53 664 0912"],
    ["Yousef Al Mutairi","Facilities Manager","+966 55 447 3390"],["Rania Khoury","Senior Interior Architect","+966 59 812 2247"],
    ["Turki Al Dosari","Mall Manager","+966 54 290 5518"],["Majed Al Shehri","FM Manager","+966 50 655 7731"],
    ["Hassan Rahman","Founder & CEO","+966 55 120 3344"],["Imran Siddiqui","Project Manager","+971 50 445 1290"]
  ]'::jsonb;
  -- name, stage, est value, prob, work type, location, priority, days to award, follow-up offset
  opps jsonb := '[
    ["Nakheel Hotel Lobby & F&B Renovation","negotiation",4850000,70,"Interior Fit-out","Riyadh",                "critical",20,1],
    ["Qahwa House – 6 New Outlets","quotation_submitted",2100000,50,"Interior Fit-out","Jeddah",                "high",35,-2],
    ["FitZone Al Malqa Flagship Gym","site_survey",3200000,30,"Interior Fit-out","Riyadh",                      "high",60,3],
    ["Lumière Riyadh Park Store","rfq_received",950000,25,"Interior Fit-out","Riyadh",                          "medium",45,0],
    ["Thuraya Gold Red Sea Mall Boutique","project_awarded",1250000,100,"Interior Fit-out","Jeddah",             "high",-10,7],
    ["Rawabi Tower B – MEP Package","estimation",12500000,30,"MEP","Dammam",                                   "critical",75,-1],
    ["Gulf Motors Showroom Refurbishment","meeting_scheduled",2700000,15,"Civil Works","Riyadh",              "medium",90,2],
    ["Bayt – Office Fit-out Consultancy Panel","prequalification",0,10,"General Contracting","Riyadh",          "low",120,5],
    ["Al Waha Mall Food Court Upgrade","revised_quotation",5600000,55,"Interior Fit-out","Al Khobar",           "high",25,-4],
    ["Najd Towers Floors 12-15 Fit-out","awaiting_approval",7300000,80,"Interior Fit-out","Riyadh",            "critical",10,1],
    ["Saffron Boulevard Restaurant","po_received",1450000,95,"Interior Fit-out","Riyadh",                       "high",-3,4],
    ["Coastal Hotels Dubai – Guest Rooms","initial_contact",9800000,10,"Interior Fit-out","Dubai",              "medium",150,6],
    ["FitZone Jeddah – MEP Works","vendor_registration",1800000,10,"MEP","Jeddah",                             "medium",100,8],
    ["Qahwa House Central Kitchen","new_lead",2300000,5,"Civil Works","Jeddah",                                "low",130,10],
    ["Gulf Motors Service Centre Civil Works","lost",4100000,0,"Civil Works","Riyadh",                         "medium",-25,null],
    ["Lumière Mall of Dhahran Store","on_hold",880000,20,"Interior Fit-out","Dhahran",                         "low",160,null],
    ["Al Waha Mall Washrooms Refurbishment","project_identified",1150000,20,"MEP","Al Khobar",                  "medium",70,9],
    ["Najd Towers Lobby Upgrade","project_awarded",2650000,100,"General Contracting","Riyadh",                  "high",-40,null]
  ]'::jsonb;
  o jsonb;
  stage_val text; est numeric; quote numeric;
begin
  if me is null then raise exception 'Sign in before loading sample data'; end if;

  for i in 0 .. jsonb_array_length(companies) - 1 loop
    select id into cat from public.categories where name = companies->i->>2;
    insert into public.companies (name, brand, category_id, city, office_location, phone, email, website, linkedin,
                                  maps_url, status, source, owner_id, is_sample, notes)
    values (companies->i->>0, companies->i->>1, cat.id, companies->i->>3, companies->i->>4, companies->i->>5,
            companies->i->>6, companies->i->>7,
            'https://www.linkedin.com/company/' || lower(regexp_replace(companies->i->>1, '[^A-Za-z]+', '-', 'g')),
            'https://www.google.com/maps/search/?api=1&query=' || replace(companies->i->>4, ' ', '+'),
            case when i % 4 = 0 then 'active' else 'prospect' end,
            (array['Referral','LinkedIn','Exhibition','Cold Call','Website','Consultant'])[1 + i % 6], me, true,
            'Sample client — remove from Settings → Data.')
    returning id into cid;
    comp_ids := comp_ids || cid;

    insert into public.contacts (company_id, full_name, designation, mobile, whatsapp, email, linkedin, is_primary, is_sample)
    values (cid, contacts->i->>0, contacts->i->>1, contacts->i->>2, contacts->i->>2,
            lower(split_part(contacts->i->>0,' ',1)) || '@' || split_part(companies->i->>6,'@',2),
            'https://www.linkedin.com/in/' || lower(replace(contacts->i->>0,' ','-')), true, true)
    returning id into ctid;
    contact_ids := contact_ids || ctid;

    if i % 3 = 0 then
      insert into public.contacts (company_id, full_name, designation, mobile, whatsapp, email, is_sample)
      values (cid, 'Procurement Desk', 'Procurement', companies->i->>5, null, companies->i->>6, true);
    end if;

    insert into public.communications (company_id, contact_id, channel, direction, subject, summary, occurred_at, is_sample)
    values (cid, ctid, (array['call','email','meeting','whatsapp'])[1 + i % 4], 'outbound',
            'Introduction – company profile', 'Shared company profile and recent fit-out portfolio. Client asked for references in ' || (companies->i->>2) || ' sector.',
            now() - ((10 + i) || ' days')::interval, true),
           (cid, ctid, 'call', 'inbound', 'Upcoming project discussion',
            'Discussed upcoming project pipeline and expected timeline. Agreed to schedule a site visit.',
            now() - ((3 + i % 5) || ' days')::interval, true);
  end loop;

  for i in 0 .. jsonb_array_length(opps) - 1 loop
    o := opps->i;
    stage_val := o->>1;
    est := (o->>2)::numeric;
    quote := case when stage_val in ('quotation_submitted','revised_quotation','negotiation','awaiting_approval','po_received','project_awarded','lost')
                  then round(est * 0.97, -3) else null end;
    select category_id into cat from public.companies where id = comp_ids[1 + i % 12];
    insert into public.opportunities (project_name, company_id, contact_id, category_id, work_type, location, city, scope,
        stage, estimated_value, quotation_value, estimated_cost, probability, expected_award_date, priority, next_follow_up,
        source, lost_reason, remarks, owner_id, is_sample)
    values (o->>0, comp_ids[1 + i % 12], contact_ids[1 + i % 12], cat.category_id, o->>4, o->>5, o->>5,
        'Complete ' || lower(o->>4) || ' works including design coordination, procurement, installation, testing & handover.',
        stage_val, est, quote, round(est * 0.78, -3), (o->>3)::int, today + (o->>7)::int, o->>6,
        case when o->>8 is null then null else today + (o->>8)::int end,
        (array['Referral','LinkedIn','Tender Portal','Consultant','Repeat Client'])[1 + i % 5],
        case when stage_val = 'lost' then 'Lost on price – competitor 8% lower' end,
        'Sample opportunity', me, true)
    returning id into oid;
    opp_ids := opp_ids || oid;

    if stage_val in ('rfq_received','estimation','quotation_submitted','revised_quotation','negotiation','awaiting_approval','po_received','project_awarded','lost') then
      insert into public.tenders (title, opportunity_id, company_id, tender_type, client_ref, received_date, submission_deadline, status, estimated_cost, owner_id, is_sample)
      values (o->>0, oid, comp_ids[1 + i % 12], (array['RFQ','BOQ','Tender'])[1 + i % 3], 'CL-' || (2400 + i),
              today - 30 + i,
              case when stage_val in ('rfq_received','estimation') then public.riyadh_ts(today + 3 + i % 5, '14:00')
                   else public.riyadh_ts(today - 12 + i % 7, '14:00') end,
              case stage_val when 'rfq_received' then 'received' when 'estimation' then 'in_estimation'
                             when 'revised_quotation' then 'revised' when 'project_awarded' then 'won' when 'po_received' then 'won'
                             when 'lost' then 'lost' else 'submitted' end,
              round(est * 0.78, -3), me, true)
      returning id into tid;

      if quote is not null then
        insert into public.quotation_revisions (tender_id, revision_no, quote_date, gross_amount, discount_pct, estimated_cost, status, notes, is_sample)
        values (tid, 0, today - 20 + i % 5, round(est * 1.04, -3), 0, round(est * 0.78, -3),
                case when stage_val = 'revised_quotation' then 'superseded' else 'submitted' end, 'Original submission', true);
        if stage_val in ('revised_quotation','negotiation','awaiting_approval','po_received','project_awarded') then
          insert into public.quotation_revisions (tender_id, revision_no, quote_date, gross_amount, discount_pct, estimated_cost, status, notes, is_sample)
          values (tid, 1, today - 8 + i % 4, round(est * 1.04, -3), 6.5, round(est * 0.78, -3),
                  case when stage_val in ('po_received','project_awarded') then 'accepted' else 'submitted' end,
                  'Value engineering + 6.5% discount', true);
        end if;
      end if;
    end if;
  end loop;

  -- Activities (mix of overdue, today, upcoming, done)
  insert into public.activities (type, title, description, due_at, company_id, contact_id, opportunity_id, status, completed_at, location, owner_id, is_sample)
  values
  ('call','Call Faisal re: negotiation terms','Confirm payment terms and retention', public.riyadh_ts(today - 2, '11:00'), comp_ids[1], contact_ids[1], opp_ids[1], 'pending', null, null, me, true),
  ('meeting','Design presentation – FitZone','Present concept & preliminary budget', public.riyadh_ts(today, '15:30'), comp_ids[3], contact_ids[3], opp_ids[3], 'pending', null, 'FitZone HQ, Riyadh', me, true),
  ('site_visit','Site survey – Al Waha food court','Measure & photograph existing MEP', public.riyadh_ts(today + 1, '09:00'), comp_ids[9], contact_ids[9], opp_ids[9], 'pending', null, 'Al Waha Mall, Al Khobar', me, true),
  ('email','Send revised BOQ to Qahwa House',null, public.riyadh_ts(today - 1, '10:00'), comp_ids[2], contact_ids[2], opp_ids[2], 'pending', null, null, me, true),
  ('whatsapp','WhatsApp Hassan with portfolio',null, public.riyadh_ts(today + 2, '12:00'), comp_ids[11], contact_ids[11], opp_ids[11], 'pending', null, null, me, true),
  ('meeting','Kick-off meeting – Thuraya boutique','Handover from sales to projects', public.riyadh_ts(today - 6, '13:00'), comp_ids[5], contact_ids[5], opp_ids[5], 'done', now() - interval '6 days', 'Red Sea Mall', me, true),
  ('call','Intro call – Gulf Motors facilities',null, public.riyadh_ts(today + 4, '10:30'), comp_ids[7], contact_ids[7], opp_ids[7], 'pending', null, null, me, true),
  ('follow_up','Chase approval – Najd Towers floors 12-15',null, public.riyadh_ts(today - 3, '09:30'), comp_ids[10], contact_ids[10], opp_ids[10], 'pending', null, null, me, true);

  -- Vendor registrations
  insert into public.vendor_registrations (company_id, portal_name, vendor_code, category_registered, submitted_date, status, approved_date, expiry_date, contact_email, owner_id, is_sample)
  values
  (comp_ids[6], 'Rawabi Supplier Portal', 'RW-V-22841', 'MEP Contractor', today - 200, 'approved', today - 180, today + 20, 'vendors@rawabidev.sa', me, true),
  (comp_ids[1], 'Nakheel Ariba', 'NKH-55120', 'Interior Fit-out', today - 400, 'approved', today - 380, today + 140, 'ariba@nakheelhotels.sa', me, true),
  (comp_ids[3], 'FitZone Vendor Form', null, 'Fit-out & MEP', today - 5, 'under_review', null, null, 'expansion@fitzone.sa', me, true),
  (comp_ids[8], 'Bayt Consultant Panel', null, 'General Contracting', null, 'in_progress', null, null, 'tenders@baytdesign.sa', me, true),
  (comp_ids[9], 'Al Waha Contractor List', 'AWM-0912', 'Fit-out', today - 500, 'expired', today - 480, today - 15, 'leasing@alwahamall.sa', me, true);

  -- Award details for awarded projects (created automatically by trigger; enrich them)
  update public.awards a set po_number = 'PO-' || (78000 + floor(random() * 999))::int,
         po_date = today - 9, start_date = today + 7, completion_date = today + 97,
         payment_terms = '20% advance against bank guarantee, 70% monthly progress, 10% retention released after 12-month DLP',
         advance_pct = 20, retention_pct = 10, project_manager = 'Eng. Sameer Khan',
         handover_status = 'in_progress'
   where a.opportunity_id = any(opp_ids);

  -- Targets: annual + monthly for current year (team)
  insert into public.targets (year, month, user_id, target_value, gp_target, is_sample)
  values (extract(year from today)::int, null, null, 60000000, 13200000, true)
  on conflict do nothing;
  for i in 1..12 loop
    insert into public.targets (year, month, user_id, target_value, gp_target, is_sample)
    values (extract(year from today)::int, i, null, 5000000, 1100000, true)
    on conflict do nothing;
  end loop;

  return 'Loaded ' || array_length(comp_ids,1) || ' companies and ' || array_length(opp_ids,1) || ' opportunities';
end $$;

create or replace function public.clear_sample_data() returns text
language plpgsql security invoker set search_path = public as $$
begin
  delete from public.ai_drafts where opportunity_id in (select id from public.opportunities where is_sample)
                                  or company_id in (select id from public.companies where is_sample);
  delete from public.documents where entity_id in (
     select id from public.companies where is_sample union all select id from public.opportunities where is_sample
     union all select id from public.tenders where is_sample union all select id from public.awards where is_sample
     union all select id from public.vendor_registrations where is_sample);
  delete from public.activities where is_sample;
  delete from public.communications where is_sample;
  delete from public.awards where is_sample;
  delete from public.quotation_revisions where is_sample;
  delete from public.tenders where is_sample;
  delete from public.opportunities where is_sample;
  delete from public.vendor_registrations where is_sample;
  delete from public.contacts where is_sample;
  delete from public.companies where is_sample;
  delete from public.targets where is_sample;
  return 'Sample data removed';
end $$;

create or replace function public.sample_data_count() returns int
language sql stable security invoker set search_path = public as $$
  select (select count(*) from public.companies where is_sample)::int + (select count(*) from public.opportunities where is_sample)::int;
$$;
