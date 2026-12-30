import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { CheckCircle2, AlertTriangle, Info } from 'lucide-react';
import clsx from 'clsx';
import { Button, Modal } from './ui';

type Kind = 'success' | 'error' | 'info';
interface ToastItem { id: number; kind: Kind; msg: string }
interface Ctx { toast: (msg: string, kind?: Kind) => void; confirm: (msg: string, opts?: { title?: string; danger?: boolean; ok?: string }) => Promise<boolean> }
const C = createContext<Ctx>(null as never);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const [dlg, setDlg] = useState<{ msg: string; title: string; danger: boolean; ok: string } | null>(null);
  const resolver = useRef<(v: boolean) => void>();

  const toast = useCallback((msg: string, kind: Kind = 'success') => {
    const id = Date.now() + Math.random();
    setItems((s) => [...s, { id, kind, msg }]);
    setTimeout(() => setItems((s) => s.filter((x) => x.id !== id)), kind === 'error' ? 7000 : 3500);
  }, []);
  const confirm = useCallback((msg: string, opts?: { title?: string; danger?: boolean; ok?: string }) =>
    new Promise<boolean>((res) => { resolver.current = res; setDlg({ msg, title: opts?.title ?? 'Please confirm', danger: opts?.danger ?? true, ok: opts?.ok ?? 'Confirm' }); }), []);
  const close = (v: boolean) => { resolver.current?.(v); setDlg(null); };

  return (
    <C.Provider value={{ toast, confirm }}>
      {children}
      <div className="pointer-events-none fixed bottom-4 end-4 z-[60] flex flex-col gap-2">
        {items.map((t) => (
          <div key={t.id} className={clsx('pointer-events-auto flex max-w-sm items-start gap-2 rounded-lg px-4 py-3 text-sm text-white shadow-lg',
            t.kind === 'success' && 'bg-navy-900', t.kind === 'error' && 'bg-red-600', t.kind === 'info' && 'bg-slate-700')}>
            {t.kind === 'success' ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-green-400" /> : t.kind === 'error' ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> : <Info className="mt-0.5 h-4 w-4 shrink-0" />}
            <span>{t.msg}</span>
          </div>
        ))}
      </div>
      <Modal open={!!dlg} onClose={() => close(false)} title={dlg?.title ?? ''} size="sm"
        footer={<><Button variant="secondary" onClick={() => close(false)}>Cancel</Button><Button variant={dlg?.danger ? 'danger' : 'primary'} onClick={() => close(true)}>{dlg?.ok}</Button></>}>
        <p className="text-sm text-slate-600 dark:text-slate-300">{dlg?.msg}</p>
      </Modal>
    </C.Provider>
  );
}
export const useToast = () => useContext(C);
