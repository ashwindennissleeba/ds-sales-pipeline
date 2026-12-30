import { useEffect, useRef, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { fmtDate, parseDMY, riyadhHM, riyadhISODate, riyadhToISO } from '../lib/format';
import { inputCls } from './ui';
import clsx from 'clsx';

/** Date field that always displays and accepts DD/MM/YYYY; value is ISO YYYY-MM-DD (or ''). */
export function DateInput({ value, onChange, required, className, placeholder = 'DD/MM/YYYY' }: { value: string | null | undefined; onChange: (iso: string) => void; required?: boolean; className?: string; placeholder?: string }) {
  const [text, setText] = useState(value ? fmtDate(value) : '');
  const [bad, setBad] = useState(false);
  const native = useRef<HTMLInputElement>(null);
  useEffect(() => { setText(value ? fmtDate(value) : ''); setBad(false); }, [value]);

  const commit = (s: string) => {
    if (!s.trim()) { setBad(false); onChange(''); return; }
    const iso = parseDMY(s);
    setBad(!iso);
    if (iso) { onChange(iso); setText(fmtDate(iso)); }
  };
  const autoSlash = (s: string) => {
    const d = s.replace(/[^\d]/g, '').slice(0, 8);
    if (s.includes('/') || d.length <= 2) return s.slice(0, 10);
    return d.length <= 4 ? `${d.slice(0, 2)}/${d.slice(2)}` : `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
  };

  return (
    <div className={clsx('relative', className)}>
      <input className={clsx(inputCls, 'pe-9', bad && 'border-red-400 focus:border-red-500')} inputMode="numeric" placeholder={placeholder}
        value={text} required={required} onChange={(e) => setText(autoSlash(e.target.value))} onBlur={(e) => commit(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commit((e.target as HTMLInputElement).value); } }} />
      <button type="button" tabIndex={-1} className="absolute inset-y-0 end-0 flex w-9 items-center justify-center text-slate-400 hover:text-navy-700"
        onClick={() => { const n = native.current; if (!n) return; try { n.showPicker(); } catch { n.click(); } }} aria-label="Pick date">
        <CalendarDays className="h-4 w-4" />
      </button>
      <input ref={native} type="date" tabIndex={-1} aria-hidden className="pointer-events-none absolute bottom-0 end-0 h-0 w-0 opacity-0"
        value={value ?? ''} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

/** Date + time in Saudi time. Value is a UTC ISO string. */
export function DateTimeInput({ value, onChange, required }: { value: string | null | undefined; onChange: (iso: string) => void; required?: boolean }) {
  const date = value ? riyadhISODate(value) : '';
  const time = value ? riyadhHM(value) : '09:00';
  return (
    <div className="flex gap-2">
      <DateInput className="flex-1" value={date} required={required} onChange={(d) => onChange(d ? riyadhToISO(d, time) : '')} />
      <input type="time" className={clsx(inputCls, 'w-28')} value={time} onChange={(e) => date && onChange(riyadhToISO(date, e.target.value || '09:00'))} />
    </div>
  );
}
