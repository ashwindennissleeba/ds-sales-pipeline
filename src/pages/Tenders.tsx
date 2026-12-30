import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, Plus, Search } from 'lucide-react';
import { useLookups, useRows } from '../lib/api';
import { useAuth } from '../lib/auth';
import { TENDER_STATUSES, TENDER_TYPES, label } from '../lib/constants';
import { exportCSV, exportXLSX, tableSheet, type Col } from '../lib/exporters';
import { fmtCompact, fmtDate, fmtDateTime, fmtPct } from '../lib/format';
import { useI18n } from '../lib/i18n';
import type { Revision, Tender } from '../lib/types';
import { Button, Card, Input, PageHeader, Select, StatusBadge } from '../components/ui';
import { DataTable, type Column } from '../components/DataTable';
import { TenderModal } from '../components/Forms';

type Row = Tender & { latest?: Revision; revCount: number };

export function deadlineClass(t: Tender) {
  if (!t.submission_deadline || !['received', 'in_estimation'].includes(t.status)) return '';
  const hrs = (new Date(t.submission_deadline).getTime() - Date.now()) / 3600000;
  return hrs < 0 ? 'font-semibold text-red-600' : hrs < 72 ? 'font-semibold text-amber-600' : '';
}

export default function Tenders() {
  const { t } = useI18n();
  const { can } = useAuth();
  const nav = useNavigate();
  const lk = useLookups();
  const tendersQ = useRows<Tender>('tenders', { order: ['submission_deadline', false] });
  const revsQ = useRows<Revision>('quotation_revisions', { order: ['revision_no'] });
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [type, setType] = useState('');
  const [creating, setCreating] = useState(false);

  const rows: Row[] = useMemo(() => (tendersQ.data ?? []).map((x) => {
    const revs = (revsQ.data ?? []).filter((r) => r.tender_id === x.id);
    return { ...x, latest: revs[revs.length - 1], revCount: revs.length };
  }).filter((x) => (!status || (status === 'open' ? ['received', 'in_estimation'].includes(x.status) : x.status === status)) && (!type || x.tender_type === type)
    && (!q || `${x.title} ${x.ref_no} ${x.client_ref ?? ''} ${lk.companyById[x.company_id ?? '']?.name ?? ''}`.toLowerCase().includes(q.toLowerCase()))), [tendersQ.data, revsQ.data, status, type, q, lk.companyById]);

  const open = rows.filter((x) => ['received', 'in_estimation'].includes(x.status));
  const submittedValue = rows.filter((x) => x.latest && ['submitted', 'revised'].includes(x.status)).reduce((a, x) => a + Number(x.latest!.net_amount), 0);

  const columns: Column<Row>[] = [
    { key: 'title', header: 'Tender / RFQ', render: (x) => <div><div className="font-semibold text-navy-900 dark:text-white">{x.title}</div><div className="text-xs text-slate-400">{x.ref_no}{x.client_ref ? ` · ${x.client_ref}` : ''}</div></div> },
    { key: 'company', header: 'Client', sortValue: (x) => lk.companyById[x.company_id ?? '']?.name, render: (x) => lk.companyById[x.company_id ?? '']?.name ?? '—' },
    { key: 'tender_type', header: 'Type' },
    { key: 'submission_deadline', header: 'Deadline', render: (x) => <span className={deadlineClass(x)}>{fmtDateTime(x.submission_deadline)}</span> },
    { key: 'status', header: t('status'), render: (x) => <StatusBadge status={x.status} /> },
    { key: 'rev', header: 'Rev.', align: 'right', sortValue: (x) => x.revCount, render: (x) => (x.latest ? `R${x.latest.revision_no}` : '—') },
    { key: 'net', header: 'Latest quote', align: 'right', sortValue: (x) => x.latest?.net_amount, render: (x) => (x.latest ? fmtCompact(x.latest.net_amount) : '—') },
    { key: 'margin', header: 'Margin', align: 'right', mobile: false, sortValue: (x) => x.latest?.margin_pct, render: (x) => (x.latest ? <span className={Number(x.latest.margin_pct) < 10 ? 'text-red-600' : ''}>{fmtPct(Number(x.latest.margin_pct))}</span> : '—') },
  ];
  const exportCols: Col<Row>[] = [
    { header: 'Ref', value: (x) => x.ref_no }, { header: 'Title', value: (x) => x.title, width: 36 }, { header: 'Client', value: (x) => lk.companyById[x.company_id ?? '']?.name, width: 28 },
    { header: 'Opportunity', value: (x) => lk.opportunityById[x.opportunity_id ?? '']?.ref_no }, { header: 'Type', value: (x) => x.tender_type }, { header: 'Client Ref', value: (x) => x.client_ref },
    { header: 'Received', value: (x) => fmtDate(x.received_date) }, { header: 'Deadline', value: (x) => fmtDateTime(x.submission_deadline) }, { header: 'Status', value: (x) => label(x.status) },
    { header: 'Revision', value: (x) => x.latest?.revision_no }, { header: 'Gross (SAR)', value: (x) => x.latest?.gross_amount }, { header: 'Discount %', value: (x) => x.latest?.discount_pct },
    { header: 'Net (SAR)', value: (x) => x.latest?.net_amount }, { header: 'Est. Cost (SAR)', value: (x) => x.latest?.estimated_cost }, { header: 'Gross Profit (SAR)', value: (x) => x.latest?.gross_profit },
    { header: 'Margin %', value: (x) => x.latest?.margin_pct },
  ];

  return (
    <div>
      <PageHeader title={t('tenders')} subtitle={`${open.length} open RFQs/tenders · ${fmtCompact(submittedValue)} submitted & awaiting decision`}
        actions={<>
          <Button variant="secondary" icon={<Download className="h-4 w-4" />} onClick={() => exportXLSX('Tenders', [tableSheet('Tenders', rows, exportCols), tableSheet('Revisions', revsQ.data ?? [], [
            { header: 'Tender', value: (r: Revision) => tendersQ.data?.find((x) => x.id === r.tender_id)?.ref_no }, { header: 'Rev', value: (r: Revision) => r.revision_no }, { header: 'Date', value: (r: Revision) => fmtDate(r.quote_date) },
            { header: 'Gross', value: (r: Revision) => r.gross_amount }, { header: 'Discount %', value: (r: Revision) => r.discount_pct }, { header: 'Net', value: (r: Revision) => r.net_amount },
            { header: 'Cost', value: (r: Revision) => r.estimated_cost }, { header: 'GP', value: (r: Revision) => r.gross_profit }, { header: 'Margin %', value: (r: Revision) => r.margin_pct }, { header: 'Status', value: (r: Revision) => r.status }])])}>Excel</Button>
          <Button variant="secondary" onClick={() => exportCSV('Tenders', rows, exportCols)}>CSV</Button>
          {can('tenders', 'write') && <Button variant="red" icon={<Plus className="h-4 w-4" />} onClick={() => setCreating(true)}>New tender / RFQ</Button>}
        </>} />
      <Card padded={false}>
        <div className="flex flex-wrap gap-2 border-b border-slate-100 p-3 dark:border-navy-800">
          <div className="relative min-w-[200px] flex-1"><Search className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><Input className="ps-9" placeholder={t('search')} value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <Select className="!w-44" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All statuses</option><option value="open">Open (not submitted)</option>{TENDER_STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}</Select>
          <Select className="!w-44" value={type} onChange={(e) => setType(e.target.value)}><option value="">All types</option>{TENDER_TYPES.map((s) => <option key={s}>{s}</option>)}</Select>
        </div>
        <div className="p-3"><DataTable rows={rows} columns={columns} loading={tendersQ.isLoading} onRowClick={(x) => nav(`/tenders/${x.id}`)} rowClass={(x) => (deadlineClass(x).includes('red') ? 'overdue-row' : undefined)} /></div>
      </Card>
      <TenderModal open={creating} onClose={() => setCreating(false)} onSaved={(x) => nav(`/tenders/${x.id}`)} />
    </div>
  );
}
