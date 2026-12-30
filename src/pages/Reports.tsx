import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bot, FileDown, FileSpreadsheet, FileText } from 'lucide-react';
import { useLookups, useRows } from '../lib/api';
import { useAuth } from '../lib/auth';
import { STAGES, STAGE_MAP, label } from '../lib/constants';
import { exportCSV, exportPDF, exportXLSX, type PdfSection } from '../lib/exporters';
import { addDays, fmtCompact, fmtDate, fmtDateTime, fmtPct, fmtSAR, riyadhISODate, todayISO } from '../lib/format';
import { useI18n } from '../lib/i18n';
import { closedOn, grossProfit, inRange, isLost, isOpen, isWon, oppValue, weighted, type Range } from '../lib/metrics';
import type { Activity, Award, Company, Opportunity, Revision, Tender } from '../lib/types';
import { Button, Card, Field, PageHeader, PageLoader, Select, StageBadge, Tabs } from '../components/ui';
import { DateInput } from '../components/DateInput';

export function computeRange(kind: string, anchor: string, from: string, to: string): Range {
  const [y, m] = anchor.split('-').map(Number);
  const pad = (n: number) => String(n).padStart(2, '0');
  switch (kind) {
    case 'daily': return { from: anchor, to: anchor };
    case 'weekly': { const dow = new Date(`${anchor}T12:00:00Z`).getUTCDay(); const s = addDays(anchor, -dow); return { from: s, to: addDays(s, 6) }; }
    case 'monthly': return { from: `${y}-${pad(m)}-01`, to: `${y}-${pad(m)}-${new Date(Date.UTC(y, m, 0)).getUTCDate()}` };
    case 'annual': return { from: `${y}-01-01`, to: `${y}-12-31` };
    default: return { from: from || anchor, to: to || anchor };
  }
}

export function useReportData(range: Range) {
  const opps = useRows<Opportunity>('opportunities');
  const companies = useRows<Company>('companies', { select: 'id,name,created_at,owner_id' });
  const acts = useRows<Activity>('activities', { filters: [{ col: 'due_at', op: 'gte', val: `${addDays(range.from, -1)}T21:00:00Z` }, { col: 'due_at', op: 'lte', val: `${addDays(range.to, 8)}T21:00:00Z` }] });
  const overdueQ = useRows<Activity>('activities', { filters: [{ col: 'status', val: 'pending' }, { col: 'due_at', op: 'lt', val: new Date().toISOString() }] });
  const revs = useRows<Revision>('quotation_revisions', { filters: [{ col: 'quote_date', op: 'gte', val: range.from }, { col: 'quote_date', op: 'lte', val: range.to }] });
  const tenders = useRows<Tender>('tenders', { select: 'id,ref_no,title,company_id,opportunity_id,status,submission_deadline' });
  const awards = useRows<Award>('awards');
  return { opps, companies, acts, overdueQ, revs, tenders, awards, loading: opps.isLoading || companies.isLoading };
}

export default function Reports() {
  const { t } = useI18n();
  const { viewAll, can } = useAuth();
  const nav = useNavigate();
  const lk = useLookups();
  const today = todayISO();
  const [kind, setKind] = useState('weekly');
  const [anchor, setAnchor] = useState(today);
  const [from, setFrom] = useState(addDays(today, -30));
  const [to, setTo] = useState(today);
  const [owner, setOwner] = useState('');
  const [tab, setTab] = useState('summary');
  const [csvSection, setCsvSection] = useState('summary');
  const range = computeRange(kind, anchor, from, to);
  const d = useReportData(range);

  const r = useMemo(() => {
    const own = <T extends { owner_id?: string | null }>(x: T) => !owner || x.owner_id === owner;
    const opps = (d.opps.data ?? []).filter(own);
    const awardBy = Object.fromEntries((d.awards.data ?? []).map((a) => [a.opportunity_id, a]));
    const newOpps = opps.filter((o) => inRange(riyadhISODate(o.created_at), range));
    const newClients = (d.companies.data ?? []).filter(own).filter((c) => inRange(riyadhISODate(c.created_at), range));
    const won = opps.filter((o) => isWon(o) && inRange(closedOn(o), range));
    const lost = opps.filter((o) => isLost(o) && inRange(closedOn(o), range));
    const open = opps.filter(isOpen);
    const acts = (d.acts.data ?? []).filter(own);
    const doneActs = acts.filter((a) => a.status === 'done' && a.completed_at && inRange(riyadhISODate(a.completed_at), range));
    const scheduled = acts.filter((a) => inRange(riyadhISODate(a.due_at), range));
    const nextFrom = addDays(range.to, 1), nextTo = addDays(range.to, 7);
    const upcoming = acts.filter((a) => a.status === 'pending' && inRange(riyadhISODate(a.due_at), { from: nextFrom, to: nextTo })).sort((a, b) => a.due_at.localeCompare(b.due_at));
    const overdue = (d.overdueQ.data ?? []).filter(own);
    const tenderBy = Object.fromEntries((d.tenders.data ?? []).map((x) => [x.id, x]));
    const quotes = (d.revs.data ?? []).filter((v) => v.status !== 'draft').filter((v) => !owner || opps.some((o) => o.id === tenderBy[v.tender_id]?.opportunity_id));
    const wonValue = won.reduce((a, o) => a + Number(awardBy[o.id]?.contract_value ?? oppValue(o)), 0);
    const wonGP = won.reduce((a, o) => a + (grossProfit(o) ?? 0), 0);
    const byType = Object.entries(doneActs.reduce((m, a) => ({ ...m, [a.type]: (m[a.type] ?? 0) + 1 }), {} as Record<string, number>));
    const stageSnap = STAGES.map((s) => { const l = opps.filter((o) => o.stage === s.key); return { stage: s.key, count: l.length, value: l.reduce((a, o) => a + oppValue(o), 0), weighted: l.reduce((a, o) => a + weighted(o), 0) }; }).filter((x) => x.count);
    const team = lk.profiles.map((p) => {
      const po = (d.opps.data ?? []).filter((o) => o.owner_id === p.id);
      const w = po.filter((o) => isWon(o) && inRange(closedOn(o), range)); const l = po.filter((o) => isLost(o) && inRange(closedOn(o), range));
      return { name: p.full_name || p.email || '', newOpps: po.filter((o) => inRange(riyadhISODate(o.created_at), range)).length, won: w.length, wonValue: w.reduce((a, o) => a + oppValue(o), 0), lost: l.length,
        pipeline: po.filter(isOpen).reduce((a, o) => a + oppValue(o), 0), activities: (d.acts.data ?? []).filter((a) => a.owner_id === p.id && a.status === 'done' && a.completed_at && inRange(riyadhISODate(a.completed_at), range)).length,
        overdue: (d.overdueQ.data ?? []).filter((a) => a.owner_id === p.id).length };
    }).filter((x) => x.newOpps || x.won || x.lost || x.pipeline || x.activities || x.overdue);
    return {
      newOpps, newClients, won, lost, open, doneActs, scheduled, upcoming, overdue, quotes, tenderBy, wonValue, wonGP, byType, stageSnap, team,
      pipeline: open.reduce((a, o) => a + oppValue(o), 0), weighted: open.reduce((a, o) => a + weighted(o), 0),
      conversion: won.length + lost.length ? (won.length / (won.length + lost.length)) * 100 : 0,
      quoted: quotes.reduce((a, v) => a + Number(v.net_amount), 0),
    };
  }, [d.opps.data, d.companies.data, d.acts.data, d.overdueQ.data, d.revs.data, d.tenders.data, d.awards.data, range.from, range.to, owner, lk.profiles]); // eslint-disable-line react-hooks/exhaustive-deps

  if (d.loading) return <PageLoader />;
  const co = (id: string | null) => lk.companyById[id ?? '']?.name ?? '';
  const title = `${label(kind === 'custom' ? 'custom' : kind)} Sales Report`;
  const period = range.from === range.to ? fmtDate(range.from) : `${fmtDate(range.from)} – ${fmtDate(range.to)}`;
  const scope = owner ? lk.profileById[owner]?.full_name ?? '' : 'Whole team';

  const summary: [string, string][] = [
    ['Period', period], ['Scope', scope], ['New opportunities', `${r.newOpps.length} (${fmtSAR(r.newOpps.reduce((a, o) => a + oppValue(o), 0))})`], ['New clients', String(r.newClients.length)],
    ['Projects won', `${r.won.length} (${fmtSAR(r.wonValue)})`], ['Gross profit on wins', fmtSAR(r.wonGP)], ['Projects lost', `${r.lost.length} (${fmtSAR(r.lost.reduce((a, o) => a + oppValue(o), 0))})`],
    ['Conversion rate', fmtPct(r.conversion, 0)], ['Quotations submitted', `${r.quotes.length} (${fmtSAR(r.quoted)})`], ['Activities completed', String(r.doneActs.length)],
    ['Open pipeline (now)', `${r.open.length} deals · ${fmtSAR(r.pipeline)}`], ['Weighted forecast (now)', fmtSAR(r.weighted)], ['Overdue follow-ups (now)', String(r.overdue.length)],
  ];
  const oppRows = (l: Opportunity[]) => l.map((o) => [o.ref_no, o.project_name, co(o.company_id), STAGE_MAP[o.stage]?.en ?? o.stage, fmtSAR(oppValue(o)), `${o.probability}%`, fmtDate(o.expected_award_date)]);
  const oppHead = ['Ref', 'Project', 'Client', 'Stage', 'Value', 'Prob.', 'Exp. award'];
  const sections: PdfSection[] = [
    { title: 'Summary', head: [], body: [], summary },
    { title: 'Pipeline by stage (current)', head: ['Stage', 'Deals', 'Value', 'Weighted'], body: r.stageSnap.map((s) => [STAGE_MAP[s.stage].en, s.count, fmtSAR(s.value), fmtSAR(s.weighted)]) },
    { title: `Projects won (${r.won.length})`, head: oppHead, body: oppRows(r.won) },
    { title: `Projects lost (${r.lost.length})`, head: [...oppHead.slice(0, 5), 'Reason'], body: r.lost.map((o) => [o.ref_no, o.project_name, co(o.company_id), 'Lost', fmtSAR(oppValue(o)), o.lost_reason ?? '']) },
    { title: `New opportunities (${r.newOpps.length})`, head: oppHead, body: oppRows(r.newOpps) },
    { title: `Quotations submitted (${r.quotes.length})`, head: ['Tender', 'Title', 'Rev', 'Date', 'Net', 'Margin'], body: r.quotes.map((v) => [r.tenderBy[v.tender_id]?.ref_no ?? '', r.tenderBy[v.tender_id]?.title ?? '', `R${v.revision_no}`, fmtDate(v.quote_date), fmtSAR(v.net_amount), fmtPct(Number(v.margin_pct))]) },
    { title: `Activities completed (${r.doneActs.length})`, head: ['Completed', 'Type', 'Title', 'Client', 'Outcome'], body: r.doneActs.map((a) => [fmtDateTime(a.completed_at), label(a.type), a.title, co(a.company_id), a.outcome ?? '']) },
    { title: `Overdue follow-ups (${r.overdue.length})`, head: ['Due', 'Type', 'Title', 'Client', 'Owner'], body: r.overdue.map((a) => [fmtDateTime(a.due_at), label(a.type), a.title, co(a.company_id), lk.profileById[a.owner_id ?? '']?.full_name ?? '']) },
    { title: `Next 7 days (${r.upcoming.length})`, head: ['Due', 'Type', 'Title', 'Client'], body: r.upcoming.map((a) => [fmtDateTime(a.due_at), label(a.type), a.title, co(a.company_id)]) },
    ...(viewAll && !owner ? [{ title: 'Team performance', head: ['Team member', 'New opps', 'Won', 'Won value', 'Lost', 'Open pipeline', 'Activities done', 'Overdue'], body: r.team.map((x) => [x.name, x.newOpps, x.won, fmtSAR(x.wonValue), x.lost, fmtSAR(x.pipeline), x.activities, x.overdue]) }] : []),
  ];

  const toXlsx = () => exportXLSX(title, sections.map((s) => ({ name: s.title.replace(/\s*\(.*\)/, '').slice(0, 31), rows: s.summary ? [['Metric', 'Value'], ...s.summary] : [s.head, ...s.body], widths: (s.summary ? [28, 50] : s.head.map((_, i) => (i === 1 || i === 2 ? 34 : 16))) })));
  const toCsv = () => {
    const sec = sections.find((s) => s.title.toLowerCase().startsWith(csvSection)) ?? sections[0];
    const rows = sec.summary ? sec.summary.map(([a, b]) => ({ a, b })) : sec.body.map((b) => Object.fromEntries(b.map((v, i) => [String(i), v])));
    const cols = sec.summary ? [{ header: 'Metric', value: (x: Record<string, unknown>) => x.a as string }, { header: 'Value', value: (x: Record<string, unknown>) => x.b as string }] : sec.head.map((h, i) => ({ header: h, value: (x: Record<string, unknown>) => x[String(i)] as string }));
    exportCSV(`${title} ${sec.title}`, rows as Record<string, unknown>[], cols);
  };
  return (
    <div>
      <PageHeader title={t('reports')} subtitle={`${period} · ${scope}`}
        actions={<>
          {can('ai', 'write') && <Button variant="secondary" icon={<Bot className="h-4 w-4" />} onClick={() => nav(`/assistant?report=${range.from}_${range.to}${owner ? `_${owner}` : ''}`)}>AI management report</Button>}
          <Button variant="secondary" icon={<FileSpreadsheet className="h-4 w-4" />} onClick={toXlsx}>Excel</Button>
          <div className="flex"><Select className="!w-36 !rounded-e-none" value={csvSection} onChange={(e) => setCsvSection(e.target.value)}>{sections.map((s) => <option key={s.title} value={s.title.toLowerCase().split(' (')[0]}>{s.title.split(' (')[0]}</option>)}</Select><Button variant="secondary" className="!rounded-s-none" icon={<FileText className="h-4 w-4" />} onClick={toCsv}>CSV</Button></div>
          <Button variant="red" icon={<FileDown className="h-4 w-4" />} onClick={() => exportPDF(title, `${period} · ${scope} · All values in SAR · Saudi Arabia time`, sections)}>PDF</Button>
        </>} />

      <Card className="mb-5">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          <Field label="Report type"><Select value={kind} onChange={(e) => setKind(e.target.value)}><option value="daily">Daily</option><option value="weekly">Weekly (Sun–Sat)</option><option value="monthly">Monthly</option><option value="annual">Annual</option><option value="custom">Custom range</option></Select></Field>
          {kind !== 'custom' ? <Field label="Date in period"><DateInput value={anchor} onChange={(v) => setAnchor(v || today)} /></Field> : <>
            <Field label="From"><DateInput value={from} onChange={setFrom} /></Field><Field label="To"><DateInput value={to} onChange={setTo} /></Field></>}
          {viewAll && <Field label="Team member"><Select value={owner} onChange={(e) => setOwner(e.target.value)}><option value="">Whole team</option>{lk.profiles.map((p) => <option key={p.id} value={p.id}>{p.full_name || p.email}</option>)}</Select></Field>}
        </div>
      </Card>

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
        {[['New opps', r.newOpps.length], ['New clients', r.newClients.length], ['Won', `${r.won.length} · ${fmtCompact(r.wonValue)}`], ['Lost', r.lost.length], ['Conversion', fmtPct(r.conversion, 0)], ['Quoted', fmtCompact(r.quoted)], ['Activities done', r.doneActs.length], ['Overdue now', r.overdue.length]].map(([l, v]) => (
          <Card key={l as string}><div className="text-[11px] text-slate-500">{l}</div><div className={`mt-1 text-lg font-bold ${l === 'Overdue now' && r.overdue.length ? 'text-red-600' : 'text-navy-900 dark:text-white'}`}>{v}</div></Card>
        ))}
      </div>

      <Tabs value={tab} onChange={setTab} tabs={sections.map((s, i) => ({ key: i === 0 ? 'summary' : String(i), label: s.title }))} />
      {sections.map((s, i) => (tab === (i === 0 ? 'summary' : String(i))) && (
        <Card key={s.title} padded={false}>
          {s.summary ? (
            <dl className="divide-y divide-slate-100 dark:divide-navy-800">{s.summary.map(([k, v]) => <div key={k} className="flex justify-between px-4 py-2.5 text-sm"><dt className="text-slate-500">{k}</dt><dd className="font-semibold">{v}</dd></div>)}</dl>
          ) : s.body.length === 0 ? <p className="py-10 text-center text-sm text-slate-400">Nothing in this period</p> : (
            <div className="overflow-x-auto"><table className="w-full text-sm">
              <thead><tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500 dark:border-navy-800">{s.head.map((h) => <th key={h} className="px-3 py-2 text-start">{h}</th>)}</tr></thead>
              <tbody>{s.body.map((row, j) => <tr key={j} className={`border-b border-slate-100 dark:border-navy-800 ${s.title.startsWith('Overdue') ? 'text-red-700 dark:text-red-300' : ''}`}>{row.map((c, k) => <td key={k} className="px-3 py-2">{s.title.startsWith('Pipeline') && k === 0 ? <StageBadge stage={r.stageSnap[j].stage} /> : c}</td>)}</tr>)}</tbody>
            </table></div>
          )}
        </Card>
      ))}
    </div>
  );
}
