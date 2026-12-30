import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { DragDropContext, Draggable, Droppable, type DropResult } from '@hello-pangea/dnd';
import { useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { CalendarClock, Eye, EyeOff, Plus, Search } from 'lucide-react';
import { errMsg, useLookups, useRows } from '../lib/api';
import { useAuth } from '../lib/auth';
import { PRIORITIES, STAGES, STAGE_MAP, WORK_TYPES } from '../lib/constants';
import { fmtCompact, fmtDate, todayISO } from '../lib/format';
import { useI18n } from '../lib/i18n';
import { oppValue, weighted } from '../lib/metrics';
import { supabase } from '../lib/supabase';
import type { Opportunity } from '../lib/types';
import { Button, Field, Input, Modal, PageHeader, PageLoader, PriorityBadge, Select } from '../components/ui';
import { OpportunityModal } from '../components/Forms';
import { useToast } from '../components/Toast';

export default function Pipeline() {
  const { pick, t } = useI18n();
  const { can, viewAll } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const { toast } = useToast();
  const lk = useLookups();
  const { data = [], isLoading } = useRows<Opportunity>('opportunities', { order: ['sort_index'] });
  const [q, setQ] = useState('');
  const [owner, setOwner] = useState('');
  const [cat, setCat] = useState('');
  const [prio, setPrio] = useState('');
  const [work, setWork] = useState('');
  const [showClosed, setShowClosed] = useState(true);
  const [override, setOverride] = useState<Record<string, string>>({});
  const [creating, setCreating] = useState<string | null>(null);
  const [lostFor, setLostFor] = useState<Opportunity | null>(null);
  const [lostReason, setLostReason] = useState('');
  const canWrite = can('opportunities', 'write');
  const today = todayISO();

  const filtered = useMemo(() => data.map((o) => (override[o.id] ? { ...o, stage: override[o.id] } : o)).filter((o) => {
    if (owner && o.owner_id !== owner) return false;
    if (cat && o.category_id !== cat) return false;
    if (prio && o.priority !== prio) return false;
    if (work && o.work_type !== work) return false;
    if (q) {
      const hay = `${o.project_name} ${o.ref_no} ${o.location ?? ''} ${lk.companyById[o.company_id ?? '']?.name ?? ''}`.toLowerCase();
      if (!hay.includes(q.toLowerCase())) return false;
    }
    return true;
  }), [data, override, owner, cat, prio, work, q, lk.companyById]);

  const columns = STAGES.filter((s) => showClosed || s.group === 'open');
  const byStage = useMemo(() => {
    const m: Record<string, Opportunity[]> = {};
    for (const s of STAGES) m[s.key] = [];
    for (const o of filtered) (m[o.stage] ??= []).push(o);
    for (const k in m) m[k].sort((a, b) => a.sort_index - b.sort_index || b.updated_at.localeCompare(a.updated_at));
    return m;
  }, [filtered]);

  const moveTo = async (o: Opportunity, stage: string, index: number, reason?: string) => {
    // New order of the destination column; renumber only the cards whose position changed
    const list = byStage[stage].filter((x) => x.id !== o.id);
    list.splice(Math.min(index, list.length), 0, o);
    setOverride((s) => ({ ...s, [o.id]: stage }));
    const patch: Record<string, unknown> = { stage, sort_index: list.indexOf(o) };
    if (stage !== o.stage) patch.probability = STAGE_MAP[stage].probability;
    if (reason) patch.lost_reason = reason;
    const { error } = await supabase.from('opportunities').update(patch).eq('id', o.id);
    if (error) { toast(errMsg(error), 'error'); setOverride((s) => { const n = { ...s }; delete n[o.id]; return n; }); return; }
    await Promise.all(list.map((x, i) => (x.id !== o.id && x.sort_index !== i ? supabase.from('opportunities').update({ sort_index: i }).eq('id', x.id) : null)).filter(Boolean));
    await qc.invalidateQueries({ queryKey: ['opportunities'] });
    qc.invalidateQueries({ queryKey: ['activities'] }); qc.invalidateQueries({ queryKey: ['awards'] });
    setOverride((s) => { const n = { ...s }; delete n[o.id]; return n; });
    if (stage !== o.stage) toast(`${o.project_name} → ${STAGE_MAP[stage].en}${stage === 'project_awarded' ? ' · award record created' : ''}`);
  };

  const onDragEnd = (r: DropResult) => {
    if (!r.destination || !canWrite) return;
    const o = filtered.find((x) => x.id === r.draggableId); if (!o) return;
    const dest = r.destination.droppableId;
    if (dest === o.stage && r.destination.index === r.source.index) return;
    if (dest === 'lost' && o.stage !== 'lost') { setLostFor({ ...o, sort_index: r.destination.index }); setLostReason(''); return; }
    moveTo(o, dest, r.destination.index);
  };

  if (isLoading) return <PageLoader />;
  const totalOpen = filtered.filter((o) => STAGE_MAP[o.stage]?.group === 'open');

  return (
    <div className="flex h-full flex-col">
      <PageHeader title={t('pipeline')} subtitle={`${totalOpen.length} open · ${fmtCompact(totalOpen.reduce((a, o) => a + oppValue(o), 0))} pipeline · ${fmtCompact(totalOpen.reduce((a, o) => a + weighted(o), 0))} weighted`}
        actions={<>
          <Button variant="secondary" icon={showClosed ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />} onClick={() => setShowClosed(!showClosed)}>{showClosed ? 'Hide closed' : 'Show closed'}</Button>
          {canWrite && <Button variant="red" icon={<Plus className="h-4 w-4" />} onClick={() => setCreating('new_lead')}>New opportunity</Button>}
        </>} />

      <div className="mb-4 grid grid-cols-2 gap-2 md:grid-cols-5">
        <div className="relative col-span-2 md:col-span-1"><Search className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><Input className="ps-9" placeholder={t('search')} value={q} onChange={(e) => setQ(e.target.value)} /></div>
        {viewAll && <Select value={owner} onChange={(e) => setOwner(e.target.value)}><option value="">All owners</option>{lk.profiles.map((p) => <option key={p.id} value={p.id}>{p.full_name || p.email}</option>)}</Select>}
        <Select value={cat} onChange={(e) => setCat(e.target.value)}><option value="">All categories</option>{lk.categories.map((c) => <option key={c.id} value={c.id}>{pick(c.name, c.name_ar)}</option>)}</Select>
        <Select value={prio} onChange={(e) => setPrio(e.target.value)}><option value="">All priorities</option>{PRIORITIES.map((p) => <option key={p.key} value={p.key}>{pick(p.en, p.ar)}</option>)}</Select>
        <Select value={work} onChange={(e) => setWork(e.target.value)}><option value="">All work types</option>{WORK_TYPES.map((w) => <option key={w}>{w}</option>)}</Select>
      </div>

      <DragDropContext onDragEnd={onDragEnd}>
        <div className="kanban-scroll -mx-3 flex flex-1 gap-3 overflow-x-auto px-3 pb-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
          {columns.map((st) => {
            const list = byStage[st.key] ?? [];
            const total = list.reduce((a, o) => a + oppValue(o), 0);
            return (
              <div key={st.key} className="kanban-col flex w-[272px] shrink-0 flex-col rounded-xl bg-slate-100/80 dark:bg-navy-900/60">
                <div className="sticky top-0 rounded-t-xl border-t-[3px] px-3 pb-2 pt-2.5" style={{ borderColor: st.color }}>
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] font-semibold text-navy-900 dark:text-white">{pick(st.en, st.ar)}</span>
                    <span className="rounded-full bg-white px-2 text-[11px] font-semibold text-slate-600 dark:bg-navy-800 dark:text-slate-300">{list.length}</span>
                  </div>
                  <div className="mt-0.5 flex items-center justify-between text-[11px] text-slate-500"><span>{fmtCompact(total)}</span><span>{st.probability}%</span></div>
                </div>
                <Droppable droppableId={st.key}>
                  {(prov, snap) => (
                    <div ref={prov.innerRef} {...prov.droppableProps}
                      className={clsx('min-h-[120px] flex-1 space-y-2 overflow-y-auto px-2 pb-2 transition', snap.isDraggingOver && 'bg-navy-100/60 dark:bg-navy-800/50')} style={{ maxHeight: 'calc(100dvh - 300px)' }}>
                      {list.map((o, i) => (
                        <Draggable key={o.id} draggableId={o.id} index={i} isDragDisabled={!canWrite}>
                          {(p, ds) => {
                            const fuLate = o.next_follow_up && o.next_follow_up < today && st.group === 'open';
                            const company = lk.companyById[o.company_id ?? ''];
                            const ownerP = lk.profileById[o.owner_id ?? ''];
                            return (
                              <div ref={p.innerRef} {...p.draggableProps} {...p.dragHandleProps} onClick={() => nav(`/opportunities/${o.id}`)}
                                className={clsx('cursor-pointer rounded-lg border bg-white p-3 shadow-sm transition hover:shadow-md dark:bg-navy-950',
                                  ds.isDragging ? 'rotate-1 border-navy-400 shadow-xl' : 'border-slate-200 dark:border-navy-800', fuLate && 'border-s-[3px] border-s-red-500')}>
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <div className="line-clamp-2 text-[13px] font-semibold leading-snug text-navy-900 dark:text-slate-100">{o.project_name}</div>
                                    <div className="mt-0.5 truncate text-[11px] text-slate-500">{company?.name ?? '—'}{o.city ? ` · ${o.city}` : ''}</div>
                                  </div>
                                  {ownerP && <span title={ownerP.full_name ?? ''} className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-navy-100 text-[9px] font-bold text-navy-700 dark:bg-navy-800 dark:text-slate-200">{(ownerP.full_name || ownerP.email || '?').split(/\s+/).map((x) => x[0]).slice(0, 2).join('').toUpperCase()}</span>}
                                </div>
                                <div className="mt-2 flex items-center justify-between">
                                  <span className="text-sm font-bold tabular-nums text-navy-800 dark:text-white">{fmtCompact(oppValue(o))}</span>
                                  <PriorityBadge priority={o.priority} />
                                </div>
                                <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-slate-100 dark:bg-navy-800"><div className="h-full rounded-full" style={{ width: `${o.probability}%`, background: st.color }} /></div>
                                <div className="mt-1.5 flex items-center justify-between text-[10.5px] text-slate-400">
                                  <span>{o.ref_no}</span>
                                  {o.next_follow_up && <span className={clsx('inline-flex items-center gap-0.5', fuLate && 'font-semibold text-red-600')}><CalendarClock className="h-3 w-3" />{fmtDate(o.next_follow_up)}</span>}
                                </div>
                              </div>
                            );
                          }}
                        </Draggable>
                      ))}
                      {prov.placeholder}
                      {canWrite && <button onClick={() => setCreating(st.key)} className="flex w-full items-center justify-center gap-1 rounded-lg py-1.5 text-xs text-slate-400 hover:bg-white hover:text-navy-700 dark:hover:bg-navy-800"><Plus className="h-3.5 w-3.5" />Add</button>}
                    </div>
                  )}
                </Droppable>
              </div>
            );
          })}
        </div>
      </DragDropContext>

      <OpportunityModal open={!!creating} onClose={() => setCreating(null)} defaults={creating ? { stage: creating, probability: STAGE_MAP[creating].probability } : undefined} />
      <Modal open={!!lostFor} onClose={() => setLostFor(null)} title="Mark as lost" size="sm"
        footer={<><Button variant="secondary" onClick={() => setLostFor(null)}>Cancel</Button><Button variant="danger" onClick={() => { if (lostFor) moveTo(lostFor, 'lost', lostFor.sort_index, lostReason || undefined); setLostFor(null); }}>Mark lost</Button></>}>
        <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">{lostFor?.project_name}</p>
        <Field label="Lost reason"><Select value={lostReason} onChange={(e) => setLostReason(e.target.value)}>
          <option value="">— Select —</option>{['Price too high', 'Lost to competitor', 'Project cancelled', 'Project postponed', 'Scope changed', 'Not prequalified', 'Client went in-house', 'No response', 'Other'].map((r) => <option key={r}>{r}</option>)}
        </Select></Field>
      </Modal>
    </div>
  );
}
