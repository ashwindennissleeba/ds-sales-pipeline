import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, ClipboardPaste, Download, FileUp } from 'lucide-react';
import clsx from 'clsx';
import { downloadTemplate, readSpreadsheet } from '../lib/exporters';
import { errMsg } from '../lib/api';
import { Badge, Button, Modal, Select, Tabs, Textarea } from './ui';
import { useToast } from './Toast';

export interface ImportField { key: string; label: string; required?: boolean; aliases?: string[] }
export interface ImportConfig {
  title: string; fields: ImportField[]; example: (string | number)[];
  /** returns a reason string when a row duplicates an existing record (or an earlier row) */
  duplicateOf: (row: Record<string, string>, earlier: Record<string, string>[]) => string | null;
  insert: (rows: Record<string, string>[]) => Promise<number>;
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Parse text copied from Excel / Google Sheets (tab-separated; quoted cells may contain tabs, newlines and "" escapes). */
export function parsePastedTable(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', inQuotes = false;
  const t = text.replace(/\r\n?/g, '\n');
  const sep = '\t'; // Excel and Google Sheets always copy cells as tab-separated text
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (inQuotes) {
      if (ch === '"' && t[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') inQuotes = false;
      else cell += ch;
    } else if (ch === '"' && cell === '') inQuotes = true;
    else if (ch === sep) { row.push(cell); cell = ''; }
    else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some((c) => c !== ''));
}

export function ImportModal({ open, onClose, config, initialMode = 'file' }: { open: boolean; onClose: () => void; config: ImportConfig; initialMode?: 'file' | 'paste' }) {
  const { toast } = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [raw, setRaw] = useState<Record<string, unknown>[]>([]);
  const [headers, setHeaders] = useState<string[]>([]);
  const [map, setMap] = useState<Record<string, string>>({});
  const [skipDupes, setSkipDupes] = useState(true);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<number | null>(null);
  const [mode, setMode] = useState<'file' | 'paste'>(initialMode);
  const [pasted, setPasted] = useState('');
  const [hasHeader, setHasHeader] = useState(true);
  const [source, setSource] = useState<'file' | 'paste'>('file');
  useEffect(() => { if (open) setMode(initialMode); }, [open, initialMode]);

  const reset = () => { setRaw([]); setHeaders([]); setMap({}); setDone(null); setPasted(''); if (input.current) input.current.value = ''; };
  const close = () => { reset(); onClose(); };

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      const rows = await readSpreadsheet(f);
      if (!rows.length) return toast('The file has no data rows', 'error');
      load(rows, Object.keys(rows[0]), 'file');
    } catch (e) { toast(`Could not read file: ${errMsg(e)}`, 'error'); }
  };

  const autoMap = (hs: string[]) => {
    const auto: Record<string, string> = {};
    for (const fld of config.fields) {
      const cands = [fld.key, fld.label, ...(fld.aliases ?? [])].map(norm);
      const h = hs.find((x) => cands.includes(norm(x))) ?? hs.find((x) => cands.some((c) => norm(x).includes(c) && c.length > 3));
      if (h) auto[fld.key] = h;
    }
    return auto;
  };
  const load = (rows: Record<string, unknown>[], hs: string[], src: 'file' | 'paste', positional = false) => {
    setRaw(rows); setHeaders(hs); setSource(src);
    // No header row: match columns to fields in template order
    setMap(positional ? Object.fromEntries(config.fields.slice(0, hs.length).map((f, i) => [f.key, hs[i]])) : autoMap(hs));
  };

  /** Turn pasted Excel cells into rows. Detects whether the first line is a header row. */
  const applyPasted = (text = pasted) => {
    const table = parsePastedTable(text);
    if (!table.length) return toast('Nothing to import — copy cells in Excel (Ctrl+C) and paste them here', 'error');
    const width = Math.max(...table.map((r) => r.length));
    const first = table[0];
    const looksLikeHeader = Object.keys(autoMap(first.filter(Boolean))).length > 0;
    const header = hasHeader && looksLikeHeader;
    const hs = header
      ? Array.from({ length: width }, (_, i) => first[i] || `Column ${i + 1}`).map((h, i, arr) => (arr.indexOf(h) !== i ? `${h} (${i + 1})` : h))
      : Array.from({ length: width }, (_, i) => `Column ${i + 1}`);
    const body = header ? table.slice(1) : table;
    if (!body.length) return toast('Only a header row was pasted — include the data rows too', 'error');
    load(body.map((r) => Object.fromEntries(hs.map((h, i) => [h, r[i] ?? '']))), hs, 'paste', !header);
    if (hasHeader && !looksLikeHeader) toast('No recognisable headers found — columns were matched in template order. Check the mapping below.', 'info');
  };

  const mapped = useMemo(() => raw.map((r) => Object.fromEntries(config.fields.map((f) => [f.key, map[f.key] ? String(r[map[f.key]] ?? '').trim() : '']))), [raw, map, config.fields]);
  const analysed = useMemo(() => {
    const out: { row: Record<string, string>; dup: string | null; missing: string[] }[] = [];
    const accepted: Record<string, string>[] = [];
    for (const row of mapped) {
      const missing = config.fields.filter((f) => f.required && !row[f.key]).map((f) => f.label);
      const dup = missing.length ? null : config.duplicateOf(row, accepted);
      out.push({ row, dup, missing });
      if (!missing.length && !dup) accepted.push(row);
    }
    return out;
  }, [mapped, config]);
  const toImport = analysed.filter((a) => !a.missing.length && (!skipDupes || !a.dup)).map((a) => a.row);
  const requiredMapped = config.fields.filter((f) => f.required).every((f) => map[f.key]);

  const run = async () => {
    setBusy(true);
    try { const n = await config.insert(toImport); setDone(n); toast(`Imported ${n} records`); }
    catch (e) { toast(errMsg(e), 'error'); }
    finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={close} title={config.title} size="lg"
      footer={done !== null ? <Button onClick={close}>Done</Button> : raw.length ? <>
        <Button variant="secondary" onClick={reset}>{source === 'paste' ? 'Paste different data' : 'Choose another file'}</Button>
        <Button onClick={run} loading={busy} disabled={!requiredMapped || !toImport.length}>Import {toImport.length} rows</Button>
      </> : undefined}>
      {done !== null ? (
        <div className="flex flex-col items-center py-10 text-center"><CheckCircle2 className="h-12 w-12 text-green-500" /><p className="mt-3 text-lg font-semibold">{done} records imported</p></div>
      ) : !raw.length ? (
        <div className="space-y-4">
          <Tabs value={mode} onChange={(k) => setMode(k as 'file' | 'paste')} tabs={[
            { key: 'file', label: <span className="inline-flex items-center gap-1.5"><FileUp className="h-4 w-4" />Upload file</span> },
            { key: 'paste', label: <span className="inline-flex items-center gap-1.5"><ClipboardPaste className="h-4 w-4" />Paste from Excel</span> },
          ]} />
          {mode === 'paste' ? (
            <div className="space-y-3">
              <ol className="list-decimal space-y-0.5 ps-5 text-sm text-slate-600 dark:text-slate-300">
                <li>In Excel or Google Sheets, select the cells — include the header row if you have one.</li>
                <li>Press <kbd className="rounded border px-1 text-xs">Ctrl</kbd>+<kbd className="rounded border px-1 text-xs">C</kbd>, click in the box below and press <kbd className="rounded border px-1 text-xs">Ctrl</kbd>+<kbd className="rounded border px-1 text-xs">V</kbd>.</li>
              </ol>
              <Textarea rows={10} value={pasted} onChange={(e) => setPasted(e.target.value)} autoFocus
                onPaste={(e) => { const text = e.clipboardData.getData('text/plain'); if (text) { e.preventDefault(); setPasted(text); setTimeout(() => applyPasted(text), 0); } }}
                placeholder={`${config.fields.slice(0, 4).map((f) => f.label).join('\t')}\n${config.example.slice(0, 4).join('\t')}`}
                className="font-mono text-xs" spellCheck={false} />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-navy-900" checked={hasHeader} onChange={(e) => setHasHeader(e.target.checked)} />First row contains column headers</label>
                <Button icon={<ClipboardPaste className="h-4 w-4" />} disabled={!pasted.trim()} onClick={() => applyPasted()}>Use pasted data</Button>
              </div>
              <p className="text-xs text-slate-400">Expected columns: {config.fields.map((f) => f.label + (f.required ? ' *' : '')).join(', ')}. Dates as DD/MM/YYYY.</p>
            </div>
          ) : (<>
          <button onClick={() => input.current?.click()} className="flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed border-slate-300 py-12 text-slate-500 hover:border-navy-400 hover:bg-navy-50 dark:border-navy-700 dark:hover:bg-navy-800">
            <FileUp className="h-8 w-8" /><span className="font-medium">Choose an Excel (.xlsx, .xls) or CSV file</span><span className="text-xs">First row must contain column headers. Dates as DD/MM/YYYY.</span>
          </button>
          <input ref={input} type="file" hidden accept=".xlsx,.xls,.csv" onChange={(e) => onFile(e.target.files?.[0])} />
          <Button variant="secondary" icon={<Download className="h-4 w-4" />} onClick={() => downloadTemplate(config.title.replace(/^Import /, '') + ' template', config.fields.map((f) => f.label), config.example)}>Download template</Button>
          </>)}
        </div>
      ) : (
        <div className="space-y-4">
          <div>
            <h4 className="mb-2 text-sm font-semibold">1. Match columns <span className="font-normal text-slate-400">({raw.length} rows {source === 'paste' ? 'pasted' : 'found'})</span></h4>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {config.fields.map((f) => (
                <div key={f.key} className="flex items-center gap-2">
                  <span className="w-40 shrink-0 text-xs font-medium">{f.label}{f.required && <span className="text-brand-red"> *</span>}</span>
                  <Select className="!py-1.5 text-xs" value={map[f.key] ?? ''} onChange={(e) => setMap({ ...map, [f.key]: e.target.value })}>
                    <option value="">— skip —</option>{headers.map((h) => <option key={h}>{h}</option>)}
                  </Select>
                </div>
              ))}
            </div>
          </div>
          <div>
            <div className="mb-2 flex items-center justify-between">
              <h4 className="text-sm font-semibold">2. Review</h4>
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" className="accent-navy-900" checked={skipDupes} onChange={(e) => setSkipDupes(e.target.checked)} />Skip duplicates ({analysed.filter((a) => a.dup).length})</label>
            </div>
            <div className="max-h-72 overflow-auto rounded-lg border border-slate-200 dark:border-navy-800">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-slate-50 dark:bg-navy-800"><tr><th className="px-2 py-1.5 text-start">#</th>{config.fields.filter((f) => map[f.key]).slice(0, 5).map((f) => <th key={f.key} className="px-2 py-1.5 text-start">{f.label}</th>)}<th className="px-2 py-1.5 text-start">Check</th></tr></thead>
                <tbody>
                  {analysed.slice(0, 200).map((a, i) => (
                    <tr key={i} className={clsx('border-t border-slate-100 dark:border-navy-800', (a.dup && skipDupes) || a.missing.length ? 'opacity-50' : '')}>
                      <td className="px-2 py-1">{i + 1}</td>
                      {config.fields.filter((f) => map[f.key]).slice(0, 5).map((f) => <td key={f.key} className="max-w-[160px] truncate px-2 py-1">{a.row[f.key]}</td>)}
                      <td className="px-2 py-1">{a.missing.length ? <Badge className="bg-red-100 text-red-700">Missing {a.missing.join(', ')}</Badge> : a.dup ? <Badge className="bg-amber-100 text-amber-800" >Duplicate: {a.dup}</Badge> : <Badge className="bg-green-100 text-green-800">OK</Badge>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
