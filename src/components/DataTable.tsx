import { useEffect, useMemo, useState, type ReactNode } from 'react';
import clsx from 'clsx';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight } from 'lucide-react';
import { EmptyState, PageLoader } from './ui';

export interface Column<T> {
  key: string; header: string; render?: (r: T) => ReactNode; sortValue?: (r: T) => string | number | null | undefined;
  className?: string; align?: 'right' | 'center'; mobile?: boolean;
}

export function DataTable<T extends { id: string }>({ rows, columns, loading, onRowClick, selectable, selected, onSelect, rowClass, pageSize = 50, initialSort, empty }: {
  rows: T[]; columns: Column<T>[]; loading?: boolean; onRowClick?: (r: T) => void; selectable?: boolean;
  selected?: Set<string>; onSelect?: (s: Set<string>) => void; rowClass?: (r: T) => string | undefined; pageSize?: number;
  initialSort?: [string, 'asc' | 'desc']; empty?: ReactNode;
}) {
  const [sort, setSort] = useState<[string, 'asc' | 'desc'] | null>(initialSort ?? null);
  const [page, setPage] = useState(0);
  useEffect(() => setPage(0), [rows.length]);

  const sorted = useMemo(() => {
    if (!sort) return rows;
    const col = columns.find((c) => c.key === sort[0]);
    if (!col) return rows;
    const val = col.sortValue ?? ((r: T) => (r as Record<string, unknown>)[col.key] as string | number | null);
    return [...rows].sort((a, b) => {
      const x = val(a), y = val(b);
      if (x === y) return 0; if (x === null || x === undefined || x === '') return 1; if (y === null || y === undefined || y === '') return -1;
      const r = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
      return sort[1] === 'asc' ? r : -r;
    });
  }, [rows, sort, columns]);

  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const view = sorted.slice(page * pageSize, page * pageSize + pageSize);
  const allOnPage = view.length > 0 && view.every((r) => selected?.has(r.id));
  const toggle = (id: string) => { const s = new Set(selected); if (s.has(id)) s.delete(id); else s.add(id); onSelect?.(s); };
  const toggleAll = () => { const s = new Set(selected); view.forEach((r) => (allOnPage ? s.delete(r.id) : s.add(r.id))); onSelect?.(s); };

  if (loading) return <PageLoader />;
  if (!rows.length) return <>{empty ?? <EmptyState />}</>;

  const mobileCols = columns.filter((c) => c.mobile !== false).slice(0, 5);

  return (
    <div>
      {/* Desktop / tablet table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-start text-[11px] uppercase tracking-wide text-slate-500 dark:border-navy-800">
              {selectable && <th className="w-10 px-3 py-2.5"><input type="checkbox" className="accent-navy-900" checked={allOnPage} onChange={toggleAll} /></th>}
              {columns.map((c) => (
                <th key={c.key} className={clsx('cursor-pointer select-none whitespace-nowrap px-3 py-2.5 font-semibold hover:text-navy-800 dark:hover:text-white', c.align === 'right' ? 'text-end' : 'text-start', c.className)}
                  onClick={() => setSort((s) => (s?.[0] === c.key ? (s[1] === 'asc' ? [c.key, 'desc'] : null) : [c.key, 'asc']))}>
                  <span className="inline-flex items-center gap-1">{c.header}{sort?.[0] === c.key && (sort[1] === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {view.map((r) => (
              <tr key={r.id} onClick={() => onRowClick?.(r)}
                className={clsx('border-b border-slate-100 transition dark:border-navy-800/70', onRowClick && 'cursor-pointer hover:bg-slate-50 dark:hover:bg-navy-800/50', selected?.has(r.id) && 'bg-navy-50 dark:bg-navy-800/60', rowClass?.(r))}>
                {selectable && <td className="px-3 py-2.5" onClick={(e) => e.stopPropagation()}><input type="checkbox" className="accent-navy-900" checked={selected?.has(r.id) ?? false} onChange={() => toggle(r.id)} /></td>}
                {columns.map((c) => (
                  <td key={c.key} className={clsx('px-3 py-2.5 align-middle text-slate-700 dark:text-slate-200', c.align === 'right' && 'text-end tabular-nums', c.className)}>
                    {c.render ? c.render(r) : String((r as Record<string, unknown>)[c.key] ?? '—')}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile cards */}
      <div className="space-y-2 md:hidden">
        {view.map((r) => (
          <div key={r.id} onClick={() => onRowClick?.(r)} className={clsx('rounded-lg border border-slate-200 p-3 dark:border-navy-800', selected?.has(r.id) && 'bg-navy-50 dark:bg-navy-800/60', rowClass?.(r))}>
            <div className="flex items-start gap-2">
              {selectable && <input type="checkbox" className="mt-1 accent-navy-900" checked={selected?.has(r.id) ?? false} onClick={(e) => e.stopPropagation()} onChange={() => toggle(r.id)} />}
              <div className="min-w-0 flex-1">
                <div className="font-medium text-navy-900 dark:text-white">{mobileCols[0]?.render ? mobileCols[0].render(r) : String((r as Record<string, unknown>)[mobileCols[0]?.key] ?? '')}</div>
                <div className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                  {mobileCols.slice(1).map((c) => (
                    <div key={c.key} className="min-w-0"><span className="text-slate-400">{c.header}: </span><span className="text-slate-700 dark:text-slate-200">{c.render ? c.render(r) : String((r as Record<string, unknown>)[c.key] ?? '—')}</span></div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {pages > 1 && (
        <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
          <span>{page * pageSize + 1}–{Math.min(sorted.length, (page + 1) * pageSize)} of {sorted.length}</span>
          <div className="flex gap-1">
            <button className="rounded p-1.5 hover:bg-slate-100 disabled:opacity-40 dark:hover:bg-navy-800" disabled={page === 0} onClick={() => setPage(page - 1)}><ChevronLeft className="h-4 w-4 rtl:rotate-180" /></button>
            <button className="rounded p-1.5 hover:bg-slate-100 disabled:opacity-40 dark:hover:bg-navy-800" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}><ChevronRight className="h-4 w-4 rtl:rotate-180" /></button>
          </div>
        </div>
      )}
    </div>
  );
}
