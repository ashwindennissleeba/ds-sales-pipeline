import { useState } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { useQueryClient } from '@tanstack/react-query';
import { Building2, CalendarCheck, Check, Clock, FileSpreadsheet, Mail, MapPin, MessageCircle, Pencil, Phone, RefreshCw, Trash2, Users, Zap } from 'lucide-react';
import { errMsg, useLookups } from '../lib/api';
import { useAuth } from '../lib/auth';
import { ACTIVITY_TYPES } from '../lib/constants';
import { fmtDateTime, mailHref, telHref, waHref } from '../lib/format';
import { useI18n } from '../lib/i18n';
import { supabase } from '../lib/supabase';
import type { Activity } from '../lib/types';
import { ActivityModal } from './Forms';
import { Badge, Button, EmptyState, Modal, Textarea } from './ui';
import { useToast } from './Toast';

export const ACTIVITY_ICON: Record<string, typeof Phone> = {
  call: Phone, meeting: Users, email: Mail, whatsapp: MessageCircle, site_visit: MapPin, tender_submission: FileSpreadsheet,
  follow_up: CalendarCheck, renewal: RefreshCw, other: Zap,
};

export function ActivityList({ items, showLinks = true, compact }: { items: Activity[]; showLinks?: boolean; compact?: boolean }) {
  const { pick } = useI18n();
  const { can } = useAuth();
  const lk = useLookups();
  const qc = useQueryClient();
  const { toast, confirm } = useToast();
  const [editing, setEditing] = useState<Activity | null>(null);
  const [completing, setCompleting] = useState<Activity | null>(null);
  const [outcome, setOutcome] = useState('');
  const now = Date.now();

  const patch = async (a: Activity, p: Partial<Activity>, msg: string) => {
    const { error } = await supabase.from('activities').update(p).eq('id', a.id);
    if (error) return toast(errMsg(error), 'error');
    toast(msg); qc.invalidateQueries({ queryKey: ['activities'] });
  };
  const complete = async () => {
    if (!completing) return;
    await patch(completing, { status: 'done', completed_at: new Date().toISOString(), outcome: outcome || null }, 'Marked as done');
    // Log to communication history for client-facing activity types
    if (completing.company_id && ['call', 'meeting', 'email', 'whatsapp', 'site_visit'].includes(completing.type)) {
      await supabase.from('communications').insert({ company_id: completing.company_id, contact_id: completing.contact_id, opportunity_id: completing.opportunity_id,
        channel: completing.type, direction: 'outbound', subject: completing.title, summary: outcome || completing.description, occurred_at: new Date().toISOString() });
      qc.invalidateQueries({ queryKey: ['communications'] });
    }
    setCompleting(null); setOutcome('');
  };
  const snooze = (a: Activity) => patch(a, { due_at: new Date(Math.max(new Date(a.due_at).getTime(), now) + 86400000).toISOString() }, 'Snoozed by 1 day');
  const remove = async (a: Activity) => {
    if (!(await confirm(`Delete "${a.title}"?`))) return;
    const { error } = await supabase.from('activities').delete().eq('id', a.id);
    if (error) return toast(errMsg(error), 'error');
    qc.invalidateQueries({ queryKey: ['activities'] }); toast('Deleted');
  };

  if (!items.length) return <EmptyState title="No follow-ups" />;
  return (
    <>
      <ul className="divide-y divide-slate-100 dark:divide-navy-800">
        {items.map((a) => {
          const Icon = ACTIVITY_ICON[a.type] ?? Zap;
          const late = a.status === 'pending' && new Date(a.due_at).getTime() < now;
          const done = a.status === 'done';
          const contact = lk.contactById[a.contact_id ?? ''];
          const company = lk.companyById[a.company_id ?? ''];
          const opp = lk.opportunityById[a.opportunity_id ?? ''];
          const type = ACTIVITY_TYPES.find((x) => x.key === a.type);
          return (
            <li key={a.id} className={clsx('flex items-start gap-3 px-1 py-2.5', late && 'overdue-row rounded-lg px-2')}>
              <div className={clsx('mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full', late ? 'bg-red-100 text-red-600 dark:bg-red-900 dark:text-red-200' : done ? 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-200' : 'bg-navy-50 text-navy-600 dark:bg-navy-800 dark:text-slate-200')}>
                <Icon className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className={clsx('text-sm font-medium', late ? 'text-red-700 dark:text-red-300' : done ? 'text-slate-400 line-through' : 'text-navy-900 dark:text-slate-100')}>{a.title}</div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                  <span className={clsx('inline-flex items-center gap-1', late && 'font-semibold text-red-600')}><Clock className="h-3 w-3" />{late && 'Overdue · '}{fmtDateTime(a.due_at)}</span>
                  <Badge className="bg-slate-100 text-slate-600 dark:bg-navy-800 dark:text-slate-300">{type ? pick(type.en, type.ar) : a.type}</Badge>
                  {a.auto_generated && <Badge className="bg-indigo-50 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-300">auto</Badge>}
                  {showLinks && company && <Link to={`/clients/${company.id}`} className="inline-flex items-center gap-0.5 hover:underline"><Building2 className="h-3 w-3" />{company.name}</Link>}
                  {showLinks && opp && <Link to={`/opportunities/${opp.id}`} className="hover:underline">{opp.ref_no}</Link>}
                  {contact && <span>{contact.full_name}</span>}
                  {!compact && a.location && <span className="inline-flex items-center gap-0.5"><MapPin className="h-3 w-3" />{a.location}</span>}
                </div>
                {!compact && a.description && <p className="mt-1 text-xs text-slate-500">{a.description}</p>}
                {done && a.outcome && <p className="mt-1 text-xs text-green-700 dark:text-green-400">Outcome: {a.outcome}</p>}
              </div>
              <div className="flex shrink-0 items-center gap-0.5">
                {a.status === 'pending' && contact && a.type === 'call' && contact.mobile && <a href={telHref(contact.mobile)} className="rounded p-1.5 text-sky-600 hover:bg-sky-50" title="Call"><Phone className="h-4 w-4" /></a>}
                {a.status === 'pending' && contact && a.type === 'whatsapp' && (contact.whatsapp || contact.mobile) && <a href={waHref((contact.whatsapp || contact.mobile)!)} target="_blank" rel="noreferrer" className="rounded p-1.5 text-green-600 hover:bg-green-50" title="WhatsApp"><MessageCircle className="h-4 w-4" /></a>}
                {a.status === 'pending' && contact && a.type === 'email' && contact.email && <a href={mailHref(contact.email, a.title)} className="rounded p-1.5 text-brand-red hover:bg-red-50" title="Email"><Mail className="h-4 w-4" /></a>}
                {can('activities', 'write') && a.status === 'pending' && <>
                  <button className="rounded p-1.5 text-green-600 hover:bg-green-50 dark:hover:bg-green-950" title="Mark done" onClick={() => { setCompleting(a); setOutcome(''); }}><Check className="h-4 w-4" /></button>
                  <button className="hidden rounded p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-navy-800 sm:block" title="Snooze 1 day" onClick={() => snooze(a)}><RefreshCw className="h-4 w-4" /></button>
                </>}
                {can('activities', 'write') && <button className="rounded p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-navy-800" title="Edit" onClick={() => setEditing(a)}><Pencil className="h-4 w-4" /></button>}
                {can('activities', 'delete') && <button className="hidden rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950 sm:block" title="Delete" onClick={() => remove(a)}><Trash2 className="h-4 w-4" /></button>}
              </div>
            </li>
          );
        })}
      </ul>
      <ActivityModal open={!!editing} onClose={() => setEditing(null)} record={editing} />
      <Modal open={!!completing} onClose={() => setCompleting(null)} title="Complete follow-up" size="sm"
        footer={<><Button variant="secondary" onClick={() => setCompleting(null)}>Cancel</Button><Button onClick={complete}>Mark done</Button></>}>
        <p className="mb-2 text-sm font-medium">{completing?.title}</p>
        <Textarea placeholder="Outcome / notes (saved to communication history)" value={outcome} onChange={(e) => setOutcome(e.target.value)} />
      </Modal>
    </>
  );
}
