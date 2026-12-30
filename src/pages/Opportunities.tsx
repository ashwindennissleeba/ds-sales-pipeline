import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { ClipboardPaste, Download, Pencil, Plus, Search, SlidersHorizontal, Trash2, Upload, X } from 'lucide-react';
import { errMsg, useLookups, useRows } from '../lib/api';
import { useAuth } from '../lib/auth';
import { CITIES, PRIORITIES, STAGES, STAGE_MAP, WORK_TYPES } from '../lib/constants';
import { exportCSV, exportXLSX, tableSheet, type Col } from '../lib/exporters';
import { fmtCompact, fmtDate, fmtSAR, normalize, parseDMY, todayISO } from '../lib/format';
import { useI18n } from '../lib/i18n';
import { grossProfit, oppValue, weighted } from '../lib/metrics';
import { supabase } from '../lib/supabase';
import type { Opportunity } from '../lib/types';
import { Button, Card, Field, Input, Modal, PageHeader, PriorityBadge, Select, StageBadge } from '../components/ui';
import { DataTable, type Column } from '../components/DataTable';
import { DateInput } from '../components/DateInput';
import { OpportunityModal } from '../components/Forms';
import { ImportModal, type ImportConfig } from '../components/ImportModal';
import { useToast } from '../components/Toast';

export default function Opportunities() {
  const { t, pick } = useI18n();
  const { can, viewAll } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const { toast, confirm } = useToast();
  const lk = useLookups();
  const [params, setParams] = useSearchParams();
  const { data = [], isLoading } = useRows<Opportunity>('opportunities', { order: ['created_at', false] });
  const [q, setQ] = useState('');
  const [showAdv, setShowAdv] = useState(false);
  const [f, setF] = useState({ category: '', owner: '', priority: '', work: '', city: '', min: '', max: '', from: '', to: '', overdue: false });
  const stage = params.get('stage') ?? '';
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [creating, setCreating] = useState(false);
  const [importing, setImporting] = useState<false | 'file' | 'paste'>(false);
  const [bulk, setBulk] = useState(false);
  const [bulkField, setBulkField] = useState('stage');
  const [bulkValue, setBulkValue] = useState('');
  const today = todayISO();

  const rows = useMemo(() => data.filter((o) => {
    if (stage === 'open' ? STAGE_MAP[o.stage]?.group !== 'open' : stage && o.stage !== stage) return false;
    if (f.category && o.category_id !== f.category) return false;
    if (f.owner && o.owner_id !== f.owner) return false;
    if (f.priority && o.priority !== f.priority) return false;
    if (f.work && o.work_type !== f.work) return false;
    if (f.city && o.city !== f.city) return false;
    if (f.min && oppValue(o) < Number(f.min)) return false;
    if (f.max && oppValue(o) > Number(f.max)) return false;
    if (f.from && (!o.expected_award_date || o.expected_award_date < f.from)) return false;
    if (f.to && (!o.expected_award_date || o.expected_award_date > f.to)) return false;
    if (f.overdue && !(o.next_follow_up && o.next_follow_up < today && STAGE_MAP[o.stage]?.group === 'open')) return false;
    if (q) {
      const hay = `${o.project_name} ${o.ref_no} ${o.location ?? ''} ${o.scope ?? ''} ${lk.companyById[o.company_id ?? '']?.name ?? ''}`.toLowerCase();
      if (!hay.includes(q.toLowerCase())) return false;
    }
    return true;
  }), [data, stage, f, q, lk.companyById, today]);

  const columns: Column<Opportunity>[] = [
    { key: 'project_name', header: 'Project', render: (o) => <div><div className="font-semibold text-navy-900 dark:text-white">{o.project_name}</div><div className="text-xs text-slate-400">{o.ref_no} · {o.work_type}</div></div> },
    { key: 'company', header: 'Client', sortValue: (o) => lk.companyById[o.company_id ?? '']?.name, render: (o) => lk.companyById[o.company_id ?? '']?.name ?? '—' },
    { key: 'stage', header: t('stage'), sortValue: (o) => STAGES.findIndex((s) => s.key === o.stage), render: (o) => <StageBadge stage={o.stage} /> },
    { key: 'value', header: t('value'), align: 'right', sortValue: oppValue, render: (o) => fmtCompact(oppValue(o)) },
    { key: 'probability', header: 'Prob.', align: 'right', render: (o) => `${o.probability}%` },
    { key: 'weighted', header: 'Weighted', align: 'right', mobile: false, sortValue: weighted, render: (o) => fmtCompact(weighted(o)) },
    { key: 'expected_award_date', header: t('expectedAward'), render: (o) => fmtDate(o.expected_award_date) },
    { key: 'next_follow_up', header: t('nextFollowUp'), render: (o) => <span className={clsx(o.next_follow_up && o.next_follow_up < today && STAGE_MAP[o.stage]?.group === 'open' && 'font-semibold text-red-600')}>{fmtDate(o.next_follow_up)}</span> },
    { key: 'priority', header: t('priority'), mobile: false, sortValue: (o) => PRIORITIES.findIndex((p) => p.key === o.priority), render: (o) => <PriorityBadge priority={o.priority} /> },
    { key: 'owner', header: t('owner'), mobile: false, sortValue: (o) => lk.profileById[o.owner_id ?? '']?.full_name, render: (o) => lk.profileById[o.owner_id ?? '']?.full_name ?? '—' },
  ];

  const exportCols: Col<Opportunity>[] = [
    { header: 'Ref', value: (o) => o.ref_no, width: 11 }, { header: 'Project', value: (o) => o.project_name, width: 36 }, { header: 'Client', value: (o) => lk.companyById[o.company_id ?? '']?.name, width: 28 },
    { header: 'Contact', value: (o) => lk.contactById[o.contact_id ?? '']?.full_name }, { header: 'Category', value: (o) => lk.categoryById[o.category_id ?? '']?.name },
    { header: 'Work Type', value: (o) => o.work_type }, { header: 'Location', value: (o) => o.location }, { header: 'City', value: (o) => o.city },
    { header: 'Stage', value: (o) => STAGE_MAP[o.stage]?.en }, { header: 'Estimated Value (SAR)', value: (o) => o.estimated_value }, { header: 'Quotation Value (SAR)', value: (o) => o.quotation_value },
    { header: 'Estimated Cost (SAR)', value: (o) => o.estimated_cost }, { header: 'Gross Profit (SAR)', value: (o) => grossProfit(o) }, { header: 'Probability %', value: (o) => o.probability },
    { header: 'Weighted (SAR)', value: (o) => Math.round(weighted(o)) }, { header: 'Expected Award', value: (o) => fmtDate(o.expected_award_date) }, { header: 'Next Follow-up', value: (o) => fmtDate(o.next_follow_up) },
    { header: 'Priority', value: (o) => o.priority }, { header: 'Source', value: (o) => o.source }, { header: 'Owner', value: (o) => lk.profileById[o.owner_id ?? '']?.full_name },
    { header: 'Scope', value: (o) => o.scope, width: 40 }, { header: 'Lost Reason', value: (o) => o.lost_reason }, { header: 'Remarks', value: (o) => o.remarks, width: 30 }, { header: 'Created', value: (o) => fmtDate(o.created_at) },
  ];
  const exportRows = selected.size ? rows.filter((r) => selected.has(r.id)) : rows;

  const applyBulk = async () => {
    const { data: n, error } = await supabase.rpc('bulk_update_opportunities', { p_ids: [...selected], p_changes: { [bulkField]: bulkValue || null } });
    if (error) return toast(errMsg(error), 'error');
    toast(`Updated ${n} opportunities`); setBulk(false); setSelected(new Set()); qc.invalidateQueries();
  };
  const bulkDelete = async () => {
    if (!(await confirm(`Delete ${selected.size} opportunities with their follow-ups and award records?`, { ok: 'Delete' }))) return;
    const { error } = await supabase.from('opportunities').delete().in('id', [...selected]);
    if (error) return toast(errMsg(error), 'error');
    toast('Deleted'); setSelected(new Set()); qc.invalidateQueries();
  };

  const stageKey = (s: string) => STAGES.find((x) => normalize(x.en) === normalize(s) || x.key === s.toLowerCase())?.key ?? 'new_lead';
  const importConfig: ImportConfig = {
    title: 'Import opportunities',
    fields: [
      { key: 'project_name', label: 'Project Name', required: true, aliases: ['project', 'opportunity'] },
      { key: 'company', label: 'Client', required: true, aliases: ['company', 'client name'] },
      { key: 'stage', label: 'Stage' }, { key: 'work_type', label: 'Work Type', aliases: ['scope type', 'trade'] },
      { key: 'location', label: 'Location' }, { key: 'city', label: 'City' }, { key: 'estimated_value', label: 'Estimated Value', aliases: ['value', 'amount'] },
      { key: 'quotation_value', label: 'Quotation Value' }, { key: 'estimated_cost', label: 'Estimated Cost' }, { key: 'probability', label: 'Probability' },
      { key: 'expected_award_date', label: 'Expected Award Date' }, { key: 'next_follow_up', label: 'Next Follow-up' }, { key: 'priority', label: 'Priority' },
      { key: 'scope', label: 'Scope' }, { key: 'remarks', label: 'Remarks' },
    ],
    example: ['Hotel Lobby Renovation', 'Al Nakheel Hospitality Group', 'Quotation Submitted', 'Interior Fit-out', 'Olaya', 'Riyadh', 4850000, '', 3800000, 50, '15/01/2027', '02/12/2026', 'high', 'Lobby and F&B fit-out', ''],
    duplicateOf: (row, earlier) => {
      const n = normalize(row.project_name);
      const ex = data.find((o) => normalize(o.project_name) === n && normalize(lk.companyById[o.company_id ?? '']?.name) === normalize(row.company));
      if (ex) return ex.ref_no;
      return earlier.some((e) => normalize(e.project_name) === n && normalize(e.company) === normalize(row.company)) ? 'earlier row' : null;
    },
    insert: async (list) => {
      const byName = Object.fromEntries(lk.companies.map((c) => [normalize(c.name), c.id]));
      for (const name of new Set(list.map((r) => r.company).filter((c) => !byName[normalize(c)]))) {
        const { data: c, error } = await supabase.from('companies').insert({ name, source: 'Import' }).select('id').single();
        if (error) throw error; byName[normalize(name)] = c.id;
      }
      const num = (s: string) => (s === '' || s === undefined ? null : Number(String(s).replace(/[^\d.\-]/g, '')) || null);
      const rowsToInsert = list.map((r) => {
        const st = r.stage ? stageKey(r.stage) : 'new_lead';
        return {
          project_name: r.project_name, company_id: byName[normalize(r.company)], stage: st, work_type: r.work_type || 'Interior Fit-out', location: r.location || null, city: r.city || null,
          estimated_value: num(r.estimated_value) ?? 0, quotation_value: num(r.quotation_value), estimated_cost: num(r.estimated_cost),
          probability: num(r.probability) ?? STAGE_MAP[st].probability, expected_award_date: parseDMY(r.expected_award_date), next_follow_up: parseDMY(r.next_follow_up),
          priority: PRIORITIES.some((p) => p.key === r.priority?.toLowerCase()) ? r.priority.toLowerCase() : 'medium', scope: r.scope || null, remarks: r.remarks || null, source: 'Import',
        };
      });
      for (let i = 0; i < rowsToInsert.length; i += 200) { const { error } = await supabase.from('opportunities').insert(rowsToInsert.slice(i, i + 200)); if (error) throw error; }
      qc.invalidateQueries(); return rowsToInsert.length;
    },
  };

  const setStage = (s: string) => { if (s) params.set('stage', s); else params.delete('stage'); setParams(params, { replace: true }); };
  const activeFilters = Object.values(f).filter(Boolean).length + (stage ? 1 : 0);

  return (
    <div>
      <PageHeader title={t('opportunities')} subtitle={`${rows.length} shown · ${fmtSAR(rows.reduce((a, o) => a + oppValue(o), 0))} total · ${fmtSAR(rows.reduce((a, o) => a + weighted(o), 0))} weighted`}
        actions={<>
          {can('opportunities', 'write') && <Button variant="secondary" icon={<Upload className="h-4 w-4" />} onClick={() => setImporting('file')}>{t('import')}</Button>}
          {can('opportunities', 'write') && <Button variant="secondary" icon={<ClipboardPaste className="h-4 w-4" />} onClick={() => setImporting('paste')}>Paste from Excel</Button>}
          <Button variant="secondary" icon={<Download className="h-4 w-4" />} onClick={() => exportXLSX('Opportunities', [tableSheet('Opportunities', exportRows, exportCols)])}>Excel</Button>
          <Button variant="secondary" onClick={() => exportCSV('Opportunities', exportRows, exportCols)}>CSV</Button>
          {can('opportunities', 'write') && <Button variant="red" icon={<Plus className="h-4 w-4" />} onClick={() => setCreating(true)}>New opportunity</Button>}
        </>} />
      <Card padded={false}>
        <div className="flex flex-wrap gap-2 border-b border-slate-100 p-3 dark:border-navy-800">
          <div className="relative min-w-[200px] flex-1"><Search className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><Input className="ps-9" placeholder={t('search')} value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <Select className="!w-48" value={stage} onChange={(e) => setStage(e.target.value)}><option value="">All stages</option><option value="open">All open stages</option>{STAGES.map((s) => <option key={s.key} value={s.key}>{pick(s.en, s.ar)}</option>)}</Select>
          <Button variant="secondary" icon={<SlidersHorizontal className="h-4 w-4" />} onClick={() => setShowAdv(!showAdv)}>{t('filters')}{activeFilters ? ` (${activeFilters})` : ''}</Button>
          {activeFilters > 0 && <Button variant="ghost" onClick={() => { setF({ category: '', owner: '', priority: '', work: '', city: '', min: '', max: '', from: '', to: '', overdue: false }); setStage(''); }}>{t('clear')}</Button>}
        </div>
        {showAdv && (
          <div className="grid grid-cols-2 gap-3 border-b border-slate-100 bg-slate-50/60 p-3 dark:border-navy-800 dark:bg-navy-950/40 md:grid-cols-4 lg:grid-cols-6">
            <Field label={t('category')}><Select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}><option value="">All</option>{lk.categories.map((c) => <option key={c.id} value={c.id}>{pick(c.name, c.name_ar)}</option>)}</Select></Field>
            {viewAll && <Field label={t('owner')}><Select value={f.owner} onChange={(e) => setF({ ...f, owner: e.target.value })}><option value="">All</option>{lk.profiles.map((p) => <option key={p.id} value={p.id}>{p.full_name || p.email}</option>)}</Select></Field>}
            <Field label={t('priority')}><Select value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value })}><option value="">All</option>{PRIORITIES.map((p) => <option key={p.key} value={p.key}>{pick(p.en, p.ar)}</option>)}</Select></Field>
            <Field label="Work type"><Select value={f.work} onChange={(e) => setF({ ...f, work: e.target.value })}><option value="">All</option>{WORK_TYPES.map((w) => <option key={w}>{w}</option>)}</Select></Field>
            <Field label="City"><Select value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })}><option value="">All</option>{CITIES.map((c) => <option key={c}>{c}</option>)}</Select></Field>
            <Field label="Min value (SAR)"><Input type="number" value={f.min} onChange={(e) => setF({ ...f, min: e.target.value })} /></Field>
            <Field label="Max value (SAR)"><Input type="number" value={f.max} onChange={(e) => setF({ ...f, max: e.target.value })} /></Field>
            <Field label="Award from"><DateInput value={f.from} onChange={(v) => setF({ ...f, from: v })} /></Field>
            <Field label="Award to"><DateInput value={f.to} onChange={(v) => setF({ ...f, to: v })} /></Field>
            <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" className="accent-red-600" checked={f.overdue} onChange={(e) => setF({ ...f, overdue: e.target.checked })} /><span className="text-red-600">Overdue follow-up only</span></label>
          </div>
        )}
        {selected.size > 0 && (
          <div className="flex flex-wrap items-center gap-2 bg-navy-50 px-4 py-2 text-sm dark:bg-navy-800">
            <span className="font-semibold">{selected.size} {t('selected')}</span>
            {can('opportunities', 'write') && <Button size="sm" variant="secondary" icon={<Pencil className="h-3.5 w-3.5" />} onClick={() => { setBulk(true); setBulkField('stage'); setBulkValue('new_lead'); }}>{t('bulkEdit')}</Button>}
            {can('opportunities', 'delete') && <Button size="sm" variant="danger" icon={<Trash2 className="h-3.5 w-3.5" />} onClick={bulkDelete}>{t('delete')}</Button>}
            <Button size="sm" variant="ghost" icon={<X className="h-3.5 w-3.5" />} onClick={() => setSelected(new Set())}>{t('clear')}</Button>
          </div>
        )}
        <div className="p-3"><DataTable rows={rows} columns={columns} loading={isLoading} selectable selected={selected} onSelect={setSelected} onRowClick={(o) => nav(`/opportunities/${o.id}`)}
          rowClass={(o) => (o.next_follow_up && o.next_follow_up < today && STAGE_MAP[o.stage]?.group === 'open' ? 'overdue-row' : undefined)} /></div>
      </Card>

      <OpportunityModal open={creating} onClose={() => setCreating(false)} onSaved={(o) => nav(`/opportunities/${o.id}`)} />
      <ImportModal open={!!importing} initialMode={importing || 'file'} onClose={() => setImporting(false)} config={importConfig} />
      <Modal open={bulk} onClose={() => setBulk(false)} title={`Bulk edit ${selected.size} opportunities`} size="sm"
        footer={<><Button variant="secondary" onClick={() => setBulk(false)}>{t('cancel')}</Button><Button onClick={applyBulk}>{t('apply')}</Button></>}>
        <div className="space-y-3">
          <Field label="Field"><Select value={bulkField} onChange={(e) => { setBulkField(e.target.value); setBulkValue(e.target.value === 'stage' ? 'new_lead' : e.target.value === 'priority' ? 'medium' : ''); }}>
            <option value="stage">Stage</option><option value="priority">Priority</option><option value="owner_id">Owner</option><option value="category_id">Category</option><option value="probability">Probability</option><option value="next_follow_up">Next follow-up</option>
          </Select></Field>
          <Field label="New value">
            {bulkField === 'stage' ? <Select value={bulkValue} onChange={(e) => setBulkValue(e.target.value)}>{STAGES.map((s) => <option key={s.key} value={s.key}>{s.en}</option>)}</Select>
              : bulkField === 'priority' ? <Select value={bulkValue} onChange={(e) => setBulkValue(e.target.value)}>{PRIORITIES.map((p) => <option key={p.key} value={p.key}>{p.en}</option>)}</Select>
                : bulkField === 'owner_id' ? <Select value={bulkValue} onChange={(e) => setBulkValue(e.target.value)}><option value="">—</option>{lk.profiles.map((p) => <option key={p.id} value={p.id}>{p.full_name || p.email}</option>)}</Select>
                  : bulkField === 'category_id' ? <Select value={bulkValue} onChange={(e) => setBulkValue(e.target.value)}><option value="">—</option>{lk.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
                    : bulkField === 'next_follow_up' ? <DateInput value={bulkValue} onChange={setBulkValue} />
                      : <Input type="number" min={0} max={100} value={bulkValue} onChange={(e) => setBulkValue(e.target.value)} />}
          </Field>
        </div>
      </Modal>
    </div>
  );
}
