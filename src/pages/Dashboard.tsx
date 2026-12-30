import { useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { Area, Bar, CartesianGrid, Cell, ComposedChart, Legend, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis, BarChart } from 'recharts';
import { Activity as ActIcon, ArrowRight, Briefcase, CalendarClock, CheckCircle2, Database, Gauge, Layers, Target, TrendingUp, Users, XCircle } from 'lucide-react';
import { errMsg, useLookups, useRows } from '../lib/api';
import { useAuth } from '../lib/auth';
import { STAGES, OPEN_STAGES } from '../lib/constants';
import { fmtCompact, fmtDate, fmtDateTime, fmtPct, fmtSAR, todayISO, riyadhISODate } from '../lib/format';
import { useI18n } from '../lib/i18n';
import { MONTHS, isWon, oppValue, periodRange, summarize, weighted } from '../lib/metrics';
import { supabase } from '../lib/supabase';
import { useTheme } from '../lib/theme';
import type { Activity, Award, Opportunity, Target as TargetRow, Tender } from '../lib/types';
import { Button, Card, PageHeader, PageLoader, Select, StageBadge } from '../components/ui';
import { useToast } from '../components/Toast';

export default function Dashboard() {
  const { t, pick } = useI18n();
  const { profile, viewAll, can } = useAuth();
  const nav = useNavigate();
  const { theme } = useTheme();
  const { toast } = useToast();
  const qc = useQueryClient();
  const lk = useLookups();
  const [period, setPeriod] = useState('year');
  const [owner, setOwner] = useState('');
  const today = todayISO();
  const year = Number(today.slice(0, 4));

  const oppsQ = useRows<Opportunity>('opportunities');
  const awardsQ = useRows<Award>('awards');
  const targetsQ = useRows<TargetRow>('targets', { filters: [{ col: 'year', val: year }] });
  const actsQ = useRows<Activity>('activities', { filters: [{ col: 'status', val: 'pending' }], order: ['due_at'] });
  const tendersQ = useRows<Tender>('tenders', { filters: [{ col: 'status', op: 'in', val: ['received', 'in_estimation'] }], order: ['submission_deadline'] });
  const [loadingSample, setLoadingSample] = useState(false);

  const opps = useMemo(() => (oppsQ.data ?? []).filter((o) => !owner || o.owner_id === owner), [oppsQ.data, owner]);
  const range = periodRange(period, today);
  const s = useMemo(() => summarize(opps, range, awardsQ.data ?? []), [opps, range?.from, range?.to, awardsQ.data]); // eslint-disable-line react-hooks/exhaustive-deps
  const ytd = useMemo(() => summarize(opps, periodRange('year', today), awardsQ.data ?? []), [opps, awardsQ.data, today]);

  const teamTargets = (targetsQ.data ?? []).filter((x) => (owner ? x.user_id === owner : x.user_id === null));
  const annualTarget = teamTargets.find((x) => x.month === null)?.target_value ?? teamTargets.filter((x) => x.month).reduce((a, b) => a + Number(b.target_value), 0);
  const ytdTarget = teamTargets.some((x) => x.month) ? teamTargets.filter((x) => x.month && x.month <= Number(today.slice(5, 7))).reduce((a, b) => a + Number(b.target_value), 0) : (annualTarget * Number(today.slice(5, 7))) / 12;
  const targetPct = ytdTarget ? (ytd.wonValue / ytdTarget) * 100 : 0;

  const grid = theme === 'dark' ? '#1c3680' : '#e2e8f0';
  const axis = theme === 'dark' ? '#94a3b8' : '#64748b';

  const byStage = useMemo(() => STAGES.filter((st) => st.group !== 'lost').map((st) => {
    const list = opps.filter((o) => o.stage === st.key);
    return { key: st.key, name: pick(st.en, st.ar), value: list.reduce((a, o) => a + oppValue(o), 0), count: list.length, color: st.color };
  }), [opps, pick]);

  const monthly = useMemo(() => MONTHS.map((m, i) => {
    const mm = String(i + 1).padStart(2, '0');
    const won = opps.filter((o) => isWon(o) && o.won_at && riyadhISODate(o.won_at).startsWith(`${year}-${mm}`)).reduce((a, o) => a + oppValue(o), 0);
    const expected = opps.filter((o) => OPEN_STAGES.includes(o.stage) && o.expected_award_date?.startsWith(`${year}-${mm}`)).reduce((a, o) => a + weighted(o), 0);
    const target = teamTargets.find((x) => x.month === i + 1)?.target_value ?? (annualTarget ? annualTarget / 12 : 0);
    return { name: m, won, expected, target: Number(target) };
  }), [opps, teamTargets, annualTarget, year]);

  const byCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const o of s.openList) { const k = o.category_id ?? 'none'; map.set(k, (map.get(k) ?? 0) + oppValue(o)); }
    return [...map.entries()].map(([k, v]) => ({ name: k === 'none' ? 'Uncategorised' : pick(lk.categoryById[k]?.name ?? '—', lk.categoryById[k]?.name_ar), value: v, color: lk.categoryById[k]?.color ?? '#94a3b8' })).sort((a, b) => b.value - a.value);
  }, [s.openList, lk.categoryById, pick]);

  const myActs = (actsQ.data ?? []).filter((a) => !owner || a.owner_id === owner);
  const now = Date.now();
  const overdue = myActs.filter((a) => new Date(a.due_at).getTime() < now);
  const upcoming = myActs.filter((a) => new Date(a.due_at).getTime() >= now).slice(0, 6);
  const deadlines = (tendersQ.data ?? []).filter((x) => x.submission_deadline && new Date(x.submission_deadline).getTime() > now - 86400000).slice(0, 5);
  const topOpps = [...s.openList].sort((a, b) => weighted(b) - weighted(a)).slice(0, 6);

  const loadSample = async () => {
    setLoadingSample(true);
    const { data, error } = await supabase.rpc('load_sample_data');
    setLoadingSample(false);
    if (error) return toast(errMsg(error), 'error');
    toast(String(data)); qc.invalidateQueries();
  };

  if (oppsQ.isLoading) return <PageLoader />;
  const empty = (oppsQ.data ?? []).length === 0 && lk.companies.length === 0;

  return (
    <div>
      <PageHeader title={`${greeting()}, ${(profile?.full_name ?? '').split(' ')[0] || 'there'}`} subtitle={`${t('tagline')} · ${fmtDate(new Date())}`}
        actions={<>
          {viewAll && <Select className="!w-44" value={owner} onChange={(e) => setOwner(e.target.value)}><option value="">Whole team</option>{lk.profiles.map((p) => <option key={p.id} value={p.id}>{p.full_name || p.email}</option>)}</Select>}
          <Select className="!w-40" value={period} onChange={(e) => setPeriod(e.target.value)}>
            <option value="month">This month</option><option value="quarter">This quarter</option><option value="year">This year</option><option value="last_year">Last year</option><option value="all">All time</option>
          </Select>
        </>} />

      {empty && can('clients', 'write') && (
        <div className="mb-5 flex flex-col items-start gap-3 rounded-xl border border-dashed border-navy-300 bg-navy-50 p-4 dark:border-navy-700 dark:bg-navy-900 sm:flex-row sm:items-center">
          <Database className="h-6 w-6 text-navy-600" />
          <p className="flex-1 text-sm text-navy-800 dark:text-slate-200">{t('sampleBanner')}</p>
          <Button onClick={loadSample} loading={loadingSample}>{t('loadSample')}</Button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-4">
        <Kpi icon={<Users />} label={t('totalLeads')} value={String(s.leads)} sub={period === 'all' ? 'All opportunities' : 'Created in period'} onClick={() => nav('/opportunities')} />
        <Kpi icon={<Briefcase />} label={t('activeOpps')} value={String(s.open)} sub={`${lk.companies.length} clients`} onClick={() => nav('/pipeline')} />
        <Kpi icon={<Layers />} label={t('pipelineValue')} value={fmtCompact(s.pipelineValue)} sub={fmtSAR(s.pipelineValue)} onClick={() => nav('/pipeline')} accent />
        <Kpi icon={<TrendingUp />} label={t('weightedForecast')} value={fmtCompact(s.weightedValue)} sub={`GP forecast ${fmtCompact(s.pipelineGP)}`} onClick={() => nav('/forecast')} />
        <Kpi icon={<Target />} label={t('salesTarget')} value={fmtPct(targetPct, 0)} sub={`${fmtCompact(ytd.wonValue)} of ${fmtCompact(ytdTarget)}`} onClick={() => nav('/forecast')} progress={targetPct} />
        <Kpi icon={<CheckCircle2 />} label={t('projectsWon')} value={String(s.won)} sub={fmtCompact(s.wonValue)} onClick={() => nav('/awards')} tone="green" />
        <Kpi icon={<XCircle />} label={t('projectsLost')} value={String(s.lost)} sub={fmtCompact(s.lostValue)} onClick={() => nav('/opportunities?stage=lost')} tone="red" />
        <Kpi icon={<Gauge />} label={t('conversionRate')} value={fmtPct(s.conversion, 0)} sub={`Avg won deal ${fmtCompact(s.avgDeal)}`} onClick={() => nav('/reports')} />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <Card className="xl:col-span-2" title="Monthly performance vs target" actions={<span className="text-xs text-slate-400">{year}</span>}>
          <div className="h-72">
            <ResponsiveContainer>
              <ComposedChart data={monthly} margin={{ left: 8, right: 8, top: 8 }}>
                <CartesianGrid stroke={grid} strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: axis, fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={(v: number) => fmtCompact(v).replace('SAR ', '')} tick={{ fill: axis, fontSize: 11 }} axisLine={false} tickLine={false} width={48} />
                <Tooltip formatter={(v: number) => fmtSAR(v)} contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area type="monotone" dataKey="expected" name="Weighted expected" fill="#2a4a9e22" stroke="#2a4a9e" strokeDasharray="4 3" />
                <Bar dataKey="won" name="Won" fill="#0b1f4b" radius={[4, 4, 0, 0]} barSize={18} />
                <Line type="monotone" dataKey="target" name="Target" stroke="#c8102e" strokeWidth={2} dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card title="Open pipeline by category">
          {byCategory.length === 0 ? <p className="py-20 text-center text-sm text-slate-400">No open opportunities</p> : (
            <div className="h-72">
              <ResponsiveContainer>
                <PieChart>
                  <Pie data={byCategory} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90} paddingAngle={2}
                    onClick={() => nav('/opportunities')} cursor="pointer">
                    {byCategory.map((c, i) => <Cell key={i} fill={c.color} />)}
                  </Pie>
                  <Tooltip formatter={(v: number) => fmtSAR(v)} contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </div>

      <Card className="mt-5" title="Pipeline by stage" actions={<Button size="sm" variant="ghost" onClick={() => nav('/pipeline')}>Open board <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" /></Button>}>
        <div className="h-72">
          <ResponsiveContainer>
            <BarChart data={byStage} margin={{ left: 8, right: 8, bottom: 40 }}>
              <CartesianGrid stroke={grid} strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="name" tick={{ fill: axis, fontSize: 10 }} angle={-35} textAnchor="end" interval={0} height={60} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={(v: number) => fmtCompact(v).replace('SAR ', '')} tick={{ fill: axis, fontSize: 11 }} axisLine={false} tickLine={false} width={48} />
              <Tooltip formatter={(v: number, _n: string, p: { payload?: { count?: number } }) => [`${fmtSAR(v)} (${p.payload?.count ?? 0} deals)`, 'Value']} contentStyle={{ borderRadius: 8, fontSize: 12 }} />
              <Bar dataKey="value" radius={[4, 4, 0, 0]} cursor="pointer" onClick={(d: { key: string }) => nav(`/opportunities?stage=${d.key}`)}>
                {byStage.map((d) => <Cell key={d.key} fill={d.color} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <Card title={<span className="flex items-center gap-1.5"><ActIcon className="h-4 w-4" />Follow-ups</span>} actions={<Button size="sm" variant="ghost" onClick={() => nav('/follow-ups')}>All</Button>}>
          {overdue.length > 0 && <div className="mb-2 rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-700 dark:bg-red-950 dark:text-red-300">{overdue.length} overdue</div>}
          <ul className="space-y-1">
            {[...overdue.slice(0, 4), ...upcoming].slice(0, 8).map((a) => {
              const late = new Date(a.due_at).getTime() < now;
              return (
                <li key={a.id} className={clsx('rounded-lg px-2 py-1.5 text-sm', late && 'bg-red-50/60 dark:bg-red-950/30')}>
                  <div className={clsx('font-medium', late ? 'text-red-600' : 'text-navy-900 dark:text-slate-100')}>{a.title}</div>
                  <div className={clsx('text-xs', late ? 'text-red-500' : 'text-slate-400')}>{fmtDateTime(a.due_at)}{a.company_id && ` · ${lk.companyById[a.company_id]?.name ?? ''}`}</div>
                </li>
              );
            })}
            {myActs.length === 0 && <li className="py-6 text-center text-sm text-slate-400">No pending follow-ups</li>}
          </ul>
        </Card>
        <Card title="Top weighted opportunities">
          <ul className="space-y-2">
            {topOpps.map((o) => (
              <li key={o.id} className="cursor-pointer rounded-lg px-2 py-1.5 hover:bg-slate-50 dark:hover:bg-navy-800" onClick={() => nav(`/opportunities/${o.id}`)}>
                <div className="flex items-center justify-between gap-2"><span className="truncate text-sm font-medium">{o.project_name}</span><span className="shrink-0 text-xs font-semibold tabular-nums">{fmtCompact(oppValue(o))}</span></div>
                <div className="mt-0.5 flex items-center justify-between gap-2"><StageBadge stage={o.stage} /><span className="text-xs text-slate-400">{o.probability}% · {fmtCompact(weighted(o))}</span></div>
              </li>
            ))}
            {topOpps.length === 0 && <li className="py-6 text-center text-sm text-slate-400">No open opportunities</li>}
          </ul>
        </Card>
        <Card title={<span className="flex items-center gap-1.5"><CalendarClock className="h-4 w-4" />Tender deadlines</span>} actions={<Button size="sm" variant="ghost" onClick={() => nav('/tenders')}>All</Button>}>
          <ul className="space-y-2">
            {deadlines.map((x) => {
              const late = new Date(x.submission_deadline!).getTime() < now;
              const hrs = (new Date(x.submission_deadline!).getTime() - now) / 3600000;
              return (
                <li key={x.id} className="cursor-pointer rounded-lg px-2 py-1.5 hover:bg-slate-50 dark:hover:bg-navy-800" onClick={() => nav(`/tenders/${x.id}`)}>
                  <div className="truncate text-sm font-medium">{x.ref_no} · {x.title}</div>
                  <div className={clsx('text-xs', late ? 'font-semibold text-red-600' : hrs < 72 ? 'font-semibold text-amber-600' : 'text-slate-400')}>{late ? 'Overdue · ' : ''}{fmtDateTime(x.submission_deadline)}</div>
                </li>
              );
            })}
            {deadlines.length === 0 && <li className="py-6 text-center text-sm text-slate-400">No open tenders</li>}
          </ul>
        </Card>
      </div>
    </div>
  );
}

function greeting() {
  const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Riyadh', hour: '2-digit', hour12: false }).format(new Date()));
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

function Kpi({ icon, label, value, sub, onClick, accent, tone, progress }: { icon: ReactNode; label: string; value: string; sub?: string; onClick?: () => void; accent?: boolean; tone?: 'green' | 'red'; progress?: number }) {
  return (
    <button onClick={onClick} className={clsx('group relative overflow-hidden rounded-xl border p-4 text-start shadow-card transition hover:-translate-y-0.5 hover:shadow-lg',
      accent ? 'border-navy-800 bg-navy-900 text-white' : 'border-slate-200/80 bg-white dark:border-navy-800 dark:bg-navy-900')}>
      <div className={clsx('absolute end-0 top-0 h-1 w-full', accent ? 'bg-brand-red' : tone === 'green' ? 'bg-green-500' : tone === 'red' ? 'bg-red-500' : 'bg-navy-200 dark:bg-navy-700')} />
      <div className="flex items-center justify-between">
        <span className={clsx('text-xs font-medium', accent ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400')}>{label}</span>
        <span className={clsx('[&>svg]:h-4 [&>svg]:w-4', accent ? 'text-red-300' : tone === 'green' ? 'text-green-600' : tone === 'red' ? 'text-red-600' : 'text-navy-400')}>{icon}</span>
      </div>
      <div className={clsx('mt-2 text-2xl font-bold tabular-nums', accent ? 'text-white' : 'text-navy-900 dark:text-white')}>{value}</div>
      {progress !== undefined && <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-navy-800"><div className={clsx('h-full rounded-full', progress >= 100 ? 'bg-green-500' : progress >= 70 ? 'bg-amber-500' : 'bg-brand-red')} style={{ width: `${Math.min(100, progress)}%` }} /></div>}
      {sub && <div className={clsx('mt-1 truncate text-[11px]', accent ? 'text-slate-300' : 'text-slate-400')}>{sub}</div>}
    </button>
  );
}
