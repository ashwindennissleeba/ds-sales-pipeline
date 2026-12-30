import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { ArrowLeft, Award as AwardIcon, Bot, Pencil, Plus, Trash2 } from 'lucide-react';
import { errMsg, useLookups, useRow, useRows } from '../lib/api';
import { useAuth } from '../lib/auth';
import { STAGES, STAGE_MAP, label } from '../lib/constants';
import { fmtCompact, fmtDate, fmtDateTime, fmtPct, fmtSAR, todayISO } from '../lib/format';
import { useI18n } from '../lib/i18n';
import { grossProfit, oppValue, weighted } from '../lib/metrics';
import { supabase } from '../lib/supabase';
import type { Activity, AuditRow, Award, Communication, Opportunity, Tender } from '../lib/types';
import { Badge, Button, Card, EmptyState, PageLoader, PriorityBadge, Select, Stat, StageBadge, StatusBadge, Tabs } from '../components/ui';
import { ContactLinks } from '../components/ContactLinks';
import { ActivityModal, AwardModal, CommunicationModal, OpportunityModal, TenderModal } from '../components/Forms';
import { ActivityList } from '../components/ActivityList';
import { CommsTimeline } from '../components/CommsTimeline';
import { Documents } from '../components/Documents';
import { useToast } from '../components/Toast';

interface StageHist { id: number; from_stage: string | null; to_stage: string; changed_by: string | null; changed_at: string }

export default function OpportunityDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const { t, pick } = useI18n();
  const { can } = useAuth();
  const { toast, confirm } = useToast();
  const lk = useLookups();
  const { data: o, isLoading } = useRow<Opportunity>('opportunities', id);
  const acts = useRows<Activity>('activities', { filters: [{ col: 'opportunity_id', val: id }], order: ['due_at', false] });
  const tenders = useRows<Tender>('tenders', { filters: [{ col: 'opportunity_id', val: id }], order: ['created_at', false] });
  const comms = useRows<Communication>('communications', { filters: [{ col: 'opportunity_id', val: id }], order: ['occurred_at', false] });
  const award = useRows<Award>('awards', { filters: [{ col: 'opportunity_id', val: id }] });
  const hist = useRows<StageHist>('stage_history', { filters: [{ col: 'opportunity_id', val: id }], order: ['changed_at', false] });
  const audit = useRows<AuditRow>('audit_log', { filters: [{ col: 'record_id', val: id }], order: ['changed_at', false], limit: 100 });
  const [tab, setTab] = useState('follow');
  const [modal, setModal] = useState<string | null>(null);

  if (isLoading) return <PageLoader />;
  if (!o) return <EmptyState title="Opportunity not found"><Link className="text-sm underline" to="/opportunities">Back</Link></EmptyState>;

  const company = lk.companyById[o.company_id ?? ''];
  const contact = lk.contactById[o.contact_id ?? ''];
  const gp = grossProfit(o);
  const margin = gp != null && oppValue(o) ? (gp / oppValue(o)) * 100 : null;
  const aw = award.data?.[0];
  const fuLate = o.next_follow_up && o.next_follow_up < todayISO() && STAGE_MAP[o.stage]?.group === 'open';

  const setStage = async (stage: string) => {
    const { error } = await supabase.from('opportunities').update({ stage, probability: STAGE_MAP[stage].probability }).eq('id', o.id);
    if (error) return toast(errMsg(error), 'error');
    toast(`Stage → ${STAGE_MAP[stage].en}`); qc.invalidateQueries();
  };
  const del = async () => {
    if (!(await confirm(`Delete ${o.ref_no} – ${o.project_name}? Follow-ups and award records will be deleted too.`, { ok: 'Delete' }))) return;
    const { error } = await supabase.from('opportunities').delete().eq('id', o.id);
    if (error) return toast(errMsg(error), 'error');
    toast('Opportunity deleted'); qc.invalidateQueries(); nav('/opportunities');
  };

  const openStages = STAGES.filter((s) => s.group !== 'lost' && s.group !== 'hold');
  const curIdx = openStages.findIndex((s) => s.key === o.stage);

  return (
    <div>
      <button onClick={() => nav(-1)} className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-navy-800"><ArrowLeft className="h-4 w-4 rtl:rotate-180" />{t('opportunities')}</button>

      <div className="mb-5 rounded-xl border border-slate-200 bg-white p-5 shadow-card dark:border-navy-800 dark:bg-navy-900">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400"><span className="font-mono">{o.ref_no}</span>·<span>{o.work_type}</span>{o.is_sample && <Badge className="bg-slate-100">sample</Badge>}</div>
            <h1 className="mt-1 font-display text-2xl font-bold text-navy-900 dark:text-white">{o.project_name}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
              <StageBadge stage={o.stage} /><PriorityBadge priority={o.priority} />
              {company && <Link to={`/clients/${company.id}`} className="font-medium text-navy-700 hover:underline dark:text-sky-300">{company.name}</Link>}
              {o.location && <span className="text-slate-500">· {o.location}{o.city && o.city !== o.location ? `, ${o.city}` : ''}</span>}
            </div>
            {contact && <div className="mt-3 flex flex-wrap items-center gap-3 text-sm"><span>{contact.full_name} <span className="text-slate-400">{contact.designation}</span></span><ContactLinks mobile={contact.mobile} whatsapp={contact.whatsapp} email={contact.email} maps={o.location ? `${o.location} ${o.city ?? ''}` : undefined} /></div>}
          </div>
          <div className="flex flex-wrap gap-2">
            {can('ai') && <Button variant="secondary" icon={<Bot className="h-4 w-4" />} onClick={() => nav(`/assistant?opportunity=${o.id}`)}>AI draft</Button>}
            {can('opportunities', 'write') && <Select className="!w-48" value={o.stage} onChange={(e) => setStage(e.target.value)}>{STAGES.map((s) => <option key={s.key} value={s.key}>{pick(s.en, s.ar)}</option>)}</Select>}
            {can('opportunities', 'write') && <Button variant="secondary" icon={<Pencil className="h-4 w-4" />} onClick={() => setModal('edit')}>{t('edit')}</Button>}
            {can('opportunities', 'delete') && <Button variant="ghost" icon={<Trash2 className="h-4 w-4 text-red-600" />} onClick={del} />}
          </div>
        </div>

        {/* Stage progress */}
        <div className="mt-5 flex gap-1 overflow-x-auto pb-1">
          {openStages.map((s, i) => (
            <button key={s.key} disabled={!can('opportunities', 'write')} onClick={() => setStage(s.key)} title={s.en}
              className={clsx('group flex min-w-[56px] flex-1 flex-col items-center gap-1 text-[10px]', i <= curIdx ? 'text-navy-800 dark:text-slate-100' : 'text-slate-400')}>
              <span className={clsx('h-1.5 w-full rounded-full transition group-hover:opacity-80', i > curIdx && 'bg-slate-200 dark:bg-navy-800')} style={i <= curIdx ? { background: s.color } : undefined} />
              <span className="hidden truncate lg:block">{pick(s.en, s.ar)}</span>
            </button>
          ))}
        </div>
        {(o.stage === 'lost' || o.stage === 'on_hold') && <p className={clsx('mt-3 rounded-lg px-3 py-2 text-sm', o.stage === 'lost' ? 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300' : 'bg-slate-100 dark:bg-navy-800')}>{o.stage === 'lost' ? `Lost${o.lost_reason ? `: ${o.lost_reason}` : ''} · ${fmtDate(o.lost_at)}` : 'On hold'}</p>}
      </div>

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        <Card><Stat label="Estimated value" value={fmtSAR(o.estimated_value)} /></Card>
        <Card><Stat label="Quotation value" value={fmtSAR(o.quotation_value)} /></Card>
        <Card><Stat label="Estimated cost" value={fmtSAR(o.estimated_cost)} /></Card>
        <Card><Stat label="Gross profit" value={<span className={gp != null && gp < 0 ? 'text-red-600' : ''}>{fmtSAR(gp)}</span>} sub={margin != null ? `${fmtPct(margin)} margin` : undefined} /></Card>
        <Card><Stat label="Probability" value={`${o.probability}%`} sub={`Weighted ${fmtCompact(weighted(o))}`} /></Card>
        <Card><Stat label={t('expectedAward')} value={fmtDate(o.expected_award_date)} /></Card>
        <Card><Stat label={t('nextFollowUp')} value={<span className={fuLate ? 'text-red-600' : ''}>{fmtDate(o.next_follow_up)}</span>} sub={fuLate ? 'Overdue' : undefined} /></Card>
      </div>

      <div className="mb-5 grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2" title="Scope & remarks">
          <p className="whitespace-pre-line text-sm text-slate-700 dark:text-slate-200">{o.scope || 'No scope recorded.'}</p>
          {o.remarks && <p className="mt-3 whitespace-pre-line rounded-lg bg-slate-50 p-3 text-sm dark:bg-navy-800">{o.remarks}</p>}
        </Card>
        <Card title={<span className="flex items-center gap-1.5"><AwardIcon className="h-4 w-4" />Award & handover</span>}
          actions={can('awards', 'write') && <Button size="sm" variant="secondary" onClick={() => setModal('award')}>{aw ? t('edit') : 'Record award'}</Button>}>
          {aw ? (
            <dl className="space-y-2 text-sm">
              {[['Contract value', fmtSAR(aw.contract_value)], ['PO number', aw.po_number], ['PO date', fmtDate(aw.po_date)], ['Start', fmtDate(aw.start_date)], ['Completion', fmtDate(aw.completion_date)], ['Project manager', aw.project_manager]].map(([k, v]) => <div key={k as string} className="flex justify-between"><dt className="text-slate-400">{k}</dt><dd className="font-medium">{v || '—'}</dd></div>)}
              <div className="flex justify-between"><dt className="text-slate-400">Handover</dt><dd><StatusBadge status={aw.handover_status} /></dd></div>
            </dl>
          ) : <p className="text-sm text-slate-400">Moving this opportunity to “Project Awarded” creates the award record automatically.</p>}
        </Card>
      </div>

      <Tabs value={tab} onChange={setTab} tabs={[
        { key: 'follow', label: `${t('followUps')} (${(acts.data ?? []).filter((a) => a.status === 'pending').length})` },
        { key: 'tenders', label: `${t('tenders')} (${tenders.data?.length ?? 0})` },
        { key: 'comms', label: `${t('communication')} (${comms.data?.length ?? 0})` },
        { key: 'docs', label: t('documents') },
        { key: 'history', label: t('history') },
      ]} />

      {tab === 'follow' && <Card title={t('followUps')} actions={can('activities', 'write') && <Button size="sm" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => setModal('activity')}>New</Button>}>
        <ActivityList items={[...(acts.data ?? []).filter((a) => a.status === 'pending').sort((a, b) => a.due_at.localeCompare(b.due_at)), ...(acts.data ?? []).filter((a) => a.status !== 'pending')]} showLinks={false} />
      </Card>}

      {tab === 'tenders' && <Card padded={false} title={t('tenders')} actions={can('tenders', 'write') && <Button size="sm" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => setModal('tender')}>New tender / RFQ</Button>}>
        {(tenders.data ?? []).length === 0 ? <EmptyState title="No tenders or RFQs linked" /> : (
          <ul className="divide-y divide-slate-100 dark:divide-navy-800">
            {(tenders.data ?? []).map((x) => (
              <li key={x.id} onClick={() => nav(`/tenders/${x.id}`)} className="flex cursor-pointer flex-wrap items-center gap-3 px-4 py-3 hover:bg-slate-50 dark:hover:bg-navy-800/50">
                <div className="flex-1"><div className="font-medium">{x.ref_no} · {x.title}</div><div className="text-xs text-slate-400">{x.tender_type} · deadline {fmtDateTime(x.submission_deadline)}</div></div>
                <StatusBadge status={x.status} />
              </li>
            ))}
          </ul>
        )}
      </Card>}

      {tab === 'comms' && <Card title={t('communication')} actions={can('clients', 'write') && <Button size="sm" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => setModal('comm')}>Log interaction</Button>}><CommsTimeline items={comms.data ?? []} /></Card>}

      {tab === 'docs' && <Documents entityType="opportunity" entityId={o.id} defaultType="Drawing" />}

      {tab === 'history' && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card title="Stage history">
            <ol className="space-y-2 text-sm">
              {(hist.data ?? []).map((h) => (
                <li key={h.id} className="flex flex-wrap items-center gap-2">
                  {h.from_stage ? <StageBadge stage={h.from_stage} /> : <span className="text-xs text-slate-400">Created</span>}<span className="text-slate-400">→</span><StageBadge stage={h.to_stage} />
                  <span className="ms-auto text-xs text-slate-400">{fmtDateTime(h.changed_at)} · {lk.profileById[h.changed_by ?? '']?.full_name ?? 'system'}</span>
                </li>
              ))}
            </ol>
          </Card>
          <Card title="Activity history">
            <ol className="max-h-96 space-y-2 overflow-y-auto text-sm">
              {(audit.data ?? []).map((a) => {
                const changed = a.action === 'update' && a.old_data && a.new_data ? Object.keys(a.new_data).filter((k) => !['updated_at', 'sort_index', 'stage_changed_at'].includes(k) && JSON.stringify(a.new_data![k]) !== JSON.stringify(a.old_data![k])) : [];
                return (
                  <li key={a.id} className="border-b border-slate-100 pb-2 dark:border-navy-800">
                    <div className="flex justify-between text-xs text-slate-400"><span className="font-medium capitalize text-slate-600 dark:text-slate-300">{a.action}</span><span>{fmtDateTime(a.changed_at)} · {lk.profileById[a.changed_by ?? '']?.full_name ?? 'system'}</span></div>
                    {changed.length > 0 && <div className="mt-0.5 text-xs">{changed.map((k) => <div key={k}><span className="text-slate-400">{label(k)}:</span> {String(a.old_data![k] ?? '—')} → <span className="font-medium">{String(a.new_data![k] ?? '—')}</span></div>)}</div>}
                  </li>
                );
              })}
            </ol>
          </Card>
        </div>
      )}

      <OpportunityModal open={modal === 'edit'} onClose={() => setModal(null)} record={o} />
      <ActivityModal open={modal === 'activity'} onClose={() => setModal(null)} defaults={{ opportunity_id: o.id, company_id: o.company_id, contact_id: o.contact_id, title: `Follow up: ${o.project_name}` }} />
      <CommunicationModal open={modal === 'comm'} onClose={() => setModal(null)} defaults={{ opportunity_id: o.id, company_id: o.company_id, contact_id: o.contact_id }} />
      <TenderModal open={modal === 'tender'} onClose={() => setModal(null)} defaults={{ opportunity_id: o.id, company_id: o.company_id, title: o.project_name }} onSaved={(x) => nav(`/tenders/${x.id}`)} />
      <AwardModal open={modal === 'award'} onClose={() => setModal(null)} record={aw ?? null} defaults={{ opportunity_id: o.id, company_id: o.company_id, contract_value: oppValue(o), estimated_cost: o.estimated_cost, scope: o.scope }}
        onSaved={async () => { if (o.stage !== 'project_awarded') await supabase.from('opportunities').update({ stage: 'project_awarded' }).eq('id', o.id); qc.invalidateQueries(); }} />
    </div>
  );
}
