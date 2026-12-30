import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Area, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis, Bar } from 'recharts';
import { Download, Save } from 'lucide-react';
import { errMsg, useLookups, useRows } from '../lib/api';
import { useAuth } from '../lib/auth';
import { OPEN_STAGES, WORK_TYPES } from '../lib/constants';
import { exportXLSX } from '../lib/exporters';
import { fmtCompact, fmtNum, fmtPct, fmtSAR, riyadhISODate, todayISO } from '../lib/format';
import { useI18n } from '../lib/i18n';
import { MONTHS, grossProfit, isLost, isWon, oppValue, weighted } from '../lib/metrics';
import { supabase } from '../lib/supabase';
import { useTheme } from '../lib/theme';
import type { Award, Opportunity, Target } from '../lib/types';
import { Button, Card, Input, PageHeader, PageLoader, Select } from '../components/ui';
import { useToast } from '../components/Toast';

export default function Forecast() {
  const { t, pick } = useI18n();
  const { can, viewAll } = useAuth();
  const { theme } = useTheme();
  const { toast } = useToast();
  const qc = useQueryClient();
  const lk = useLookups();
  const today = todayISO();
  const [year, setYear] = useState(Number(today.slice(0, 4)));
  const [owner, setOwner] = useState('');
  const oppsQ = useRows<Opportunity>('opportunities');
  const awardsQ = useRows<Award>('awards');
  const targetsQ = useRows<Target>('targets', { filters: [{ col: 'year', val: year }] });
  const [draft, setDraft] = useState<Record<string, { t: string; gp: string }>>({});
  const [saving, setSaving] = useState(false);

  const scopeTargets = useMemo(() => (targetsQ.data ?? []).filter((x) => (owner ? x.user_id === owner : x.user_id === null)), [targetsQ.data, owner]);
  useEffect(() => {
    const d: Record<string, { t: string; gp: string }> = {};
    for (let i = 0; i <= 12; i++) { const r = scopeTargets.find((x) => (x.month ?? 0) === i); d[i] = { t: r ? String(r.target_value) : '', gp: r?.gp_target ? String(r.gp_target) : '' }; }
    setDraft(d);
  }, [scopeTargets]);

  const opps = useMemo(() => (oppsQ.data ?? []).filter((o) => !owner || o.owner_id === owner), [oppsQ.data, owner]);
  const awardBy = useMemo(() => Object.fromEntries((awardsQ.data ?? []).map((a) => [a.opportunity_id, a])), [awardsQ.data]);
  const annual = Number(draft[0]?.t || 0);
  const monthTarget = (i: number) => Number(draft[i]?.t || 0) || (annual ? annual / 12 : 0);
  const monthGpTarget = (i: number) => Number(draft[i]?.gp || 0) || (Number(draft[0]?.gp || 0) / 12);

  const rows = useMemo(() => MONTHS.map((name, i) => {
    const key = `${year}-${String(i + 1).padStart(2, '0')}`;
    const won = opps.filter((o) => isWon(o) && o.won_at && riyadhISODate(o.won_at).startsWith(key));
    const wonValue = won.reduce((a, o) => a + Number(awardBy[o.id]?.contract_value ?? oppValue(o)), 0);
    const wonGP = won.reduce((a, o) => a + (grossProfit(o) ?? 0), 0);
    const lost = opps.filter((o) => isLost(o) && o.lost_at && riyadhISODate(o.lost_at).startsWith(key)).length;
    const open = opps.filter((o) => OPEN_STAGES.includes(o.stage) && o.expected_award_date?.startsWith(key));
    const w = open.reduce((a, o) => a + weighted(o), 0);
    const best = open.reduce((a, o) => a + oppValue(o), 0);
    const commit = open.filter((o) => o.probability >= 70).reduce((a, o) => a + oppValue(o), 0);
    const gpF = open.reduce((a, o) => a + (grossProfit(o) ?? 0) * o.probability / 100, 0);
    const past = key < today.slice(0, 7);
    return { name, key, target: monthTarget(i + 1), gpTarget: monthGpTarget(i + 1), won: wonValue, wonGP, wonCount: won.length, lost, weighted: w, best, commit, gpF, forecast: wonValue + (past ? 0 : w), past };
  }), [opps, awardBy, year, draft, today]); // eslint-disable-line react-hooks/exhaustive-deps

  let cumT = 0, cumF = 0, cumW = 0;
  const chart = rows.map((r) => { cumT += r.target; cumW += r.won; cumF += r.forecast; return { ...r, cumTarget: cumT, cumWon: cumW, cumForecast: cumF }; });
  const tot = rows.reduce((a, r) => ({ target: a.target + r.target, won: a.won + r.won, weighted: a.weighted + r.weighted, best: a.best + r.best, commit: a.commit + r.commit, wonGP: a.wonGP + r.wonGP, gpF: a.gpF + r.gpF, gpTarget: a.gpTarget + r.gpTarget, wonCount: a.wonCount + r.wonCount, lost: a.lost + r.lost }),
    { target: 0, won: 0, weighted: 0, best: 0, commit: 0, wonGP: 0, gpF: 0, gpTarget: 0, wonCount: 0, lost: 0 });
  const noDate = opps.filter((o) => OPEN_STAGES.includes(o.stage) && !o.expected_award_date);

  // Conversion analysis
  const convBy = (keyFn: (o: Opportunity) => string, labelFn: (k: string) => string) => {
    const m = new Map<string, { won: number; lost: number; wonValue: number; cycle: number[] }>();
    for (const o of opps) {
      if (!isWon(o) && !isLost(o)) continue;
      const k = keyFn(o); const e = m.get(k) ?? { won: 0, lost: 0, wonValue: 0, cycle: [] };
      if (isWon(o)) { e.won++; e.wonValue += oppValue(o); if (o.won_at) e.cycle.push((new Date(o.won_at).getTime() - new Date(o.created_at).getTime()) / 86400000); } else e.lost++;
      m.set(k, e);
    }
    return [...m.entries()].map(([k, v]) => ({ label: labelFn(k), ...v, rate: (v.won / (v.won + v.lost)) * 100, avgCycle: v.cycle.length ? v.cycle.reduce((a, b) => a + b, 0) / v.cycle.length : null })).sort((a, b) => b.wonValue - a.wonValue);
  };
  const byCat = convBy((o) => o.category_id ?? '', (k) => (k ? pick(lk.categoryById[k]?.name ?? '—', lk.categoryById[k]?.name_ar) : 'Uncategorised'));
  const byWork = convBy((o) => o.work_type ?? 'Other', (k) => k);

  const saveTargets = async () => {
    setSaving(true);
    try {
      for (let i = 0; i <= 12; i++) {
        const v = draft[i]; const existing = scopeTargets.find((x) => (x.month ?? 0) === i);
        const tv = Number(v?.t || 0), gv = Number(v?.gp || 0);
        if (existing) {
          if (!tv && !gv) { await supabase.from('targets').delete().eq('id', existing.id); continue; }
          const { error } = await supabase.from('targets').update({ target_value: tv, gp_target: gv }).eq('id', existing.id); if (error) throw error;
        } else if (tv || gv) {
          const { error } = await supabase.from('targets').insert({ year, month: i || null, user_id: owner || null, target_value: tv, gp_target: gv }); if (error) throw error;
        }
      }
      toast('Targets saved'); qc.invalidateQueries({ queryKey: ['targets'] });
    } catch (e) { toast(errMsg(e), 'error'); } finally { setSaving(false); }
  };

  const doExport = () => exportXLSX(`Forecast ${year}`, [
    { name: 'Monthly forecast', rows: [['Month', 'Target', 'Won', 'Won GP', 'Weighted pipeline', 'Commit (≥70%)', 'Best case', 'GP forecast', 'Forecast (won + weighted)', 'Gap to target'],
      ...rows.map((r) => [r.name, r.target, r.won, r.wonGP, Math.round(r.weighted), r.commit, r.best, Math.round(r.gpF), Math.round(r.forecast), Math.round(r.target - r.forecast)]),
      ['Total', tot.target, tot.won, tot.wonGP, Math.round(tot.weighted), tot.commit, tot.best, Math.round(tot.gpF), Math.round(tot.won + tot.weighted), Math.round(tot.target - tot.won - tot.weighted)]], widths: [12, 14, 14, 14, 16, 14, 14, 14, 18, 14] },
    { name: 'Conversion by category', rows: [['Category', 'Won', 'Lost', 'Win rate %', 'Won value', 'Avg cycle (days)'], ...byCat.map((c) => [c.label, c.won, c.lost, Math.round(c.rate), c.wonValue, c.avgCycle ? Math.round(c.avgCycle) : ''])] },
    { name: 'Conversion by work type', rows: [['Work type', 'Won', 'Lost', 'Win rate %', 'Won value', 'Avg cycle (days)'], ...byWork.map((c) => [c.label, c.won, c.lost, Math.round(c.rate), c.wonValue, c.avgCycle ? Math.round(c.avgCycle) : ''])] },
  ]);

  if (oppsQ.isLoading) return <PageLoader />;
  const grid = theme === 'dark' ? '#1c3680' : '#e2e8f0';
  const canEdit = can('forecast', 'write');

  return (
    <div>
      <PageHeader title={t('forecast')} subtitle="Weighted pipeline = deal value × winning probability, placed in the month of the expected award date"
        actions={<>
          {viewAll && <Select className="!w-44" value={owner} onChange={(e) => setOwner(e.target.value)}><option value="">Whole team</option>{lk.profiles.map((p) => <option key={p.id} value={p.id}>{p.full_name || p.email}</option>)}</Select>}
          <Select className="!w-28" value={year} onChange={(e) => setYear(Number(e.target.value))}>{[-2, -1, 0, 1, 2].map((d) => { const yy = Number(today.slice(0, 4)) + d; return <option key={yy} value={yy}>{yy}</option>; })}</Select>
          <Button variant="secondary" icon={<Download className="h-4 w-4" />} onClick={doExport}>Excel</Button>
        </>} />

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {[['Annual target', fmtCompact(tot.target)], ['Won to date', fmtCompact(tot.won), `${fmtPct(tot.target ? (tot.won / tot.target) * 100 : 0, 0)} of target`], ['Weighted pipeline', fmtCompact(tot.weighted)],
          ['Forecast (won + weighted)', fmtCompact(tot.won + tot.weighted), `${fmtPct(tot.target ? ((tot.won + tot.weighted) / tot.target) * 100 : 0, 0)} of target`], ['Gross profit (won)', fmtCompact(tot.wonGP), `Target ${fmtCompact(tot.gpTarget)}`],
          ['Win rate', fmtPct(tot.wonCount + tot.lost ? (tot.wonCount / (tot.wonCount + tot.lost)) * 100 : 0, 0), `${tot.wonCount} won · ${tot.lost} lost`]].map(([l, v, s]) => (
          <Card key={l}><div className="text-xs text-slate-500">{l}</div><div className="mt-1 text-xl font-bold text-navy-900 dark:text-white">{v}</div>{s && <div className="text-[11px] text-slate-400">{s}</div>}</Card>
        ))}
      </div>

      <Card className="mb-5" title={`Cumulative performance ${year}`}>
        <div className="h-72">
          <ResponsiveContainer>
            <ComposedChart data={chart} margin={{ left: 8, right: 8, top: 8 }}>
              <CartesianGrid stroke={grid} strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={(v: number) => fmtCompact(v).replace('SAR ', '')} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} width={50} />
              <Tooltip formatter={(v: number) => fmtSAR(v)} contentStyle={{ borderRadius: 8, fontSize: 12 }} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Area dataKey="cumForecast" name="Forecast (cumulative)" stroke="#2a4a9e" fill="#2a4a9e22" strokeDasharray="4 3" />
              <Bar dataKey="won" name="Won (month)" fill="#0b1f4b" radius={[4, 4, 0, 0]} barSize={14} />
              <Line dataKey="cumWon" name="Won (cumulative)" stroke="#16a34a" strokeWidth={2} dot={false} />
              <Line dataKey="cumTarget" name="Target (cumulative)" stroke="#c8102e" strokeWidth={2} dot={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card className="mb-5" padded={false} title="Monthly targets & forecast" actions={canEdit && <Button size="sm" icon={<Save className="h-3.5 w-3.5" />} loading={saving} onClick={saveTargets}>Save targets</Button>}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-sm">
            <thead><tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500 dark:border-navy-800">
              {['Month', 'Sales target (SAR)', 'GP target (SAR)', 'Won', 'Won GP', 'Weighted', 'Commit ≥70%', 'Best case', 'GP forecast', 'Gap'].map((h) => <th key={h} className="px-3 py-2 text-start font-semibold">{h}</th>)}
            </tr></thead>
            <tbody>
              <tr className="border-b border-slate-200 bg-navy-50/60 dark:border-navy-800 dark:bg-navy-800/40">
                <td className="px-3 py-2 font-semibold">Annual</td>
                <td className="px-3 py-1.5"><Input disabled={!canEdit} type="number" className="!py-1" value={draft[0]?.t ?? ''} onChange={(e) => setDraft({ ...draft, 0: { ...draft[0], t: e.target.value } })} placeholder="Annual target" /></td>
                <td className="px-3 py-1.5"><Input disabled={!canEdit} type="number" className="!py-1" value={draft[0]?.gp ?? ''} onChange={(e) => setDraft({ ...draft, 0: { ...draft[0], gp: e.target.value } })} /></td>
                <td colSpan={7} className="px-3 py-2 text-xs text-slate-400">Months left blank use annual ÷ 12.</td>
              </tr>
              {rows.map((r, i) => {
                const gap = r.target - r.forecast;
                return (
                  <tr key={r.key} className="border-b border-slate-100 dark:border-navy-800">
                    <td className="px-3 py-1.5 font-medium">{r.name}{r.key === today.slice(0, 7) && <span className="ms-1 text-[10px] text-brand-red">●</span>}</td>
                    <td className="px-3 py-1.5"><Input disabled={!canEdit} type="number" className="!py-1" placeholder={annual ? fmtNum(annual / 12) : ''} value={draft[i + 1]?.t ?? ''} onChange={(e) => setDraft({ ...draft, [i + 1]: { ...draft[i + 1], t: e.target.value } })} /></td>
                    <td className="px-3 py-1.5"><Input disabled={!canEdit} type="number" className="!py-1" value={draft[i + 1]?.gp ?? ''} onChange={(e) => setDraft({ ...draft, [i + 1]: { ...draft[i + 1], gp: e.target.value } })} /></td>
                    <td className="px-3 py-1.5 tabular-nums font-semibold text-green-700 dark:text-green-400">{r.won ? fmtCompact(r.won) : '—'}</td>
                    <td className="px-3 py-1.5 tabular-nums">{r.wonGP ? fmtCompact(r.wonGP) : '—'}</td>
                    <td className="px-3 py-1.5 tabular-nums">{r.weighted ? fmtCompact(r.weighted) : '—'}</td>
                    <td className="px-3 py-1.5 tabular-nums">{r.commit ? fmtCompact(r.commit) : '—'}</td>
                    <td className="px-3 py-1.5 tabular-nums text-slate-500">{r.best ? fmtCompact(r.best) : '—'}</td>
                    <td className="px-3 py-1.5 tabular-nums">{r.gpF ? fmtCompact(r.gpF) : '—'}</td>
                    <td className={`px-3 py-1.5 tabular-nums font-semibold ${gap > 0 ? 'text-red-600' : 'text-green-700 dark:text-green-400'}`}>{r.target ? (gap > 0 ? `-${fmtCompact(gap)}` : `+${fmtCompact(-gap)}`) : '—'}</td>
                  </tr>
                );
              })}
              <tr className="bg-slate-50 font-semibold dark:bg-navy-800/50">
                <td className="px-3 py-2">Total</td><td className="px-3 py-2">{fmtSAR(tot.target)}</td><td className="px-3 py-2">{fmtSAR(tot.gpTarget)}</td><td className="px-3 py-2">{fmtCompact(tot.won)}</td><td className="px-3 py-2">{fmtCompact(tot.wonGP)}</td>
                <td className="px-3 py-2">{fmtCompact(tot.weighted)}</td><td className="px-3 py-2">{fmtCompact(tot.commit)}</td><td className="px-3 py-2">{fmtCompact(tot.best)}</td><td className="px-3 py-2">{fmtCompact(tot.gpF)}</td>
                <td className="px-3 py-2">{fmtCompact(tot.target - tot.won - tot.weighted)}</td>
              </tr>
            </tbody>
          </table>
        </div>
        {noDate.length > 0 && <p className="border-t border-slate-100 px-4 py-2 text-xs text-amber-700 dark:border-navy-800">{noDate.length} open opportunities ({fmtCompact(noDate.reduce((a, o) => a + weighted(o), 0))} weighted) have no expected award date and are not in the monthly forecast.</p>}
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        {[['Conversion by category', byCat], ['Conversion by work type', byWork]].map(([title, list]) => (
          <Card key={title as string} title={title as string} padded={false}>
            <table className="w-full text-sm">
              <thead><tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500 dark:border-navy-800">{['', 'Won', 'Lost', 'Win rate', 'Won value', 'Avg cycle'].map((h) => <th key={h} className="px-3 py-2 text-start">{h}</th>)}</tr></thead>
              <tbody>
                {(list as typeof byCat).map((c) => (
                  <tr key={c.label} className="border-b border-slate-100 dark:border-navy-800">
                    <td className="px-3 py-2 font-medium">{c.label}</td><td className="px-3 py-2">{c.won}</td><td className="px-3 py-2">{c.lost}</td>
                    <td className="px-3 py-2"><div className="flex items-center gap-2"><div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-100 dark:bg-navy-800"><div className="h-full bg-navy-700" style={{ width: `${c.rate}%` }} /></div>{fmtPct(c.rate, 0)}</div></td>
                    <td className="px-3 py-2">{fmtCompact(c.wonValue)}</td><td className="px-3 py-2">{c.avgCycle ? `${Math.round(c.avgCycle)} d` : '—'}</td>
                  </tr>
                ))}
                {(list as typeof byCat).length === 0 && <tr><td colSpan={6} className="py-6 text-center text-slate-400">No closed deals yet</td></tr>}
              </tbody>
            </table>
          </Card>
        ))}
      </div>
      <p className="mt-4 text-xs text-slate-400">Work types tracked: {WORK_TYPES.join(', ')}.</p>
    </div>
  );
}
