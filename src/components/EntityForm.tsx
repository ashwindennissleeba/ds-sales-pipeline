import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import clsx from 'clsx';
import { useLookups } from '../lib/api';
import { label as lbl } from '../lib/constants';
import { useI18n } from '../lib/i18n';
import { DateInput, DateTimeInput } from './DateInput';
import { Button, Field, Input, Modal, Select, Textarea } from './ui';

export type FieldType = 'text' | 'textarea' | 'number' | 'money' | 'percent' | 'date' | 'datetime' | 'select' | 'email' | 'tel' | 'url'
  | 'checkbox' | 'company' | 'contact' | 'opportunity' | 'category' | 'user';

export interface FieldDef {
  name: string; label: string; type?: FieldType; required?: boolean; options?: (string | { value: string; label: string })[];
  span?: 1 | 2; hint?: string; placeholder?: string; hidden?: (v: Record<string, unknown>) => boolean;
  /** For 'contact': restrict to the company chosen in this field */
  dependsOn?: string;
}

type Values = Record<string, unknown>;

export function FormFields({ fields, values, set }: { fields: FieldDef[]; values: Values; set: (k: string, v: unknown) => void }) {
  const lk = useLookups();
  const { pick } = useI18n();
  return (
    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
      {fields.filter((f) => !f.hidden?.(values)).map((f) => {
        const v = values[f.name];
        const str = v === null || v === undefined ? '' : String(v);
        let control: ReactNode;
        switch (f.type ?? 'text') {
          case 'textarea': control = <Textarea value={str} required={f.required} placeholder={f.placeholder} rows={3} onChange={(e) => set(f.name, e.target.value)} />; break;
          case 'number': case 'money': case 'percent':
            control = (
              <div className="relative">
                {f.type === 'money' && <span className="pointer-events-none absolute inset-y-0 start-3 flex items-center text-xs font-medium text-slate-400">SAR</span>}
                <Input type="number" inputMode="decimal" step="any" min={f.type === 'percent' ? 0 : undefined} max={f.type === 'percent' ? 100 : undefined}
                  className={clsx(f.type === 'money' && 'ps-12', f.type === 'percent' && 'pe-8')} value={str} required={f.required}
                  onChange={(e) => set(f.name, e.target.value === '' ? null : Number(e.target.value))} />
                {f.type === 'percent' && <span className="pointer-events-none absolute inset-y-0 end-3 flex items-center text-xs text-slate-400">%</span>}
              </div>); break;
          case 'date': control = <DateInput value={str} required={f.required} onChange={(d) => set(f.name, d || null)} />; break;
          case 'datetime': control = <DateTimeInput value={str} required={f.required} onChange={(d) => set(f.name, d || null)} />; break;
          case 'checkbox': control = <input type="checkbox" className="h-4 w-4 accent-navy-900" checked={Boolean(v)} onChange={(e) => set(f.name, e.target.checked)} />; break;
          case 'select':
            control = (
              <Select value={str} required={f.required} onChange={(e) => set(f.name, e.target.value || null)}>
                <option value="">—</option>
                {(f.options ?? []).map((o) => typeof o === 'string' ? <option key={o} value={o}>{lbl(o)}</option> : <option key={o.value} value={o.value}>{o.label}</option>)}
              </Select>); break;
          case 'company':
            control = (
              <Select value={str} required={f.required} onChange={(e) => set(f.name, e.target.value || null)}>
                <option value="">— Select company —</option>
                {lk.companies.map((c) => <option key={c.id} value={c.id}>{c.name}{c.brand && c.brand !== c.name ? ` (${c.brand})` : ''}</option>)}
              </Select>); break;
          case 'contact': {
            const cid = f.dependsOn ? values[f.dependsOn] : null;
            const list = cid ? lk.contacts.filter((c) => c.company_id === cid) : lk.contacts;
            control = (
              <Select value={str} required={f.required} onChange={(e) => set(f.name, e.target.value || null)}>
                <option value="">— Select contact —</option>
                {list.map((c) => <option key={c.id} value={c.id}>{c.full_name}{c.designation ? ` — ${c.designation}` : ''}</option>)}
              </Select>); break;
          }
          case 'opportunity':
            control = (
              <Select value={str} required={f.required} onChange={(e) => set(f.name, e.target.value || null)}>
                <option value="">— Select opportunity —</option>
                {lk.opportunities.map((o) => <option key={o.id} value={o.id}>{o.ref_no} · {o.project_name}</option>)}
              </Select>); break;
          case 'category':
            control = (
              <Select value={str} required={f.required} onChange={(e) => set(f.name, e.target.value || null)}>
                <option value="">— Select category —</option>
                {lk.categories.map((c) => <option key={c.id} value={c.id}>{pick(c.name, c.name_ar)}</option>)}
              </Select>); break;
          case 'user':
            control = (
              <Select value={str} required={f.required} onChange={(e) => set(f.name, e.target.value || null)}>
                <option value="">— Unassigned —</option>
                {lk.profiles.filter((p) => p.is_active).map((p) => <option key={p.id} value={p.id}>{p.full_name || p.email}</option>)}
              </Select>); break;
          default:
            control = <Input type={f.type === 'email' ? 'email' : f.type === 'tel' ? 'tel' : f.type === 'url' ? 'url' : 'text'} value={str} required={f.required}
              placeholder={f.placeholder ?? (f.type === 'tel' ? '+966 5X XXX XXXX' : f.type === 'url' ? 'https://' : undefined)} onChange={(e) => set(f.name, e.target.value)} />;
        }
        return <Field key={f.name} label={f.label} required={f.required} hint={f.hint} className={clsx(f.span === 2 || f.type === 'textarea' ? 'sm:col-span-2' : '')}>{control}</Field>;
      })}
    </div>
  );
}

/** Modal form for creating or editing a record. */
export function EntityFormModal({ open, onClose, title, fields, initial, onSubmit, saving, extra, onChange, size = 'md' }: {
  open: boolean; onClose: () => void; title: string; fields: FieldDef[]; initial: Values; saving?: boolean;
  onSubmit: (v: Values) => void | Promise<void>; extra?: (v: Values) => ReactNode; onChange?: (k: string, v: unknown, all: Values) => Values | void; size?: 'md' | 'lg';
}) {
  const { t } = useI18n();
  const [values, setValues] = useState<Values>(initial);
  const key = useMemo(() => JSON.stringify(initial), [initial]);
  useEffect(() => { if (open) setValues(initial); }, [open, key]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k: string, v: unknown) => setValues((prev) => { const next = { ...prev, [k]: v }; return (onChange?.(k, v, next) as Values) ?? next; });
  const submit = async (e: FormEvent) => { e.preventDefault(); await onSubmit(values); };
  return (
    <Modal open={open} onClose={onClose} title={title} size={size}
      footer={<><Button variant="secondary" type="button" onClick={onClose}>{t('cancel')}</Button><Button type="submit" form="entity-form" loading={saving}>{t('save')}</Button></>}>
      <form id="entity-form" onSubmit={submit}>
        <FormFields fields={fields} values={values} set={set} />
        {extra?.(values)}
      </form>
    </Modal>
  );
}
