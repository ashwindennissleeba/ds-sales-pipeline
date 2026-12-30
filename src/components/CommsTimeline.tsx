import { useQueryClient } from '@tanstack/react-query';
import { ArrowDownLeft, ArrowUpRight, Trash2 } from 'lucide-react';
import { errMsg, useLookups } from '../lib/api';
import { useAuth } from '../lib/auth';
import { label } from '../lib/constants';
import { fmtDateTime } from '../lib/format';
import { supabase } from '../lib/supabase';
import type { Communication } from '../lib/types';
import { ACTIVITY_ICON } from './ActivityList';
import { EmptyState } from './ui';
import { useToast } from './Toast';

export function CommsTimeline({ items }: { items: Communication[] }) {
  const lk = useLookups();
  const { can } = useAuth();
  const qc = useQueryClient();
  const { toast, confirm } = useToast();
  if (!items.length) return <EmptyState title="No communication logged yet" />;
  const remove = async (c: Communication) => {
    if (!(await confirm('Delete this log entry?'))) return;
    const { error } = await supabase.from('communications').delete().eq('id', c.id);
    if (error) return toast(errMsg(error), 'error');
    qc.invalidateQueries({ queryKey: ['communications'] });
  };
  return (
    <ol className="relative ms-3 border-s border-slate-200 dark:border-navy-700">
      {items.map((c) => {
        const Icon = ACTIVITY_ICON[c.channel] ?? ACTIVITY_ICON.other;
        return (
          <li key={c.id} className="group mb-5 ms-5">
            <span className="absolute -start-3.5 flex h-7 w-7 items-center justify-center rounded-full bg-white ring-4 ring-white dark:bg-navy-800 dark:ring-navy-900"><Icon className="h-3.5 w-3.5 text-navy-600 dark:text-slate-200" /></span>
            <div className="flex items-center gap-2 text-xs text-slate-400">
              {c.direction === 'inbound' ? <ArrowDownLeft className="h-3 w-3 text-green-600" /> : <ArrowUpRight className="h-3 w-3 text-navy-500" />}
              <span>{label(c.channel)} · {fmtDateTime(c.occurred_at)}</span>
              {c.contact_id && <span>· {lk.contactById[c.contact_id]?.full_name}</span>}
              {c.created_by && <span>· by {lk.profileById[c.created_by]?.full_name ?? 'user'}</span>}
              {can('clients', 'write') && <button className="ms-auto hidden text-slate-400 hover:text-red-600 group-hover:block" onClick={() => remove(c)}><Trash2 className="h-3.5 w-3.5" /></button>}
            </div>
            {c.subject && <div className="mt-0.5 text-sm font-medium text-navy-900 dark:text-slate-100">{c.subject}</div>}
            {c.summary && <p className="mt-0.5 whitespace-pre-line text-sm text-slate-600 dark:text-slate-300">{c.summary}</p>}
          </li>
        );
      })}
    </ol>
  );
}
