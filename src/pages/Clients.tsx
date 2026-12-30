import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ClipboardPaste, Download, Pencil, Plus, Search, Trash2, Upload, X } from 'lucide-react';
import { errMsg, useLookups, useRows } from '../lib/api';
import { useAuth } from '../lib/auth';
import { CITIES, COMPANY_STATUSES, label } from '../lib/constants';
import { exportCSV, exportXLSX, tableSheet, type Col } from '../lib/exporters';
import { fmtCompact, fmtDate, normalize } from '../lib/format';
import { useI18n } from '../lib/i18n';
import { isOpen, oppValue } from '../lib/metrics';
import { supabase } from '../lib/supabase';
import type { Company, Contact, Opportunity } from '../lib/types';
import { Badge, Button, Card, Field, Input, Modal, PageHeader, Select, StatusBadge } from '../components/ui';
import { DataTable, type Column } from '../components/DataTable';
import { ContactLinks } from '../components/ContactLinks';
import { CompanyModal } from '../components/Forms';
import { ImportModal, type ImportConfig } from '../components/ImportModal';
import { CardScanner } from '../components/CardScanner';
import { useToast } from '../components/Toast';

type Row = Company & { primary?: Contact; contactCount: number; openCount: number; pipeline: number };

export default function Clients() {
  const { t, pick } = useI18n();
  const { can, viewAll } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const { toast, confirm } = useToast();
  const lk = useLookups();
  const companiesQ = useRows<Company>('companies', { order: ['name'] });
  const contactsQ = useRows<Contact>('contacts');
  const oppsQ = useRows<Opportunity>('opportunities', { select: 'id,company_id,stage,estimated_value,quotation_value,probability' });
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [status, setStatus] = useState('');
  const [city, setCity] = useState('');
  const [owner, setOwner] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<Partial<Company> | null>(null);
  const [importing, setImporting] = useState<false | 'file' | 'paste'>(false);
  const [bulk, setBulk] = useState(false);
  const [bulkField, setBulkField] = useState('category_id');
  const [bulkValue, setBulkValue] = useState('');

  const rows: Row[] = useMemo(() => {
    const contacts = contactsQ.data ?? [];
    const opps = oppsQ.data ?? [];
    return (companiesQ.data ?? []).map((c) => {
      const cs = contacts.filter((x) => x.company_id === c.id);
      const os = opps.filter((o) => o.company_id === c.id && isOpen(o as Opportunity));
      return { ...c, primary: cs.find((x) => x.is_primary) ?? cs[0], contactCount: cs.length, openCount: os.length, pipeline: os.reduce((a, o) => a + oppValue(o), 0) };
    }).filter((c) => {
      if (cat && c.category_id !== cat) return false;
      if (status && c.status !== status) return false;
      if (city && c.city !== city) return false;
      if (owner && c.owner_id !== owner) return false;
      if (q) {
        const hay = `${c.name} ${c.brand ?? ''} ${c.email ?? ''} ${c.phone ?? ''} ${c.city ?? ''} ${c.primary?.full_name ?? ''} ${c.primary?.mobile ?? ''}`.toLowerCase();
        if (!hay.includes(q.toLowerCase())) return false;
      }
      return true;
    });
  }, [companiesQ.data, contactsQ.data, oppsQ.data, q, cat, status, city, owner]);

  const columns: Column<Row>[] = [
    { key: 'name', header: t('company'), render: (r) => <div><div className="font-semibold text-navy-900 dark:text-white">{r.name}{r.is_sample && <Badge className="ms-1.5 bg-slate-100 text-slate-500 dark:bg-navy-800">sample</Badge>}</div>{r.brand && <div className="text-xs text-slate-400">{r.brand}</div>}</div> },
    { key: 'category', header: t('category'), sortValue: (r) => lk.categoryById[r.category_id ?? '']?.name, render: (r) => { const c = lk.categoryById[r.category_id ?? '']; return c ? <Badge color={c.color}>{pick(c.name, c.name_ar)}</Badge> : '—'; } },
    { key: 'contact', header: 'Primary contact', sortValue: (r) => r.primary?.full_name, render: (r) => r.primary ? <div><div>{r.primary.full_name}</div><div className="text-xs text-slate-400">{r.primary.designation}{r.contactCount > 1 ? ` · +${r.contactCount - 1}` : ''}</div></div> : '—' },
    { key: 'city', header: 'City', render: (r) => r.city ?? '—' },
    { key: 'status', header: t('status'), render: (r) => <StatusBadge status={r.status} /> },
    { key: 'openCount', header: 'Open deals', align: 'right', render: (r) => r.openCount || '—' },
    { key: 'pipeline', header: t('pipelineValue'), align: 'right', render: (r) => (r.pipeline ? fmtCompact(r.pipeline) : '—') },
    { key: 'owner', header: t('owner'), mobile: false, sortValue: (r) => lk.profileById[r.owner_id ?? '']?.full_name, render: (r) => lk.profileById[r.owner_id ?? '']?.full_name ?? '—' },
    { key: 'links', header: '', mobile: false, render: (r) => <ContactLinks phone={r.phone} mobile={r.primary?.mobile} whatsapp={r.primary?.whatsapp} email={r.primary?.email ?? r.email} linkedin={r.linkedin} website={r.website} maps={r.maps_url || r.office_location} /> },
  ];

  const exportCols: Col<Row>[] = [
    { header: 'Company', value: (r) => r.name, width: 32 }, { header: 'Brand', value: (r) => r.brand }, { header: 'Category', value: (r) => lk.categoryById[r.category_id ?? '']?.name },
    { header: 'Status', value: (r) => label(r.status) }, { header: 'Primary Contact', value: (r) => r.primary?.full_name }, { header: 'Designation', value: (r) => r.primary?.designation },
    { header: 'Mobile', value: (r) => r.primary?.mobile }, { header: 'WhatsApp', value: (r) => r.primary?.whatsapp }, { header: 'Contact Email', value: (r) => r.primary?.email },
    { header: 'Office Phone', value: (r) => r.phone }, { header: 'Email', value: (r) => r.email }, { header: 'Website', value: (r) => r.website }, { header: 'LinkedIn', value: (r) => r.linkedin },
    { header: 'Office Location', value: (r) => r.office_location, width: 30 }, { header: 'City', value: (r) => r.city }, { header: 'Country', value: (r) => r.country },
    { header: 'CR', value: (r) => r.cr_number }, { header: 'VAT', value: (r) => r.vat_number }, { header: 'Source', value: (r) => r.source },
    { header: 'Open Deals', value: (r) => r.openCount }, { header: 'Pipeline (SAR)', value: (r) => r.pipeline }, { header: 'Owner', value: (r) => lk.profileById[r.owner_id ?? '']?.full_name },
    { header: 'Created', value: (r) => fmtDate(r.created_at) },
  ];
  const exportRows = selected.size ? rows.filter((r) => selected.has(r.id)) : rows;

  const applyBulk = async () => {
    const ids = [...selected];
    const { error } = await supabase.from('companies').update({ [bulkField]: bulkValue || null }).in('id', ids);
    if (error) return toast(errMsg(error), 'error');
    toast(`Updated ${ids.length} clients`); setBulk(false); setSelected(new Set()); qc.invalidateQueries({ queryKey: ['companies'] });
  };
  const bulkDelete = async () => {
    if (!(await confirm(`Delete ${selected.size} clients and all their contacts, activities and communication history? Opportunities will be kept but unlinked.`, { ok: 'Delete' }))) return;
    const { error } = await supabase.from('companies').delete().in('id', [...selected]);
    if (error) return toast(errMsg(error), 'error');
    toast(`Deleted ${selected.size} clients`); setSelected(new Set()); qc.invalidateQueries();
  };

  const importConfig: ImportConfig = {
    title: 'Import clients',
    fields: [
      { key: 'name', label: 'Company Name', required: true, aliases: ['company', 'client', 'organization'] },
      { key: 'brand', label: 'Brand' }, { key: 'category', label: 'Category', aliases: ['industry', 'sector'] }, { key: 'status', label: 'Status' },
      { key: 'phone', label: 'Office Phone', aliases: ['phone', 'telephone', 'tel'] }, { key: 'email', label: 'Company Email', aliases: ['email'] },
      { key: 'website', label: 'Website', aliases: ['web', 'url'] }, { key: 'linkedin', label: 'LinkedIn' },
      { key: 'office_location', label: 'Office Location', aliases: ['address', 'location'] }, { key: 'city', label: 'City' }, { key: 'country', label: 'Country' },
      { key: 'source', label: 'Source' }, { key: 'contact', label: 'Contact Person', aliases: ['contact name', 'contactperson', 'name'] },
      { key: 'designation', label: 'Designation', aliases: ['title', 'position', 'job title'] }, { key: 'mobile', label: 'Mobile', aliases: ['mobile no', 'cell'] },
      { key: 'whatsapp', label: 'WhatsApp' }, { key: 'contact_email', label: 'Contact Email' }, { key: 'notes', label: 'Notes', aliases: ['remarks'] },
    ],
    example: ['Al Nakheel Hospitality Group', 'Nakheel Hotels', 'Hospitality', 'prospect', '+966 11 465 2200', 'info@example.sa', 'https://example.sa', '', 'King Fahd Rd, Riyadh', 'Riyadh', 'Saudi Arabia', 'Referral', 'Faisal Al Harbi', 'Projects Director', '+966 50 341 2290', '', 'faisal@example.sa', ''],
    duplicateOf: (row, earlier) => {
      const n = normalize(row.name);
      const ex = (companiesQ.data ?? []).find((c) => normalize(c.name) === n || (row.email && c.email && c.email.toLowerCase() === row.email.toLowerCase()));
      if (ex) return ex.name;
      if (earlier.some((e) => normalize(e.name) === n)) return 'earlier row';
      return null;
    },
    insert: async (list) => {
      const catByName = Object.fromEntries(lk.categories.map((c) => [c.name.toLowerCase(), c.id]));
      for (const name of new Set(list.map((r) => r.category).filter((c) => c && !catByName[c.toLowerCase()]))) {
        const { data } = await supabase.from('categories').insert({ name, is_custom: true }).select().single();
        if (data) catByName[name.toLowerCase()] = data.id;
      }
      let n = 0;
      for (let i = 0; i < list.length; i += 200) {
        const chunk = list.slice(i, i + 200);
        const { data, error } = await supabase.from('companies').insert(chunk.map((r) => ({
          name: r.name, brand: r.brand || null, category_id: r.category ? catByName[r.category.toLowerCase()] ?? null : null,
          status: COMPANY_STATUSES.includes(r.status?.toLowerCase()) ? r.status.toLowerCase() : 'prospect', phone: r.phone || null, email: r.email || null,
          website: r.website || null, linkedin: r.linkedin || null, office_location: r.office_location || null, city: r.city || null,
          country: r.country || 'Saudi Arabia', source: r.source || 'Import', notes: r.notes || null,
        }))).select('id');
        if (error) throw error;
        const contacts = chunk.flatMap((r, j) => (r.contact ? [{ company_id: data![j].id, full_name: r.contact, designation: r.designation || null, mobile: r.mobile || null, whatsapp: r.whatsapp || r.mobile || null, email: r.contact_email || null, is_primary: true }] : []));
        if (contacts.length) { const { error: e2 } = await supabase.from('contacts').insert(contacts); if (e2) throw e2; }
        n += chunk.length;
      }
      qc.invalidateQueries();
      return n;
    },
  };

  return (
    <div>
      <PageHeader title={t('clients')} subtitle={`${rows.length} of ${companiesQ.data?.length ?? 0} clients`}
        actions={<>
          {can('clients', 'write') && <CardScanner onExtracted={(p) => setEditing(p as Partial<Company>)} />}
          {can('clients', 'write') && <Button variant="secondary" icon={<Upload className="h-4 w-4" />} onClick={() => setImporting('file')}>{t('import')}</Button>}
          {can('clients', 'write') && <Button variant="secondary" icon={<ClipboardPaste className="h-4 w-4" />} onClick={() => setImporting('paste')}>Paste from Excel</Button>}
          <Button variant="secondary" icon={<Download className="h-4 w-4" />} onClick={() => exportXLSX('Clients', [tableSheet('Clients', exportRows, exportCols)])}>Excel</Button>
          <Button variant="secondary" onClick={() => exportCSV('Clients', exportRows, exportCols)}>CSV</Button>
          {can('clients', 'write') && <Button variant="red" icon={<Plus className="h-4 w-4" />} onClick={() => setEditing({})}>New client</Button>}
        </>} />

      <Card padded={false}>
        <div className="grid grid-cols-2 gap-2 border-b border-slate-100 p-3 dark:border-navy-800 md:grid-cols-5">
          <div className="relative col-span-2 md:col-span-1"><Search className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><Input className="ps-9" placeholder={t('search')} value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <Select value={cat} onChange={(e) => setCat(e.target.value)}><option value="">All categories</option>{lk.categories.map((c) => <option key={c.id} value={c.id}>{pick(c.name, c.name_ar)}</option>)}</Select>
          <Select value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All statuses</option>{COMPANY_STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}</Select>
          <Select value={city} onChange={(e) => setCity(e.target.value)}><option value="">All cities</option>{[...new Set([...CITIES, ...(companiesQ.data ?? []).map((c) => c.city).filter(Boolean) as string[]])].map((c) => <option key={c}>{c}</option>)}</Select>
          {viewAll && <Select value={owner} onChange={(e) => setOwner(e.target.value)}><option value="">All owners</option>{lk.profiles.map((p) => <option key={p.id} value={p.id}>{p.full_name || p.email}</option>)}</Select>}
        </div>
        {selected.size > 0 && (
          <div className="flex flex-wrap items-center gap-2 bg-navy-50 px-4 py-2 text-sm dark:bg-navy-800">
            <span className="font-semibold">{selected.size} {t('selected')}</span>
            {can('clients', 'write') && <Button size="sm" variant="secondary" icon={<Pencil className="h-3.5 w-3.5" />} onClick={() => setBulk(true)}>{t('bulkEdit')}</Button>}
            {can('clients', 'delete') && <Button size="sm" variant="danger" icon={<Trash2 className="h-3.5 w-3.5" />} onClick={bulkDelete}>{t('delete')}</Button>}
            <Button size="sm" variant="ghost" icon={<X className="h-3.5 w-3.5" />} onClick={() => setSelected(new Set())}>{t('clear')}</Button>
          </div>
        )}
        <div className="p-3">
          <DataTable rows={rows} columns={columns} loading={companiesQ.isLoading} selectable selected={selected} onSelect={setSelected} onRowClick={(r) => nav(`/clients/${r.id}`)} />
        </div>
      </Card>

      <CompanyModal open={!!editing} onClose={() => setEditing(null)} record={editing} onSaved={(c) => { if (!editing?.id) nav(`/clients/${c.id}`); }} />
      <ImportModal open={!!importing} initialMode={importing || 'file'} onClose={() => setImporting(false)} config={importConfig} />
      <Modal open={bulk} onClose={() => setBulk(false)} title={`Bulk edit ${selected.size} clients`} size="sm"
        footer={<><Button variant="secondary" onClick={() => setBulk(false)}>{t('cancel')}</Button><Button onClick={applyBulk}>{t('apply')}</Button></>}>
        <div className="space-y-3">
          <Field label="Field"><Select value={bulkField} onChange={(e) => { setBulkField(e.target.value); setBulkValue(e.target.value === 'status' ? 'prospect' : ''); }}>
            <option value="category_id">Category</option><option value="status">Status</option><option value="owner_id">Owner</option><option value="city">City</option><option value="source">Source</option>
          </Select></Field>
          <Field label="New value">
            {bulkField === 'category_id' ? <Select value={bulkValue} onChange={(e) => setBulkValue(e.target.value)}><option value="">—</option>{lk.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
              : bulkField === 'status' ? <Select value={bulkValue} onChange={(e) => setBulkValue(e.target.value)}>{COMPANY_STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}</Select>
                : bulkField === 'owner_id' ? <Select value={bulkValue} onChange={(e) => setBulkValue(e.target.value)}><option value="">Unassigned</option>{lk.profiles.map((p) => <option key={p.id} value={p.id}>{p.full_name || p.email}</option>)}</Select>
                  : bulkField === 'city' ? <Select value={bulkValue} onChange={(e) => setBulkValue(e.target.value)}><option value="">—</option>{CITIES.map((c) => <option key={c}>{c}</option>)}</Select>
                    : <Input value={bulkValue} onChange={(e) => setBulkValue(e.target.value)} />}
          </Field>
        </div>
      </Modal>
    </div>
  );
}
