import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Pencil, Plus, RefreshCcw, Trash2 } from 'lucide-react';
import { errMsg, useLookups, useRow, useRows } from '../lib/api';
import { useAuth } from '../lib/auth';
import { STAGES, TENDER_STATUSES, label } from '../lib/constants';
import { fmtDate, fmtDateTime, fmtPct, fmtSAR } from '../lib/format';
import { useI18n } from '../lib/i18n';
import { supabase } from '../lib/supabase';
import type { Activity, Opportunity, Revision, Tender } from '../lib/types';
import { Button, Card, EmptyState, PageLoader, Select, Stat, StatusBadge } from '../components/ui';
import { ActivityModal, RevisionModal, TenderModal } from '../components/Forms';
import { ActivityList } from '../components/ActivityList';
import { Documents } from '../components/Documents';
import { useToast } from '../components/Toast';
import { deadlineClass } from './Tenders';

export default function TenderDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const { t } = useI18n();
  const { can } = useAuth();
  const { toast, confirm } = useToast();
  const lk = useLookups();
  const { data: x, isLoading } = useRow<Tender>('tenders', id);
  const revs = useRows<Revision>('quotation_revisions', { filters: [{ col: 'tender_id', val: id }], order: ['revision_no'] });
  const acts = useRows<Activity>('activities', { filters: [{ col: 'tender_id', val: id }], order: ['due_at'] });
  const [modal, setModal] = useState<string | null>(null);
  const [rev, setRev] = useState<Partial<Revision> | null>(null);

  if (isLoading) return <PageLoader />;
  if (!x) return <EmptyState title="Tender not found"><Link to="/tenders" className="text-sm underline">Back</Link></EmptyState>;
  const list = revs.data ?? [];
  const latest = list[list.length - 1];
  const opp = lk.opportunityById[x.opportunity_id ?? ''];

  const setStatus = async (status: string) => {
    const { error } = await supabase.from('tenders').update({ status }).eq('id', x.id);
    if (error) return toast(errMsg(error), 'error');
    qc.invalidateQueries(); toast(`Status → ${label(status)}`);
  };

  /** Push the latest submitted quotation into the linked opportunity (value, cost, stage). */
  const syncOpportunity = async (r: Revision | undefined = latest, silent = false) => {
    if (!r || !x.opportunity_id) return;
    const { data: o } = await supabase.from('opportunities').select('stage').eq('id', x.opportunity_id).single();
    const patch: Partial<Opportunity> = { quotation_value: Number(r.net_amount), estimated_cost: Number(r.estimated_cost) };
    const idx = (k: string) => STAGES.findIndex((s) => s.key === k);
    const target = r.revision_no > 0 ? 'revised_quotation' : 'quotation_submitted';
    if (o && ['submitted', 'accepted'].includes(r.status) && idx(o.stage) < idx(target) && idx(o.stage) < idx('negotiation')) { patch.stage = target; patch.probability = STAGES[idx(target)].probability; }
    const { error } = await supabase.from('opportunities').update(patch).eq('id', x.opportunity_id);
    if (error) return toast(errMsg(error), 'error');
    qc.invalidateQueries();
    if (!silent) toast('Opportunity updated with latest quotation');
  };

  const afterRevisionSave = async (r: Revision) => {
    if (r.status === 'submitted') {
      // supersede earlier submitted revisions, mark tender submitted/revised, sync opportunity
      await supabase.from('quotation_revisions').update({ status: 'superseded' }).eq('tender_id', x.id).eq('status', 'submitted').lt('revision_no', r.revision_no);
      await supabase.from('tenders').update({ status: r.revision_no > 0 ? 'revised' : 'submitted' }).eq('id', x.id);
      await syncOpportunity(r, true);
      toast('Quotation submitted · opportunity value and stage updated');
    }
    qc.invalidateQueries();
  };

  const delRev = async (r: Revision) => {
    if (!(await confirm(`Delete revision R${r.revision_no}?`))) return;
    const { error } = await supabase.from('quotation_revisions').delete().eq('id', r.id);
    if (error) return toast(errMsg(error), 'error');
    qc.invalidateQueries({ queryKey: ['quotation_revisions'] });
  };
  const del = async () => {
    if (!(await confirm(`Delete ${x.ref_no} and all its quotation revisions?`, { ok: 'Delete' }))) return;
    const { error } = await supabase.from('tenders').delete().eq('id', x.id);
    if (error) return toast(errMsg(error), 'error');
    qc.invalidateQueries(); nav('/tenders');
  };

  return (
    <div>
      <button onClick={() => nav(-1)} className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-navy-800"><ArrowLeft className="h-4 w-4 rtl:rotate-180" />{t('tenders')}</button>
      <div className="mb-5 flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-card dark:border-navy-800 dark:bg-navy-900 md:flex-row md:justify-between">
        <div>
          <div className="text-xs text-slate-400"><span className="font-mono">{x.ref_no}</span> · {x.tender_type}{x.client_ref && ` · Client ref ${x.client_ref}`}</div>
          <h1 className="mt-1 font-display text-2xl font-bold text-navy-900 dark:text-white">{x.title}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
            <StatusBadge status={x.status} />
            {x.company_id && <Link to={`/clients/${x.company_id}`} className="font-medium text-navy-700 hover:underline dark:text-sky-300">{lk.companyById[x.company_id]?.name}</Link>}
            {opp && <Link to={`/opportunities/${opp.id}`} className="text-slate-500 hover:underline">· {opp.ref_no} {opp.project_name}</Link>}
          </div>
        </div>
        <div className="flex flex-wrap items-start gap-2">
          {can('tenders', 'write') && <Select className="!w-40" value={x.status} onChange={(e) => setStatus(e.target.value)}>{TENDER_STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}</Select>}
          {can('tenders', 'write') && opp && latest && <Button variant="secondary" icon={<RefreshCcw className="h-4 w-4" />} onClick={() => syncOpportunity()}>Sync to opportunity</Button>}
          {can('tenders', 'write') && <Button variant="secondary" icon={<Pencil className="h-4 w-4" />} onClick={() => setModal('edit')}>{t('edit')}</Button>}
          {can('tenders', 'delete') && <Button variant="ghost" icon={<Trash2 className="h-4 w-4 text-red-600" />} onClick={del} />}
        </div>
      </div>

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Card><Stat label="Received" value={fmtDate(x.received_date)} /></Card>
        <Card><Stat label="Site visit" value={fmtDate(x.site_visit_date)} /></Card>
        <Card><Stat label="Clarifications by" value={fmtDateTime(x.clarification_deadline)} /></Card>
        <Card><Stat label="Submission deadline" value={<span className={deadlineClass(x)}>{fmtDateTime(x.submission_deadline)}</span>} /></Card>
        <Card><Stat label="Latest net quote" value={latest ? fmtSAR(latest.net_amount) : '—'} sub={latest ? `R${latest.revision_no} · ${fmtPct(Number(latest.discount_pct))} discount` : undefined} /></Card>
        <Card><Stat label="Gross profit" value={latest ? <span className={Number(latest.gross_profit) < 0 ? 'text-red-600' : 'text-green-700 dark:text-green-400'}>{fmtSAR(latest.gross_profit)}</span> : '—'} sub={latest ? `${fmtPct(Number(latest.margin_pct))} margin` : undefined} /></Card>
      </div>

      <Card className="mb-5" padded={false} title="Quotation revisions" actions={can('tenders', 'write') && <Button size="sm" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => setRev({ tender_id: x.id, revision_no: list.length ? latest.revision_no + 1 : 0, gross_amount: latest?.gross_amount ?? 0, estimated_cost: latest?.estimated_cost ?? x.estimated_cost ?? 0, discount_pct: latest?.discount_pct ?? 0 })}>New revision</Button>}>
        {list.length === 0 ? <EmptyState title="No quotation yet — add revision R0 when you price it" /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500 dark:border-navy-800">
                {['Rev', 'Date', 'Gross', 'Discount', 'Net (excl. VAT)', 'Incl. VAT', 'Est. cost', 'Gross profit', 'Margin', 'Δ vs prev', 'Status', ''].map((h) => <th key={h} className="px-3 py-2 text-start font-semibold">{h}</th>)}
              </tr></thead>
              <tbody>
                {list.map((r, i) => {
                  const prev = list[i - 1];
                  const delta = prev ? Number(r.net_amount) - Number(prev.net_amount) : null;
                  return (
                    <tr key={r.id} className="border-b border-slate-100 dark:border-navy-800">
                      <td className="px-3 py-2 font-semibold">R{r.revision_no}</td>
                      <td className="px-3 py-2">{fmtDate(r.quote_date)}</td>
                      <td className="px-3 py-2 tabular-nums">{fmtSAR(r.gross_amount)}</td>
                      <td className="px-3 py-2 tabular-nums">{fmtPct(Number(r.discount_pct))}<div className="text-[11px] text-slate-400">{fmtSAR(r.discount_amount)}</div></td>
                      <td className="px-3 py-2 font-semibold tabular-nums">{fmtSAR(r.net_amount)}</td>
                      <td className="px-3 py-2 tabular-nums text-slate-500">{fmtSAR(Number(r.net_amount) * (1 + Number(r.vat_pct) / 100))}</td>
                      <td className="px-3 py-2 tabular-nums">{fmtSAR(r.estimated_cost)}</td>
                      <td className={`px-3 py-2 tabular-nums ${Number(r.gross_profit) < 0 ? 'text-red-600' : ''}`}>{fmtSAR(r.gross_profit)}</td>
                      <td className={`px-3 py-2 tabular-nums ${Number(r.margin_pct) < 10 ? 'font-semibold text-red-600' : ''}`}>{fmtPct(Number(r.margin_pct))}</td>
                      <td className={`px-3 py-2 tabular-nums ${delta && delta < 0 ? 'text-red-600' : 'text-green-700'}`}>{delta === null ? '—' : `${delta > 0 ? '+' : ''}${fmtSAR(delta)}`}</td>
                      <td className="px-3 py-2"><StatusBadge status={r.status} /></td>
                      <td className="px-3 py-2">{can('tenders', 'write') && <div className="flex gap-0.5"><button className="rounded p-1 text-slate-400 hover:bg-slate-100" onClick={() => setRev(r)}><Pencil className="h-4 w-4" /></button><button className="rounded p-1 text-slate-400 hover:text-red-600" onClick={() => delRev(r)}><Trash2 className="h-4 w-4" /></button></div>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Documents entityType="tender" entityId={x.id} defaultType="RFQ" title="RFQ, BOQ, drawings & quotations" types={['RFQ', 'BOQ', 'Drawing', 'Specification', 'Addendum', 'Clarification', 'Quotation', 'Technical Submittal', 'Other']} />
        <Card title={t('followUps')} actions={can('activities', 'write') && <Button size="sm" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => setModal('activity')}>New</Button>}>
          <ActivityList items={acts.data ?? []} showLinks={false} compact />
        </Card>
      </div>
      {x.notes && <Card className="mt-5" title={t('notes')}><p className="whitespace-pre-line text-sm">{x.notes}</p></Card>}

      <TenderModal open={modal === 'edit'} onClose={() => setModal(null)} record={x} />
      <ActivityModal open={modal === 'activity'} onClose={() => setModal(null)} defaults={{ tender_id: x.id, company_id: x.company_id, opportunity_id: x.opportunity_id, type: 'tender_submission', title: `Submit ${x.ref_no}` }} />
      <RevisionModal open={!!rev} onClose={() => setRev(null)} record={rev} defaults={{ tender_id: x.id }} onSaved={afterRevisionSave} />
    </div>
  );
}
