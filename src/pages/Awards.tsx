import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Pencil, Plus, Search } from 'lucide-react';
import { useLookups, useRows } from '../lib/api';
import { useAuth } from '../lib/auth';
import { HANDOVER_STATUSES, label } from '../lib/constants';
import { exportCSV, exportXLSX, tableSheet, type Col } from '../lib/exporters';
import { fmtCompact, fmtDate, fmtPct, fmtSAR } from '../lib/format';
import { useI18n } from '../lib/i18n';
import type { Award } from '../lib/types';
import { Button, Card, Input, Modal, PageHeader, Select, Stat, StatusBadge } from '../components/ui';
import { DataTable, type Column } from '../components/DataTable';
import { AwardModal } from '../components/Forms';
import { Documents } from '../components/Documents';

export default function Awards() {
  const { t } = useI18n();
  const { can } = useAuth();
  const lk = useLookups();
  const { data = [], isLoading } = useRows<Award>('awards', { order: ['award_date', false] });
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [editing, setEditing] = useState<Partial<Award> | null>(null);
  const [viewing, setViewing] = useState<Award | null>(null);

  const rows = useMemo(() => data.filter((a) => (!status || a.handover_status === status) && (!q || `${a.po_number ?? ''} ${lk.opportunityById[a.opportunity_id ?? '']?.project_name ?? ''} ${lk.companyById[a.company_id ?? '']?.name ?? ''}`.toLowerCase().includes(q.toLowerCase()))), [data, status, q, lk]);
  const gp = (a: Award) => (a.estimated_cost != null ? Number(a.contract_value) - Number(a.estimated_cost) : null);
  const total = rows.reduce((s, a) => s + Number(a.contract_value), 0);

  const columns: Column<Award>[] = [
    { key: 'project', header: 'Project', sortValue: (a) => lk.opportunityById[a.opportunity_id ?? '']?.project_name, render: (a) => <div><div className="font-semibold text-navy-900 dark:text-white">{lk.opportunityById[a.opportunity_id ?? '']?.project_name ?? '—'}</div><div className="text-xs text-slate-400">{lk.opportunityById[a.opportunity_id ?? '']?.ref_no}</div></div> },
    { key: 'company', header: 'Client', sortValue: (a) => lk.companyById[a.company_id ?? '']?.name, render: (a) => lk.companyById[a.company_id ?? '']?.name ?? '—' },
    { key: 'contract_value', header: 'Contract value', align: 'right', render: (a) => fmtCompact(a.contract_value) },
    { key: 'gp', header: 'GP', align: 'right', mobile: false, sortValue: (a) => gp(a), render: (a) => { const g = gp(a); return g == null ? '—' : <span>{fmtCompact(g)} <span className="text-xs text-slate-400">{fmtPct((g / Number(a.contract_value)) * 100, 0)}</span></span>; } },
    { key: 'po_number', header: 'PO no.', render: (a) => a.po_number ?? <span className="text-amber-600">Pending</span> },
    { key: 'award_date', header: 'Awarded', render: (a) => fmtDate(a.award_date) },
    { key: 'start_date', header: 'Start', mobile: false, render: (a) => fmtDate(a.start_date) },
    { key: 'handover_status', header: 'Handover', render: (a) => <StatusBadge status={a.handover_status} /> },
  ];
  const exportCols: Col<Award>[] = [
    { header: 'Project', value: (a) => lk.opportunityById[a.opportunity_id ?? '']?.project_name, width: 34 }, { header: 'Ref', value: (a) => lk.opportunityById[a.opportunity_id ?? '']?.ref_no },
    { header: 'Client', value: (a) => lk.companyById[a.company_id ?? '']?.name, width: 28 }, { header: 'Contract Value (SAR)', value: (a) => a.contract_value }, { header: 'Budget Cost (SAR)', value: (a) => a.estimated_cost },
    { header: 'GP (SAR)', value: (a) => gp(a) }, { header: 'PO Number', value: (a) => a.po_number }, { header: 'PO Date', value: (a) => fmtDate(a.po_date) }, { header: 'Award Date', value: (a) => fmtDate(a.award_date) },
    { header: 'Start', value: (a) => fmtDate(a.start_date) }, { header: 'Completion', value: (a) => fmtDate(a.completion_date) }, { header: 'Advance %', value: (a) => a.advance_pct }, { header: 'Retention %', value: (a) => a.retention_pct },
    { header: 'Payment Terms', value: (a) => a.payment_terms, width: 40 }, { header: 'Scope', value: (a) => a.scope, width: 40 }, { header: 'Project Manager', value: (a) => a.project_manager }, { header: 'Handover', value: (a) => label(a.handover_status) },
  ];

  return (
    <div>
      <PageHeader title={t('awards')} subtitle={`${rows.length} awarded projects · ${fmtSAR(total)} contract value`}
        actions={<>
          <Button variant="secondary" icon={<Download className="h-4 w-4" />} onClick={() => exportXLSX('Awards', [tableSheet('Awards', rows, exportCols)])}>Excel</Button>
          <Button variant="secondary" onClick={() => exportCSV('Awards', rows, exportCols)}>CSV</Button>
          {can('awards', 'write') && <Button variant="red" icon={<Plus className="h-4 w-4" />} onClick={() => setEditing({})}>Record award</Button>}
        </>} />
      <Card padded={false}>
        <div className="flex flex-wrap gap-2 border-b border-slate-100 p-3 dark:border-navy-800">
          <div className="relative min-w-[200px] flex-1"><Search className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><Input className="ps-9" placeholder={t('search')} value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <Select className="!w-48" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All handover statuses</option>{HANDOVER_STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}</Select>
        </div>
        <div className="p-3"><DataTable rows={rows} columns={columns} loading={isLoading} onRowClick={setViewing} /></div>
      </Card>
      <AwardModal open={!!editing} onClose={() => setEditing(null)} record={editing} />
      <Modal open={!!viewing} onClose={() => setViewing(null)} title={lk.opportunityById[viewing?.opportunity_id ?? '']?.project_name ?? 'Award'} size="lg"
        footer={viewing && can('awards', 'write') ? <Button variant="secondary" icon={<Pencil className="h-4 w-4" />} onClick={() => { setEditing(viewing); setViewing(null); }}>{t('edit')}</Button> : undefined}>
        {viewing && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat label="Contract value" value={fmtSAR(viewing.contract_value)} /><Stat label="Gross profit" value={fmtSAR(gp(viewing))} />
              <Stat label="PO" value={viewing.po_number ?? '—'} sub={fmtDate(viewing.po_date)} /><Stat label="Handover" value={<StatusBadge status={viewing.handover_status} />} />
              <Stat label="Start" value={fmtDate(viewing.start_date)} /><Stat label="Completion" value={fmtDate(viewing.completion_date)} />
              <Stat label="Advance / retention" value={`${viewing.advance_pct ?? 0}% / ${viewing.retention_pct ?? 0}%`} /><Stat label="Project manager" value={viewing.project_manager ?? '—'} />
            </div>
            {viewing.scope && <div><div className="mb-1 text-xs font-semibold uppercase text-slate-400">Scope</div><p className="whitespace-pre-line text-sm">{viewing.scope}</p></div>}
            {viewing.payment_terms && <div><div className="mb-1 text-xs font-semibold uppercase text-slate-400">Payment terms</div><p className="whitespace-pre-line text-sm">{viewing.payment_terms}</p></div>}
            {viewing.handover_notes && <div><div className="mb-1 text-xs font-semibold uppercase text-slate-400">Handover notes</div><p className="whitespace-pre-line text-sm">{viewing.handover_notes}</p></div>}
            <Documents entityType="award" entityId={viewing.id} defaultType="PO" title="Project documents (PO, contract, BOQ, drawings, handover)" />
            {viewing.opportunity_id && <Link to={`/opportunities/${viewing.opportunity_id}`} className="text-sm text-navy-600 underline dark:text-sky-300">Open opportunity</Link>}
          </div>
        )}
      </Modal>
    </div>
  );
}
