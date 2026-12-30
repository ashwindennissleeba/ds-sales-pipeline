import { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { errMsg, useLookups, useSave } from '../lib/api';
import { useAuth } from '../lib/auth';
import {
  ACTIVITY_TYPES, CHANNELS, CITIES, COMPANY_STATUSES, HANDOVER_STATUSES, PRIORITIES, REVISION_STATUSES, SOURCES, STAGES,
  STAGE_MAP, TENDER_STATUSES, TENDER_TYPES, VENDOR_STATUSES, WORK_TYPES,
} from '../lib/constants';
import { addDays, riyadhToISO, todayISO } from '../lib/format';
import { supabase } from '../lib/supabase';
import type { Activity, Award, Communication, Company, Contact, Opportunity, Revision, Tender, VendorRegistration } from '../lib/types';
import { EntityFormModal, type FieldDef } from './EntityForm';
import { useToast } from './Toast';

type Rec = Record<string, unknown>;
interface ModalProps<T> { open: boolean; onClose: () => void; record?: Partial<T> | null; defaults?: Rec; onSaved?: (r: T) => void }

function useSubmit<T extends { id?: string }>(table: string, onClose: () => void, onSaved?: (r: T) => void, msg = 'Saved') {
  const save = useSave<T>(table);
  const { toast } = useToast();
  return {
    saving: save.isPending,
    submit: async (v: Rec) => {
      try { const r = await save.mutateAsync(v as Partial<T> & Rec); toast(msg); onSaved?.(r); onClose(); }
      catch (e) { toast(errMsg(e), 'error'); }
    },
  };
}

// ---------------------------------------------------------------- Company
export const companyFields: FieldDef[] = [
  { name: 'name', label: 'Company name', required: true },
  { name: 'brand', label: 'Brand' },
  { name: 'category_id', label: 'Industry category', type: 'category' },
  { name: 'status', label: 'Status', type: 'select', options: COMPANY_STATUSES },
  { name: 'phone', label: 'Office phone', type: 'tel' },
  { name: 'email', label: 'General email', type: 'email' },
  { name: 'website', label: 'Website', type: 'url' },
  { name: 'linkedin', label: 'LinkedIn page', type: 'url' },
  { name: 'office_location', label: 'Office location / address', span: 2 },
  { name: 'city', label: 'City', type: 'select', options: CITIES.map((c) => ({ value: c, label: c })) },
  { name: 'country', label: 'Country', type: 'select', options: ['Saudi Arabia', 'United Arab Emirates', 'Qatar', 'Kuwait', 'Bahrain', 'Oman'].map((c) => ({ value: c, label: c })) },
  { name: 'maps_url', label: 'Google Maps link', type: 'url', span: 2, hint: 'Paste a Google Maps share link, or leave blank to use the address' },
  { name: 'cr_number', label: 'CR number' },
  { name: 'vat_number', label: 'VAT number' },
  { name: 'source', label: 'Lead source', type: 'select', options: SOURCES.map((s) => ({ value: s, label: s })) },
  { name: 'owner_id', label: 'Account owner', type: 'user' },
  { name: 'notes', label: 'Notes', type: 'textarea' },
];
const newContactFields: FieldDef[] = [
  { name: '_contact_name', label: 'Primary contact name' },
  { name: '_contact_designation', label: 'Designation' },
  { name: '_contact_mobile', label: 'Mobile', type: 'tel' },
  { name: '_contact_email', label: 'Contact email', type: 'email' },
];

function DuplicateWarning({ name, email, phone, exclude }: { name?: string; email?: string; phone?: string; exclude?: string }) {
  const [matches, setMatches] = useState<{ id: string; name: string; city: string | null; score: number }[]>([]);
  useEffect(() => {
    if (!name || name.length < 3) { setMatches([]); return; }
    const h = setTimeout(async () => {
      const { data } = await supabase.rpc('find_similar_companies', { p_name: name, p_email: email || null, p_phone: phone || null, p_exclude: exclude || null });
      setMatches((data ?? []) as typeof matches);
    }, 400);
    return () => clearTimeout(h);
  }, [name, email, phone, exclude]);
  if (!matches.length) return null;
  return (
    <div className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
      <div className="mb-1 flex items-center gap-1.5 font-semibold"><AlertTriangle className="h-4 w-4" />Possible duplicate{matches.length > 1 ? 's' : ''}</div>
      <ul className="space-y-0.5">{matches.map((m) => <li key={m.id}><Link to={`/clients/${m.id}`} target="_blank" className="underline">{m.name}</Link>{m.city ? ` · ${m.city}` : ''} <span className="text-xs opacity-70">({Math.round(m.score * 100)}% match)</span></li>)}</ul>
    </div>
  );
}

export function CompanyModal({ open, onClose, record, onSaved }: ModalProps<Company>) {
  const { session } = useAuth();
  const { toast } = useToast();
  const save = useSave<Company>('companies');
  const isNew = !record?.id;
  const submit = async (v: Rec) => {
    const { _contact_name, _contact_designation, _contact_mobile, _contact_email, ...company } = v;
    try {
      const c = await save.mutateAsync(company as Rec);
      if (isNew && _contact_name) {
        await supabase.from('contacts').insert({ company_id: c.id, full_name: _contact_name, designation: _contact_designation || null, mobile: _contact_mobile || null, whatsapp: _contact_mobile || null, email: _contact_email || null, is_primary: true });
      }
      toast(isNew ? 'Client created' : 'Client updated'); onSaved?.(c); onClose();
    } catch (e) { toast(errMsg(e), 'error'); }
  };
  return (
    <EntityFormModal open={open} onClose={onClose} title={isNew ? 'New client' : 'Edit client'} size="lg"
      fields={isNew ? [...companyFields, ...newContactFields] : companyFields}
      initial={{ status: 'prospect', country: 'Saudi Arabia', owner_id: session?.user.id, ...record }} saving={save.isPending} onSubmit={submit}
      extra={(v) => <DuplicateWarning name={v.name as string} email={v.email as string} phone={v.phone as string} exclude={record?.id} />} />
  );
}

// ---------------------------------------------------------------- Contact
export const contactFields: FieldDef[] = [
  { name: 'full_name', label: 'Full name', required: true },
  { name: 'designation', label: 'Designation' },
  { name: 'mobile', label: 'Mobile', type: 'tel' },
  { name: 'whatsapp', label: 'WhatsApp', type: 'tel', hint: 'Leave blank to use mobile' },
  { name: 'email', label: 'Email', type: 'email' },
  { name: 'linkedin', label: 'LinkedIn profile', type: 'url' },
  { name: 'is_primary', label: 'Primary contact', type: 'checkbox' },
  { name: 'notes', label: 'Notes', type: 'textarea' },
];
export function ContactModal({ open, onClose, record, defaults, onSaved }: ModalProps<Contact>) {
  const { saving, submit } = useSubmit<Contact>('contacts', onClose, onSaved, 'Contact saved');
  return <EntityFormModal open={open} onClose={onClose} title={record?.id ? 'Edit contact' : 'New contact'} fields={contactFields} initial={{ ...defaults, ...record }} saving={saving}
    onSubmit={(v) => submit({ ...v, whatsapp: v.whatsapp || v.mobile || null })} />;
}

// ---------------------------------------------------------------- Communication log
export function CommunicationModal({ open, onClose, record, defaults, onSaved }: ModalProps<Communication>) {
  const { saving, submit } = useSubmit<Communication>('communications', onClose, onSaved, 'Interaction logged');
  const fields: FieldDef[] = [
    { name: 'channel', label: 'Channel', type: 'select', options: CHANNELS, required: true },
    { name: 'direction', label: 'Direction', type: 'select', options: ['outbound', 'inbound'] },
    { name: 'contact_id', label: 'Contact', type: 'contact', dependsOn: 'company_id' },
    { name: 'opportunity_id', label: 'Opportunity', type: 'opportunity' },
    { name: 'occurred_at', label: 'Date & time', type: 'datetime', required: true },
    { name: 'subject', label: 'Subject' },
    { name: 'summary', label: 'Summary / outcome', type: 'textarea' },
  ];
  return <EntityFormModal open={open} onClose={onClose} title="Log communication" fields={fields}
    initial={{ channel: 'call', direction: 'outbound', occurred_at: new Date().toISOString(), ...defaults, ...record }} saving={saving} onSubmit={submit} />;
}

// ---------------------------------------------------------------- Opportunity
export const opportunityFields: FieldDef[] = [
  { name: 'project_name', label: 'Project name', required: true, span: 2 },
  { name: 'company_id', label: 'Client', type: 'company', required: true },
  { name: 'contact_id', label: 'Contact person', type: 'contact', dependsOn: 'company_id' },
  { name: 'category_id', label: 'Industry category', type: 'category' },
  { name: 'work_type', label: 'Work type', type: 'select', options: WORK_TYPES.map((w) => ({ value: w, label: w })) },
  { name: 'stage', label: 'Stage', type: 'select', required: true, options: STAGES.map((s) => ({ value: s.key, label: s.en })) },
  { name: 'priority', label: 'Priority', type: 'select', options: PRIORITIES.map((p) => ({ value: p.key, label: p.en })) },
  { name: 'location', label: 'Project location' },
  { name: 'city', label: 'City', type: 'select', options: CITIES.map((c) => ({ value: c, label: c })) },
  { name: 'estimated_value', label: 'Estimated value', type: 'money' },
  { name: 'quotation_value', label: 'Quotation value', type: 'money' },
  { name: 'estimated_cost', label: 'Estimated cost', type: 'money', hint: 'Used for gross profit' },
  { name: 'probability', label: 'Winning probability', type: 'percent', hint: 'Auto-suggested from stage; adjust as needed' },
  { name: 'expected_award_date', label: 'Expected award date', type: 'date' },
  { name: 'next_follow_up', label: 'Next follow-up date', type: 'date', hint: 'Creates an automatic reminder' },
  { name: 'source', label: 'Source', type: 'select', options: SOURCES.map((s) => ({ value: s, label: s })) },
  { name: 'owner_id', label: 'Owner', type: 'user' },
  { name: 'scope', label: 'Scope of work', type: 'textarea' },
  { name: 'lost_reason', label: 'Lost reason', hidden: (v) => v.stage !== 'lost', span: 2 },
  { name: 'remarks', label: 'Remarks', type: 'textarea' },
];
export function OpportunityModal({ open, onClose, record, defaults, onSaved }: ModalProps<Opportunity>) {
  const { session } = useAuth();
  const lk = useLookups();
  const { saving, submit } = useSubmit<Opportunity>('opportunities', onClose, onSaved, record?.id ? 'Opportunity updated' : 'Opportunity created');
  return <EntityFormModal open={open} onClose={onClose} title={record?.id ? `Edit ${record.ref_no ?? 'opportunity'}` : 'New opportunity'} size="lg" fields={opportunityFields}
    initial={{ stage: 'new_lead', priority: 'medium', probability: 5, work_type: 'Interior Fit-out', owner_id: session?.user.id, ...defaults, ...record }}
    saving={saving} onSubmit={submit}
    onChange={(k, v, all) => {
      if (k === 'stage' && STAGE_MAP[v as string]) return { ...all, probability: STAGE_MAP[v as string].probability };
      if (k === 'company_id' && v) { const c = lk.companyById[v as string]; return { ...all, contact_id: null, category_id: all.category_id || c?.category_id || null }; }
    }} />;
}

// ---------------------------------------------------------------- Activity / follow-up
export const activityFields: FieldDef[] = [
  { name: 'type', label: 'Type', type: 'select', required: true, options: ACTIVITY_TYPES.map((a) => ({ value: a.key, label: a.en })) },
  { name: 'title', label: 'Title', required: true },
  { name: 'due_at', label: 'Due (Saudi time)', type: 'datetime', required: true },
  { name: 'reminder_min', label: 'Remind me before', type: 'select', options: [{ value: '0', label: 'At due time' }, { value: '15', label: '15 minutes' }, { value: '30', label: '30 minutes' }, { value: '60', label: '1 hour' }, { value: '1440', label: '1 day' }] },
  { name: 'company_id', label: 'Client', type: 'company' },
  { name: 'contact_id', label: 'Contact', type: 'contact', dependsOn: 'company_id' },
  { name: 'opportunity_id', label: 'Opportunity', type: 'opportunity' },
  { name: 'location', label: 'Location', hidden: (v) => !['meeting', 'site_visit'].includes(v.type as string) },
  { name: 'duration_min', label: 'Duration (minutes)', type: 'number', hidden: (v) => !['meeting', 'site_visit', 'call'].includes(v.type as string) },
  { name: 'owner_id', label: 'Assigned to', type: 'user' },
  { name: 'description', label: 'Details', type: 'textarea' },
  { name: 'outcome', label: 'Outcome', type: 'textarea', hidden: (v) => v.status !== 'done' },
];
export function ActivityModal({ open, onClose, record, defaults, onSaved }: ModalProps<Activity>) {
  const { session } = useAuth();
  const { saving, submit } = useSubmit<Activity>('activities', onClose, onSaved, 'Follow-up saved');
  return <EntityFormModal open={open} onClose={onClose} title={record?.id ? 'Edit follow-up' : 'New follow-up'} fields={activityFields}
    initial={{ type: 'call', status: 'pending', reminder_min: '30', due_at: riyadhToISO(addDays(todayISO(), 1), '10:00'), owner_id: session?.user.id, ...defaults, ...record, ...(record?.reminder_min !== undefined ? { reminder_min: String(record.reminder_min) } : {}) }}
    saving={saving} onSubmit={(v) => submit({ ...v, reminder_min: v.reminder_min === null || v.reminder_min === undefined ? 30 : Number(v.reminder_min) })} />;
}

// ---------------------------------------------------------------- Tender
export const tenderFields: FieldDef[] = [
  { name: 'title', label: 'Tender / RFQ title', required: true, span: 2 },
  { name: 'tender_type', label: 'Type', type: 'select', options: TENDER_TYPES.map((t) => ({ value: t, label: t })), required: true },
  { name: 'status', label: 'Status', type: 'select', options: TENDER_STATUSES },
  { name: 'company_id', label: 'Client', type: 'company' },
  { name: 'opportunity_id', label: 'Opportunity', type: 'opportunity' },
  { name: 'client_ref', label: 'Client reference no.' },
  { name: 'received_date', label: 'Received date', type: 'date' },
  { name: 'site_visit_date', label: 'Site visit date', type: 'date' },
  { name: 'clarification_deadline', label: 'Clarification deadline', type: 'datetime' },
  { name: 'submission_deadline', label: 'Submission deadline', type: 'datetime', hint: 'Creates an automatic reminder' },
  { name: 'estimated_cost', label: 'Estimated cost', type: 'money' },
  { name: 'owner_id', label: 'Estimator / owner', type: 'user' },
  { name: 'notes', label: 'Notes', type: 'textarea' },
];
export function TenderModal({ open, onClose, record, defaults, onSaved }: ModalProps<Tender>) {
  const { session } = useAuth();
  const lk = useLookups();
  const { saving, submit } = useSubmit<Tender>('tenders', onClose, onSaved, 'Tender saved');
  return <EntityFormModal open={open} onClose={onClose} title={record?.id ? `Edit ${record.ref_no}` : 'New tender / RFQ'} size="lg" fields={tenderFields}
    initial={{ tender_type: 'RFQ', status: 'received', received_date: todayISO(), owner_id: session?.user.id, ...defaults, ...record }} saving={saving} onSubmit={submit}
    onChange={(k, v, all) => { if (k === 'opportunity_id' && v) { const o = lk.opportunityById[v as string]; return { ...all, company_id: all.company_id || o?.company_id, title: all.title || o?.project_name }; } }} />;
}

export function RevisionModal({ open, onClose, record, defaults, onSaved }: ModalProps<Revision>) {
  const { saving, submit } = useSubmit<Revision>('quotation_revisions', onClose, onSaved, 'Quotation revision saved');
  const fields: FieldDef[] = [
    { name: 'revision_no', label: 'Revision no.', type: 'number', required: true, hint: '0 = original submission' },
    { name: 'quote_date', label: 'Quotation date', type: 'date' },
    { name: 'gross_amount', label: 'Gross quotation amount (excl. VAT)', type: 'money', required: true },
    { name: 'discount_pct', label: 'Discount', type: 'percent' },
    { name: 'estimated_cost', label: 'Estimated cost', type: 'money', required: true },
    { name: 'vat_pct', label: 'VAT', type: 'percent' },
    { name: 'status', label: 'Status', type: 'select', options: REVISION_STATUSES },
    { name: 'notes', label: 'Notes', type: 'textarea' },
  ];
  // strip generated columns
  const { discount_amount, net_amount, gross_profit, margin_pct, created_at, ...editable } = (record ?? {}) as Rec;
  return <EntityFormModal open={open} onClose={onClose} title={record?.id ? `Edit revision R${record.revision_no}` : 'New quotation revision'} fields={fields}
    initial={{ revision_no: 0, quote_date: todayISO(), discount_pct: 0, vat_pct: 15, status: 'draft', ...defaults, ...editable }} saving={saving} onSubmit={submit}
    extra={(v) => {
      const gross = Number(v.gross_amount || 0), disc = gross * Number(v.discount_pct || 0) / 100, net = gross - disc, cost = Number(v.estimated_cost || 0), gp = net - cost;
      const vat = net * Number(v.vat_pct || 0) / 100;
      const f = (n: number) => `SAR ${n.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
      return (
        <div className="mt-4 grid grid-cols-2 gap-3 rounded-lg bg-navy-50 p-3 text-sm dark:bg-navy-800 sm:grid-cols-5">
          <div><div className="text-[11px] text-slate-500">Discount</div><div className="font-semibold">{f(disc)}</div></div>
          <div><div className="text-[11px] text-slate-500">Net (excl. VAT)</div><div className="font-semibold">{f(net)}</div></div>
          <div><div className="text-[11px] text-slate-500">Incl. VAT</div><div className="font-semibold">{f(net + vat)}</div></div>
          <div><div className="text-[11px] text-slate-500">Gross profit</div><div className={`font-semibold ${gp < 0 ? 'text-red-600' : 'text-green-700 dark:text-green-400'}`}>{f(gp)}</div></div>
          <div><div className="text-[11px] text-slate-500">Margin</div><div className="font-semibold">{net > 0 ? ((gp / net) * 100).toFixed(1) : '0.0'}%</div></div>
        </div>
      );
    }} />;
}

// ---------------------------------------------------------------- Vendor registration
export function VendorModal({ open, onClose, record, defaults, onSaved }: ModalProps<VendorRegistration>) {
  const { session } = useAuth();
  const { saving, submit } = useSubmit<VendorRegistration>('vendor_registrations', onClose, onSaved, 'Vendor registration saved');
  const fields: FieldDef[] = [
    { name: 'company_id', label: 'Client', type: 'company', required: true },
    { name: 'portal_name', label: 'Portal / registration name', required: true },
    { name: 'status', label: 'Approval status', type: 'select', options: VENDOR_STATUSES, required: true },
    { name: 'vendor_code', label: 'Vendor code' },
    { name: 'category_registered', label: 'Category registered' },
    { name: 'submitted_date', label: 'Submitted date', type: 'date' },
    { name: 'approved_date', label: 'Approved date', type: 'date' },
    { name: 'expiry_date', label: 'Expiry date', type: 'date', hint: 'A renewal reminder is created automatically' },
    { name: 'renewal_reminder_days', label: 'Remind days before expiry', type: 'number' },
    { name: 'contact_name', label: 'Client vendor contact' },
    { name: 'contact_email', label: 'Vendor contact email', type: 'email' },
    { name: 'owner_id', label: 'Owner', type: 'user' },
    { name: 'notes', label: 'Notes', type: 'textarea' },
  ];
  return <EntityFormModal open={open} onClose={onClose} title={record?.id ? 'Edit vendor registration' : 'New vendor registration'} fields={fields}
    initial={{ status: 'not_started', renewal_reminder_days: 30, owner_id: session?.user.id, ...defaults, ...record }} saving={saving} onSubmit={submit} />;
}

// ---------------------------------------------------------------- Award / handover
export function AwardModal({ open, onClose, record, defaults, onSaved }: ModalProps<Award>) {
  const { saving, submit } = useSubmit<Award>('awards', onClose, onSaved, 'Award details saved');
  const fields: FieldDef[] = [
    { name: 'opportunity_id', label: 'Opportunity', type: 'opportunity', required: true },
    { name: 'company_id', label: 'Client', type: 'company' },
    { name: 'contract_value', label: 'Contract value', type: 'money', required: true },
    { name: 'estimated_cost', label: 'Budgeted cost', type: 'money' },
    { name: 'po_number', label: 'PO / LOA number' },
    { name: 'po_date', label: 'PO date', type: 'date' },
    { name: 'award_date', label: 'Award date', type: 'date' },
    { name: 'project_manager', label: 'Project manager' },
    { name: 'start_date', label: 'Start date', type: 'date' },
    { name: 'completion_date', label: 'Completion date', type: 'date' },
    { name: 'advance_pct', label: 'Advance payment', type: 'percent' },
    { name: 'retention_pct', label: 'Retention', type: 'percent' },
    { name: 'handover_status', label: 'Handover to projects', type: 'select', options: HANDOVER_STATUSES },
    { name: 'scope', label: 'Contract scope', type: 'textarea' },
    { name: 'payment_terms', label: 'Payment terms', type: 'textarea' },
    { name: 'handover_notes', label: 'Handover notes', type: 'textarea' },
  ];
  return <EntityFormModal open={open} onClose={onClose} title={record?.id ? 'Edit award & handover' : 'Record project award'} size="lg" fields={fields}
    initial={{ handover_status: 'pending', award_date: todayISO(), ...defaults, ...record }} saving={saving} onSubmit={submit} />;
}
