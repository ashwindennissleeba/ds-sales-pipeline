import { useMemo, useState } from 'react';
import { Download, Plus, Search } from 'lucide-react';
import { useLookups, useRows } from '../lib/api';
import { useAuth } from '../lib/auth';
import { ACTIVITY_TYPES, label } from '../lib/constants';
import { exportXLSX, tableSheet } from '../lib/exporters';
import { fmtDateTime } from '../lib/format';
import { useI18n } from '../lib/i18n';
import type { Activity } from '../lib/types';
import { Button, Card, Input, PageHeader, PageLoader, Select, Tabs } from '../components/ui';
import { ActivityList } from '../components/ActivityList';
import { ActivityModal } from '../components/Forms';

export default function FollowUps() {
  const { t, pick } = useI18n();
  const { can, viewAll, session } = useAuth();
  const lk = useLookups();
  const [tab, setTab] = useState('overdue');
  const [type, setType] = useState('');
  const [owner, setOwner] = useState(viewAll ? '' : session?.user.id ?? '');
  const [q, setQ] = useState('');
  const [creating, setCreating] = useState(false);
  const pendingQ = useRows<Activity>('activities', { filters: [{ col: 'status', val: 'pending' }], order: ['due_at'] });
  const doneQ = useRows<Activity>('activities', { filters: [{ col: 'status', val: 'done' }], order: ['completed_at', false], limit: 500, enabled: tab === 'done' });

  const now = Date.now();
  const endToday = useMemo(() => { const d = new Date(); d.setUTCHours(20, 59, 59, 999); if (d.getTime() < now) d.setUTCDate(d.getUTCDate() + 1); return d.getTime(); }, [now]);
  const in7 = endToday + 7 * 86400000;

  const filt = (list: Activity[]) => list.filter((a) => (!type || a.type === type) && (!owner || a.owner_id === owner)
    && (!q || `${a.title} ${a.description ?? ''} ${lk.companyById[a.company_id ?? '']?.name ?? ''}`.toLowerCase().includes(q.toLowerCase())));
  const pending = filt(pendingQ.data ?? []);
  const groups: Record<string, Activity[]> = {
    overdue: pending.filter((a) => new Date(a.due_at).getTime() < now),
    today: pending.filter((a) => { const x = new Date(a.due_at).getTime(); return x >= now && x <= endToday; }),
    week: pending.filter((a) => { const x = new Date(a.due_at).getTime(); return x > endToday && x <= in7; }),
    later: pending.filter((a) => new Date(a.due_at).getTime() > in7),
    done: filt(doneQ.data ?? []),
  };

  const exportAll = () => exportXLSX('Follow-ups', [tableSheet('Follow-ups', pending, [
    { header: 'Due (Riyadh)', value: (a) => fmtDateTime(a.due_at), width: 18 }, { header: 'Overdue', value: (a) => (new Date(a.due_at).getTime() < now ? 'YES' : '') },
    { header: 'Type', value: (a) => label(a.type) }, { header: 'Title', value: (a) => a.title, width: 40 }, { header: 'Client', value: (a) => lk.companyById[a.company_id ?? '']?.name, width: 28 },
    { header: 'Contact', value: (a) => lk.contactById[a.contact_id ?? '']?.full_name }, { header: 'Opportunity', value: (a) => lk.opportunityById[a.opportunity_id ?? '']?.project_name, width: 30 },
    { header: 'Owner', value: (a) => lk.profileById[a.owner_id ?? '']?.full_name }, { header: 'Details', value: (a) => a.description, width: 40 },
  ])]);

  return (
    <div>
      <PageHeader title={t('followUps')} subtitle={<span><span className={groups.overdue.length ? 'font-semibold text-red-600' : ''}>{groups.overdue.length} overdue</span> · {groups.today.length} today · {groups.week.length} in the next 7 days</span>}
        actions={<>
          <Button variant="secondary" icon={<Download className="h-4 w-4" />} onClick={exportAll}>Excel</Button>
          {can('activities', 'write') && <Button variant="red" icon={<Plus className="h-4 w-4" />} onClick={() => setCreating(true)}>New follow-up</Button>}
        </>} />
      <div className="mb-3 flex flex-wrap gap-2">
        <div className="relative min-w-[200px] flex-1"><Search className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><Input className="ps-9" placeholder={t('search')} value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <Select className="!w-44" value={type} onChange={(e) => setType(e.target.value)}><option value="">All types</option>{ACTIVITY_TYPES.map((a) => <option key={a.key} value={a.key}>{pick(a.en, a.ar)}</option>)}</Select>
        {viewAll && <Select className="!w-44" value={owner} onChange={(e) => setOwner(e.target.value)}><option value="">Everyone</option>{lk.profiles.map((p) => <option key={p.id} value={p.id}>{p.full_name || p.email}</option>)}</Select>}
      </div>
      <Tabs value={tab} onChange={setTab} tabs={[
        { key: 'overdue', label: <span className={groups.overdue.length ? 'text-red-600' : ''}>{t('overdue')} ({groups.overdue.length})</span> },
        { key: 'today', label: `${t('today')} (${groups.today.length})` },
        { key: 'week', label: `Next 7 days (${groups.week.length})` },
        { key: 'later', label: `Later (${groups.later.length})` },
        { key: 'done', label: t('completed') },
      ]} />
      <Card>{pendingQ.isLoading ? <PageLoader /> : <ActivityList items={groups[tab]} />}</Card>
      <ActivityModal open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}
