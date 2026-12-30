import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Bot, Pencil, Plus, Star, Trash2 } from 'lucide-react';
import { errMsg, useLookups, useRow, useRows } from '../lib/api';
import { useAuth } from '../lib/auth';
import { fmtCompact, fmtDate } from '../lib/format';
import { useI18n } from '../lib/i18n';
import { isOpen, oppValue } from '../lib/metrics';
import { supabase } from '../lib/supabase';
import type { Activity, Communication, Company, Contact, Opportunity, VendorRegistration } from '../lib/types';
import { Badge, Button, Card, EmptyState, PageLoader, PriorityBadge, Stat, StageBadge, StatusBadge, Tabs } from '../components/ui';
import { ContactLinks } from '../components/ContactLinks';
import { ActivityModal, CommunicationModal, CompanyModal, ContactModal, OpportunityModal, VendorModal } from '../components/Forms';
import { ActivityList } from '../components/ActivityList';
import { CommsTimeline } from '../components/CommsTimeline';
import { Documents } from '../components/Documents';
import { useToast } from '../components/Toast';

export default function ClientDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const { t, pick } = useI18n();
  const { can } = useAuth();
  const { toast, confirm } = useToast();
  const lk = useLookups();
  const { data: c, isLoading } = useRow<Company>('companies', id);
  const contacts = useRows<Contact>('contacts', { filters: [{ col: 'company_id', val: id }], order: ['is_primary', false] });
  const opps = useRows<Opportunity>('opportunities', { filters: [{ col: 'company_id', val: id }], order: ['created_at', false] });
  const acts = useRows<Activity>('activities', { filters: [{ col: 'company_id', val: id }], order: ['due_at', false] });
  const comms = useRows<Communication>('communications', { filters: [{ col: 'company_id', val: id }], order: ['occurred_at', false] });
  const vendors = useRows<VendorRegistration>('vendor_registrations', { filters: [{ col: 'company_id', val: id }] });
  const [tab, setTab] = useState('overview');
  const [modal, setModal] = useState<string | null>(null);
  const [contactEdit, setContactEdit] = useState<Partial<Contact> | null>(null);

  if (isLoading) return <PageLoader />;
  if (!c) return <EmptyState title="Client not found"><Link className="text-sm text-navy-600 underline" to="/clients">Back to clients</Link></EmptyState>;

  const cat = lk.categoryById[c.category_id ?? ''];
  const openOpps = (opps.data ?? []).filter(isOpen);
  const pending = (acts.data ?? []).filter((a) => a.status === 'pending').sort((a, b) => a.due_at.localeCompare(b.due_at));

  const del = async () => {
    if (!(await confirm(`Delete ${c.name}? Contacts, follow-ups and communication history will be deleted. Opportunities are kept but unlinked.`, { ok: 'Delete client' }))) return;
    const { error } = await supabase.from('companies').delete().eq('id', c.id);
    if (error) return toast(errMsg(error), 'error');
    toast('Client deleted'); qc.invalidateQueries(); nav('/clients');
  };
  const delContact = async (ct: Contact) => {
    if (!(await confirm(`Remove ${ct.full_name}?`))) return;
    const { error } = await supabase.from('contacts').delete().eq('id', ct.id);
    if (error) return toast(errMsg(error), 'error');
    qc.invalidateQueries({ queryKey: ['contacts'] });
  };
  const makePrimary = async (ct: Contact) => {
    await supabase.from('contacts').update({ is_primary: false }).eq('company_id', c.id);
    await supabase.from('contacts').update({ is_primary: true }).eq('id', ct.id);
    qc.invalidateQueries({ queryKey: ['contacts'] });
  };

  return (
    <div>
      <button onClick={() => nav(-1)} className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-navy-800"><ArrowLeft className="h-4 w-4 rtl:rotate-180" />{t('clients')}</button>
      <div className="mb-5 flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-card dark:border-navy-800 dark:bg-navy-900 md:flex-row md:items-start md:justify-between">
        <div className="flex items-start gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-navy-900 font-display text-xl font-bold text-white">{c.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('')}</div>
          <div>
            <h1 className="font-display text-2xl font-bold text-navy-900 dark:text-white">{c.name}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-500">
              {c.brand && <span>{c.brand}</span>}{cat && <Badge color={cat.color}>{pick(cat.name, cat.name_ar)}</Badge>}<StatusBadge status={c.status} />
              {c.city && <span>{c.city}{c.country && c.country !== 'Saudi Arabia' ? `, ${c.country}` : ''}</span>}
            </div>
            <div className="mt-3"><ContactLinks size="md" phone={c.phone} email={c.email} linkedin={c.linkedin} website={c.website} maps={c.maps_url || c.office_location} /></div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {can('ai') && <Button variant="secondary" icon={<Bot className="h-4 w-4" />} onClick={() => nav(`/assistant?company=${c.id}`)}>AI draft</Button>}
          {can('activities', 'write') && <Button variant="secondary" icon={<Plus className="h-4 w-4" />} onClick={() => setModal('activity')}>Follow-up</Button>}
          {can('opportunities', 'write') && <Button variant="red" icon={<Plus className="h-4 w-4" />} onClick={() => setModal('opp')}>Opportunity</Button>}
          {can('clients', 'write') && <Button variant="secondary" icon={<Pencil className="h-4 w-4" />} onClick={() => setModal('edit')}>{t('edit')}</Button>}
          {can('clients', 'delete') && <Button variant="ghost" icon={<Trash2 className="h-4 w-4 text-red-600" />} onClick={del} />}
        </div>
      </div>

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Card><Stat label="Open opportunities" value={openOpps.length} sub={fmtCompact(openOpps.reduce((a, o) => a + oppValue(o), 0))} /></Card>
        <Card><Stat label="Won projects" value={(opps.data ?? []).filter((o) => ['po_received', 'project_awarded'].includes(o.stage)).length} /></Card>
        <Card><Stat label="Pending follow-ups" value={<span className={pending.some((a) => new Date(a.due_at) < new Date()) ? 'text-red-600' : ''}>{pending.length}</span>} sub={pending[0] ? `Next: ${fmtDate(pending[0].due_at)}` : undefined} /></Card>
        <Card><Stat label="Vendor status" value={vendors.data?.[0] ? <StatusBadge status={vendors.data[0].status} /> : 'Not registered'} sub={vendors.data?.[0]?.expiry_date ? `Expires ${fmtDate(vendors.data[0].expiry_date)}` : undefined} /></Card>
      </div>

      <Tabs value={tab} onChange={setTab} tabs={[
        { key: 'overview', label: `${t('details')} & ${t('contacts')} (${contacts.data?.length ?? 0})` },
        { key: 'opps', label: `${t('opportunities')} (${opps.data?.length ?? 0})` },
        { key: 'acts', label: `${t('followUps')} (${pending.length})` },
        { key: 'comms', label: `${t('communication')} (${comms.data?.length ?? 0})` },
        { key: 'vendor', label: t('vendors') },
        { key: 'docs', label: t('documents') },
      ]} />

      {tab === 'overview' && (
        <div className="grid gap-5 lg:grid-cols-3">
          <Card title={t('details')}>
            <dl className="space-y-3 text-sm">
              {[['Office location', c.office_location], ['City', c.city], ['Country', c.country], ['Office phone', c.phone], ['Email', c.email], ['Website', c.website], ['CR number', c.cr_number], ['VAT number', c.vat_number], ['Source', c.source], ['Owner', lk.profileById[c.owner_id ?? '']?.full_name], ['Created', fmtDate(c.created_at)]].map(([k, v]) => (
                <div key={k as string} className="flex justify-between gap-3"><dt className="text-slate-400">{k}</dt><dd className="text-end font-medium break-all">{v || '—'}</dd></div>
              ))}
            </dl>
            {c.notes && <p className="mt-4 whitespace-pre-line rounded-lg bg-slate-50 p-3 text-sm dark:bg-navy-800">{c.notes}</p>}
          </Card>
          <Card className="lg:col-span-2" title={t('contacts')} actions={can('clients', 'write') && <Button size="sm" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => setContactEdit({ company_id: c.id })}>Add contact</Button>}>
            {(contacts.data ?? []).length === 0 ? <EmptyState title="No contacts yet" /> : (
              <ul className="divide-y divide-slate-100 dark:divide-navy-800">
                {(contacts.data ?? []).map((ct) => (
                  <li key={ct.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 font-medium">{ct.full_name}{ct.is_primary && <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />}</div>
                      <div className="text-xs text-slate-500">{ct.designation}{ct.mobile && ` · ${ct.mobile}`}{ct.email && ` · ${ct.email}`}</div>
                    </div>
                    <ContactLinks mobile={ct.mobile} whatsapp={ct.whatsapp} email={ct.email} linkedin={ct.linkedin} />
                    {can('clients', 'write') && (
                      <div className="flex gap-0.5">
                        {!ct.is_primary && <button className="rounded p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-navy-800" title="Make primary" onClick={() => makePrimary(ct)}><Star className="h-4 w-4" /></button>}
                        <button className="rounded p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-navy-800" title="Edit" onClick={() => setContactEdit(ct)}><Pencil className="h-4 w-4" /></button>
                        <button className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600" title="Remove" onClick={() => delContact(ct)}><Trash2 className="h-4 w-4" /></button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}

      {tab === 'opps' && (
        <Card padded={false}>
          {(opps.data ?? []).length === 0 ? <EmptyState title="No opportunities" /> : (
            <ul className="divide-y divide-slate-100 dark:divide-navy-800">
              {(opps.data ?? []).map((o) => (
                <li key={o.id} onClick={() => nav(`/opportunities/${o.id}`)} className="flex cursor-pointer flex-wrap items-center gap-3 px-4 py-3 hover:bg-slate-50 dark:hover:bg-navy-800/50">
                  <div className="min-w-0 flex-1"><div className="font-medium">{o.project_name}</div><div className="text-xs text-slate-400">{o.ref_no} · {o.work_type} · {o.location}</div></div>
                  <StageBadge stage={o.stage} /><PriorityBadge priority={o.priority} />
                  <span className="w-28 text-end font-semibold tabular-nums">{fmtCompact(oppValue(o))}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {tab === 'acts' && <Card title={t('followUps')} actions={can('activities', 'write') && <Button size="sm" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => setModal('activity')}>New</Button>}><ActivityList items={[...pending, ...(acts.data ?? []).filter((a) => a.status !== 'pending')]} showLinks={false} /></Card>}

      {tab === 'comms' && <Card title={t('communication')} actions={can('clients', 'write') && <Button size="sm" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => setModal('comm')}>Log interaction</Button>}><CommsTimeline items={comms.data ?? []} /></Card>}

      {tab === 'vendor' && (
        <Card title={t('vendors')} actions={can('vendors', 'write') && <Button size="sm" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => setModal('vendor')}>New registration</Button>}>
          {(vendors.data ?? []).length === 0 ? <EmptyState title="No vendor registrations" /> : (
            <ul className="divide-y divide-slate-100 dark:divide-navy-800">
              {(vendors.data ?? []).map((v) => (
                <li key={v.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                  <div className="flex-1"><div className="font-medium">{v.portal_name}</div><div className="text-xs text-slate-400">{v.vendor_code ?? 'No code yet'} · {v.category_registered ?? ''}</div></div>
                  <StatusBadge status={v.status} /><span className="text-xs text-slate-500">Expires {fmtDate(v.expiry_date)}</span>
                  <Link to="/vendors" className="text-xs text-navy-600 underline">Manage</Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {tab === 'docs' && <Documents entityType="company" entityId={c.id} defaultType="Company Profile" />}

      <CompanyModal open={modal === 'edit'} onClose={() => setModal(null)} record={c} />
      <OpportunityModal open={modal === 'opp'} onClose={() => setModal(null)} defaults={{ company_id: c.id, category_id: c.category_id, contact_id: contacts.data?.[0]?.id, city: c.city }} onSaved={(o) => nav(`/opportunities/${o.id}`)} />
      <ActivityModal open={modal === 'activity'} onClose={() => setModal(null)} defaults={{ company_id: c.id, contact_id: contacts.data?.[0]?.id }} />
      <CommunicationModal open={modal === 'comm'} onClose={() => setModal(null)} defaults={{ company_id: c.id, contact_id: contacts.data?.[0]?.id }} />
      <VendorModal open={modal === 'vendor'} onClose={() => setModal(null)} defaults={{ company_id: c.id }} />
      <ContactModal open={!!contactEdit} onClose={() => setContactEdit(null)} record={contactEdit} defaults={{ company_id: c.id }} />
    </div>
  );
}
