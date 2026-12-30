import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Briefcase, Building2, FileSpreadsheet, Search, User } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useI18n } from '../lib/i18n';
import { Modal, Spinner } from './ui';

interface Hit { kind: 'company' | 'contact' | 'opportunity' | 'tender'; id: string; title: string; subtitle: string }
const ICON = { company: Building2, contact: User, opportunity: Briefcase, tender: FileSpreadsheet };
const ROUTE = { company: '/clients/', contact: '/clients/', opportunity: '/opportunities/', tender: '/tenders/' };

export function GlobalSearch({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useI18n();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<Hit[]>([]);
  const [busy, setBusy] = useState(false);
  const [idx, setIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { if (open) { setQ(''); setHits([]); setTimeout(() => inputRef.current?.focus(), 50); } }, [open]);
  useEffect(() => {
    if (q.trim().length < 2) { setHits([]); return; }
    setBusy(true);
    const h = setTimeout(async () => {
      const { data } = await supabase.rpc('global_search', { q: q.trim() });
      setHits((data ?? []) as Hit[]); setIdx(0); setBusy(false);
    }, 220);
    return () => clearTimeout(h);
  }, [q]);

  const go = (h: Hit) => { onClose(); nav(ROUTE[h.kind] + h.id); };

  return (
    <Modal open={open} onClose={onClose} title={t('search')} size="md">
      <div className="relative">
        <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input ref={inputRef} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('searchPlaceholder')}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setIdx((i) => Math.min(i + 1, hits.length - 1)); }
            if (e.key === 'ArrowUp') { e.preventDefault(); setIdx((i) => Math.max(i - 1, 0)); }
            if (e.key === 'Enter' && hits[idx]) go(hits[idx]);
          }}
          className="w-full rounded-lg border border-slate-200 bg-white py-3 pe-10 ps-10 text-base focus:border-navy-500 focus:outline-none dark:border-navy-700 dark:bg-navy-950" />
        {busy && <Spinner className="absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2" />}
      </div>
      <div className="mt-3 max-h-[55vh] space-y-0.5 overflow-y-auto">
        {hits.map((h, i) => {
          const Icon = ICON[h.kind];
          return (
            <button key={`${h.kind}-${h.id}-${i}`} onClick={() => go(h)} onMouseEnter={() => setIdx(i)}
              className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-start ${i === idx ? 'bg-navy-50 dark:bg-navy-800' : ''}`}>
              <Icon className="h-4 w-4 shrink-0 text-navy-500" />
              <div className="min-w-0 flex-1"><div className="truncate text-sm font-medium">{h.title}</div><div className="truncate text-xs text-slate-400">{h.subtitle}</div></div>
              <span className="text-[10px] uppercase tracking-wide text-slate-400">{h.kind}</span>
            </button>
          );
        })}
        {q.trim().length >= 2 && !busy && hits.length === 0 && <p className="py-8 text-center text-sm text-slate-400">No matches for "{q}"</p>}
      </div>
    </Modal>
  );
}
