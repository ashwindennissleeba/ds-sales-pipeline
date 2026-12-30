import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Download, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { errMsg, useLookups, useRows } from '../lib/api';
import { useAuth } from '../lib/auth';
import { VENDOR_STATUSES, label } from '../lib/constants';
import { exportCSV, exportXLSX, tableSheet, type Col } from '../lib/exporters';
import { daysBetween, fmtDate, todayISO } from '../lib/format';
import { useI18n } from '../lib/i18n';
import { supabase } from '../lib/supabase';
import type { VendorRegistration } from '../lib/types';
import { Button, Card, Input, Modal, PageHeader, Select, Stat, StatusBadge } from '../components/ui';
import { DataTable, type Column } from '../components/DataTable';
import { VendorModal } from '../components/Forms';
import { Documents } from '../components/Documents';
import { useToast } from '../components/Toast';

export default function Vendors() {
  const { t } = useI18n();
  const { can } = useAuth();
  const qc = useQueryClient();
  const { toast, confirm } = useToast();
  const lk = useLookups();
  const { data = [], isLoading } = useRows<VendorRegistration>('vendor_registrations', { order: ['expiry_date'] });
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [editing, setEditing] = useState<Partial<VendorRegistration> | null>(null);
  const [viewing, setViewing] = useState<VendorRegistration | null>(null);
  const today = todayISO();

  const daysLeft = (v: VendorRegistration) => (v.expiry_date ? daysBetween(today, v.expiry_date) : null);
  const renewalState = (v: VendorRegistration) => {
    const d = daysLeft(v); if (d === null) return null;
    if (d < 0) return 'expired'; if (d <= v.renewal_reminder_days) return 'due'; return 'ok';
  };
  const rows = useMemo(() => data.filter((v) => (!status || (status === 'renewal_due' ? renewalState(v) === 'due' || renewalState(v) === 'expired' : v.status === status))
    && (!q || `${v.portal_name} ${v.vendor_code ?? ''} ${lk.companyById[v.company_id]?.name ?? ''}`.toLowerCase().includes(q.toLowerCase()))), [data, status, q, lk.companyById]); // eslint-disable-line react-hooks/exhaustive-deps

  const counts = { approved: data.filter((v) => v.status === 'approved').length, pending: data.filter((v) => ['in_progress', 'submitted', 'under_review'].includes(v.status)).length, due: data.filter((v) => renewalState(v) === 'due').length, expired: data.filter((v) => renewalState(v) === 'expired' || v.status === 'expired').length };

  const columns: Column<VendorRegistration>[] = [
    { key: 'company', header: 'Client', sortValue: (v) => lk.companyById[v.company_id]?.name, render: (v) => <div><div className="font-semibold text-navy-900 dark:text-white">{lk.companyById[v.company_id]?.name ?? '—'}</div><div className="text-xs text-slate-400">{v.portal_name}</div></div> },
    { key: 'vendor_code', header: 'Vendor code', render: (v) => v.vendor_code ?? '—' },
    { key: 'category_registered', header: 'Category', render: (v) => v.category_registered ?? '—' },
    { key: 'status', header: 'Approval', render: (v) => <StatusBadge status={v.status} /> },
    { key: 'submitted_date', header: 'Submitted', render: (v) => fmtDate(v.submitted_date) },
    { key: 'expiry_date', header: 'Expiry', render: (v) => { const s = renewalState(v); const d = daysLeft(v); return <span className={s === 'expired' ? 'font-semibold text-red-600' : s === 'due' ? 'font-semibold text-amber-600' : ''}>{fmtDate(v.expiry_date)}{d !== null && <span className="ms-1 text-xs">({d < 0 ? `${-d}d ago` : `${d}d`})</span>}</span>; } },
    { key: 'actions', header: '', mobile: false, render: (v) => can('vendors', 'write') && <div className="flex gap-0.5" onClick={(e) => e.stopPropagation()}><button className="rounded p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-navy-800" onClick={() => setEditing(v)}><Pencil className="h-4 w-4" /></button>{can('vendors', 'delete') && <button className="rounded p-1.5 text-slate-400 hover:text-red-600" onClick={() => del(v)}><Trash2 className="h-4 w-4" /></button>}</div> },
  ];
  const del = async (v: VendorRegistration) => {
    if (!(await confirm(`Delete vendor registration "${v.portal_name}"?`))) return;
    const { error } = await supabase.from('vendor_registrations').delete().eq('id', v.id);
    if (error) return toast(errMsg(error), 'error');
    qc.invalidateQueries({ queryKey: ['vendor_registrations'] });
  };
  const exportCols: Col<VendorRegistration>[] = [
    { header: 'Client', value: (v) => lk.companyById[v.company_id]?.name, width: 30 }, { header: 'Portal', value: (v) => v.portal_name, width: 26 }, { header: 'Vendor Code', value: (v) => v.vendor_code },
    { header: 'Category', value: (v) => v.category_registered }, { header: 'Status', value: (v) => label(v.status) }, { header: 'Submitted', value: (v) => fmtDate(v.submitted_date) },
    { header: 'Approved', value: (v) => fmtDate(v.approved_date) }, { header: 'Expiry', value: (v) => fmtDate(v.expiry_date) }, { header: 'Days Left', value: (v) => daysLeft(v) },
    { header: 'Contact', value: (v) => v.contact_name }, { header: 'Contact Email', value: (v) => v.contact_email }, { header: 'Notes', value: (v) => v.notes, width: 30 },
  ];

  return (
    <div>
      <PageHeader title={t('vendors')} subtitle="Track client vendor/supplier registrations, approval status, documents and renewals"
        actions={<>
          <Button variant="secondary" icon={<Download className="h-4 w-4" />} onClick={() => exportXLSX('Vendor registrations', [tableSheet('Registrations', rows, exportCols)])}>Excel</Button>
          <Button variant="secondary" onClick={() => exportCSV('Vendor registrations', rows, exportCols)}>CSV</Button>
          {can('vendors', 'write') && <Button variant="red" icon={<Plus className="h-4 w-4" />} onClick={() => setEditing({})}>New registration</Button>}
        </>} />
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <button onClick={() => setStatus('approved')}><Card><Stat label="Approved" value={<span className="text-green-700 dark:text-green-400">{counts.approved}</span>} /></Card></button>
        <button onClick={() => setStatus('under_review')}><Card><Stat label="In progress / review" value={counts.pending} /></Card></button>
        <button onClick={() => setStatus('renewal_due')}><Card><Stat label="Renewal due" value={<span className="text-amber-600">{counts.due}</span>} /></Card></button>
        <button onClick={() => setStatus('expired')}><Card><Stat label="Expired" value={<span className="text-red-600">{counts.expired}</span>} /></Card></button>
      </div>
      <Card padded={false}>
        <div className="flex flex-wrap gap-2 border-b border-slate-100 p-3 dark:border-navy-800">
          <div className="relative min-w-[200px] flex-1"><Search className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><Input className="ps-9" placeholder={t('search')} value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <Select className="!w-48" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All statuses</option><option value="renewal_due">Renewal due / expired</option>{VENDOR_STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}</Select>
        </div>
        <div className="p-3"><DataTable rows={rows} columns={columns} loading={isLoading} onRowClick={setViewing} rowClass={(v) => (renewalState(v) === 'expired' ? 'overdue-row' : undefined)} /></div>
      </Card>

      <VendorModal open={!!editing} onClose={() => setEditing(null)} record={editing} />
      <Modal open={!!viewing} onClose={() => setViewing(null)} title={viewing ? `${lk.companyById[viewing.company_id]?.name ?? ''} · ${viewing.portal_name ?? ''}` : ''} size="lg"
        footer={viewing && can('vendors', 'write') ? <Button variant="secondary" icon={<Pencil className="h-4 w-4" />} onClick={() => { setEditing(viewing); setViewing(null); }}>{t('edit')}</Button> : undefined}>
        {viewing && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat label="Status" value={<StatusBadge status={viewing.status} />} /><Stat label="Vendor code" value={viewing.vendor_code ?? '—'} />
              <Stat label="Approved" value={fmtDate(viewing.approved_date)} /><Stat label="Expiry" value={fmtDate(viewing.expiry_date)} sub={`Reminder ${viewing.renewal_reminder_days} days before`} />
            </div>
            {viewing.notes && <p className="rounded-lg bg-slate-50 p-3 text-sm dark:bg-navy-800">{viewing.notes}</p>}
            <Documents entityType="vendor" entityId={viewing.id} defaultType="CR" withExpiry title="Registration documents (CR, VAT, GOSI, Zakat, profile…)" types={['CR', 'VAT Certificate', 'GOSI', 'Zakat', 'Chamber of Commerce', 'Saudization (Nitaqat)', 'Bank Letter', 'Company Profile', 'ISO Certificate', 'Vendor Form', 'Approval Letter', 'Other']} />
            <Link to={`/clients/${viewing.company_id}`} className="text-sm text-navy-600 underline dark:text-sky-300">Open client</Link>
          </div>
        )}
      </Modal>
    </div>
  );
}
