import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useLookups, useRows } from '../lib/api';
import { useAuth } from '../lib/auth';
import { fmtDate, fmtTime, riyadhISODate, todayISO } from '../lib/format';
import { useI18n } from '../lib/i18n';
import { MONTHS } from '../lib/metrics';
import type { Activity, Award, Opportunity, Tender, VendorRegistration } from '../lib/types';
import { Button, Card, PageHeader } from '../components/ui';
import { ActivityModal } from '../components/Forms';
import { ACTIVITY_ICON } from '../components/ActivityList';

interface Ev { id: string; date: string; time?: string; title: string; kind: 'activity' | 'tender' | 'award' | 'vendor' | 'expected'; color: string; late?: boolean; done?: boolean; href: string; type?: string }

const KINDS = [
  { key: 'activity', label: 'Meetings & follow-ups', color: '#1c3680' },
  { key: 'tender', label: 'Tender deadlines', color: '#c8102e' },
  { key: 'vendor', label: 'Vendor renewals', color: '#0891b2' },
  { key: 'award', label: 'Project starts', color: '#16a34a' },
  { key: 'expected', label: 'Expected awards', color: '#8b5cf6' },
] as const;
const TYPE_COLOR: Record<string, string> = { meeting: '#1c3680', call: '#0284c7', email: '#c8102e', whatsapp: '#16a34a', site_visit: '#d97706', tender_submission: '#c8102e', follow_up: '#475569', renewal: '#0891b2', other: '#64748b' };

export default function CalendarPage() {
  const { t } = useI18n();
  const { can } = useAuth();
  const nav = useNavigate();
  const lk = useLookups();
  const today = todayISO();
  const [cursor, setCursor] = useState(today.slice(0, 7)); // YYYY-MM
  const [selected, setSelected] = useState(today);
  const [show, setShow] = useState<Record<string, boolean>>({ activity: true, tender: true, vendor: true, award: true, expected: false });
  const [creating, setCreating] = useState<string | null>(null);

  const [y, m] = cursor.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const startOffset = first.getUTCDay(); // Sunday-first week (Saudi work week)
  const days = Array.from({ length: 42 }, (_, i) => new Date(Date.UTC(y, m - 1, 1 - startOffset + i)).toISOString().slice(0, 10));
  const rangeFrom = days[0], rangeTo = days[41];

  const acts = useRows<Activity>('activities', { filters: [{ col: 'due_at', op: 'gte', val: `${rangeFrom}T00:00:00+03:00` }, { col: 'due_at', op: 'lte', val: `${rangeTo}T23:59:59+03:00` }], order: ['due_at'] });
  const tenders = useRows<Tender>('tenders', { filters: [{ col: 'submission_deadline', op: 'gte', val: `${rangeFrom}T00:00:00+03:00` }, { col: 'submission_deadline', op: 'lte', val: `${rangeTo}T23:59:59+03:00` }] });
  const vendors = useRows<VendorRegistration>('vendor_registrations', { filters: [{ col: 'expiry_date', op: 'gte', val: rangeFrom }, { col: 'expiry_date', op: 'lte', val: rangeTo }] });
  const awards = useRows<Award>('awards', { filters: [{ col: 'start_date', op: 'gte', val: rangeFrom }, { col: 'start_date', op: 'lte', val: rangeTo }] });
  const expected = useRows<Opportunity>('opportunities', { select: 'id,project_name,expected_award_date,stage', filters: [{ col: 'expected_award_date', op: 'gte', val: rangeFrom }, { col: 'expected_award_date', op: 'lte', val: rangeTo }], enabled: show.expected });

  const now = Date.now();
  const events = useMemo(() => {
    const out: Ev[] = [];
    if (show.activity) for (const a of acts.data ?? []) if (a.status !== 'cancelled' && a.type !== 'tender_submission' && a.type !== 'renewal')
      out.push({ id: a.id, date: riyadhISODate(a.due_at), time: fmtTime(a.due_at), title: a.title, kind: 'activity', type: a.type, color: TYPE_COLOR[a.type] ?? '#475569', late: a.status === 'pending' && new Date(a.due_at).getTime() < now, done: a.status === 'done', href: a.opportunity_id ? `/opportunities/${a.opportunity_id}` : a.company_id ? `/clients/${a.company_id}` : '/follow-ups' });
    if (show.tender) for (const x of tenders.data ?? []) if (x.submission_deadline)
      out.push({ id: x.id, date: riyadhISODate(x.submission_deadline), time: fmtTime(x.submission_deadline), title: `${x.ref_no} deadline: ${x.title}`, kind: 'tender', color: '#c8102e', late: ['received', 'in_estimation'].includes(x.status) && new Date(x.submission_deadline).getTime() < now, done: !['received', 'in_estimation'].includes(x.status), href: `/tenders/${x.id}` });
    if (show.vendor) for (const v of vendors.data ?? []) if (v.expiry_date)
      out.push({ id: v.id, date: v.expiry_date, title: `Vendor reg. expires: ${v.portal_name ?? ''} (${lk.companyById[v.company_id]?.name ?? ''})`, kind: 'vendor', color: '#0891b2', late: v.expiry_date < today, href: '/vendors' });
    if (show.award) for (const a of awards.data ?? []) if (a.start_date)
      out.push({ id: a.id, date: a.start_date, title: `Project start: ${lk.opportunityById[a.opportunity_id ?? '']?.project_name ?? a.po_number ?? ''}`, kind: 'award', color: '#16a34a', href: '/awards' });
    if (show.expected) for (const o of expected.data ?? []) if (o.expected_award_date)
      out.push({ id: o.id, date: o.expected_award_date, title: `Expected award: ${o.project_name}`, kind: 'expected', color: '#8b5cf6', href: `/opportunities/${o.id}` });
    return out.sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''));
  }, [acts.data, tenders.data, vendors.data, awards.data, expected.data, show, lk, now, today]);

  const byDay = useMemo(() => { const m: Record<string, Ev[]> = {}; for (const e of events) (m[e.date] ??= []).push(e); return m; }, [events]);
  const shift = (n: number) => { const d = new Date(Date.UTC(y, m - 1 + n, 1)); setCursor(d.toISOString().slice(0, 7)); };
  const dayEvents = byDay[selected] ?? [];

  return (
    <div>
      <PageHeader title={t('calendar')} subtitle="Meetings, follow-ups, tender deadlines and renewals · Saudi time"
        actions={can('activities', 'write') && <Button variant="red" icon={<Plus className="h-4 w-4" />} onClick={() => setCreating(selected)}>New on {fmtDate(selected)}</Button>} />
      <div className="mb-3 flex flex-wrap gap-2">
        {KINDS.map((k) => (
          <button key={k.key} onClick={() => setShow({ ...show, [k.key]: !show[k.key] })}
            className={clsx('inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition', show[k.key] ? 'border-transparent bg-white shadow-sm dark:bg-navy-800' : 'border-slate-200 text-slate-400 dark:border-navy-700')}>
            <span className="h-2 w-2 rounded-full" style={{ background: show[k.key] ? k.color : '#cbd5e1' }} />{k.label}
          </button>
        ))}
      </div>
      <div className="grid gap-5 xl:grid-cols-[1fr_340px]">
        <Card padded={false}>
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-navy-800">
            <div className="flex items-center gap-1">
              <button className="rounded-lg p-1.5 hover:bg-slate-100 dark:hover:bg-navy-800" onClick={() => shift(-1)}><ChevronLeft className="h-5 w-5 rtl:rotate-180" /></button>
              <button className="rounded-lg p-1.5 hover:bg-slate-100 dark:hover:bg-navy-800" onClick={() => shift(1)}><ChevronRight className="h-5 w-5 rtl:rotate-180" /></button>
              <h2 className="ms-2 text-lg font-semibold">{MONTHS[m - 1]} {y}</h2>
            </div>
            <Button size="sm" variant="secondary" onClick={() => { setCursor(today.slice(0, 7)); setSelected(today); }}>{t('today')}</Button>
          </div>
          <div className="grid grid-cols-7 border-b border-slate-100 text-center text-[11px] font-semibold uppercase text-slate-400 dark:border-navy-800">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <div key={d} className="py-2">{d}</div>)}
          </div>
          <div className="grid grid-cols-7">
            {days.map((d) => {
              const evs = byDay[d] ?? [];
              const inMonth = d.slice(0, 7) === cursor;
              const weekend = [5, 6].includes(new Date(`${d}T12:00:00Z`).getUTCDay());
              return (
                <button key={d} onClick={() => setSelected(d)} onDoubleClick={() => can('activities', 'write') && setCreating(d)}
                  className={clsx('min-h-[64px] border-b border-e border-slate-100 p-1 text-start align-top transition hover:bg-slate-50 dark:border-navy-800 dark:hover:bg-navy-800/50 sm:min-h-[104px] sm:p-1.5',
                    !inMonth && 'bg-slate-50/60 text-slate-300 dark:bg-navy-950/40 dark:text-navy-600', weekend && inMonth && 'bg-slate-50/40 dark:bg-navy-950/20', selected === d && 'ring-2 ring-inset ring-navy-500')}>
                  <div className={clsx('mb-1 flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold', d === today && 'bg-brand-red text-white')}>{Number(d.slice(8))}</div>
                  <div className="hidden space-y-0.5 sm:block">
                    {evs.slice(0, 3).map((e) => (
                      <div key={e.kind + e.id} className={clsx('truncate rounded px-1 py-0.5 text-[10.5px] font-medium', e.late ? 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300' : e.done ? 'text-slate-400 line-through' : 'text-white')}
                        style={!e.late && !e.done ? { background: e.color } : undefined}>{e.time && `${e.time} `}{e.title}</div>
                    ))}
                    {evs.length > 3 && <div className="px-1 text-[10px] text-slate-400">+{evs.length - 3} more</div>}
                  </div>
                  <div className="flex flex-wrap gap-0.5 sm:hidden">{evs.slice(0, 4).map((e) => <span key={e.kind + e.id} className="h-1.5 w-1.5 rounded-full" style={{ background: e.late ? '#dc2626' : e.color }} />)}</div>
                </button>
              );
            })}
          </div>
        </Card>

        <Card title={`${fmtDate(selected)} · ${new Date(`${selected}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' })}`}
          actions={can('activities', 'write') && <Button size="sm" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => setCreating(selected)}>Add</Button>}>
          {dayEvents.length === 0 ? <p className="py-8 text-center text-sm text-slate-400">Nothing scheduled</p> : (
            <ul className="space-y-2">
              {dayEvents.map((e) => {
                const Icon = e.type ? ACTIVITY_ICON[e.type] ?? ACTIVITY_ICON.other : ACTIVITY_ICON.other;
                return (
                  <li key={e.kind + e.id}>
                    <button onClick={() => nav(e.href)} className={clsx('flex w-full items-start gap-3 rounded-lg border-s-4 bg-slate-50 p-2.5 text-start hover:bg-slate-100 dark:bg-navy-800 dark:hover:bg-navy-700', e.late && 'bg-red-50 dark:bg-red-950/40')} style={{ borderColor: e.late ? '#dc2626' : e.color }}>
                      <Icon className="mt-0.5 h-4 w-4 shrink-0" style={{ color: e.late ? '#dc2626' : e.color }} />
                      <div className="min-w-0"><div className={clsx('text-sm font-medium', e.late && 'text-red-700 dark:text-red-300', e.done && 'text-slate-400 line-through')}>{e.title}</div><div className="text-xs text-slate-400">{e.time ?? 'All day'}{e.late ? ' · overdue' : ''}</div></div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
      <ActivityModal open={!!creating} onClose={() => setCreating(null)} defaults={creating ? { due_at: `${creating}T07:00:00.000Z`, type: 'meeting' } : undefined} />
    </div>
  );
}
