import { useRef, useState } from 'react';
import { Download, FileText, Paperclip, Trash2, Upload } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { errMsg, useRows } from '../lib/api';
import { useAuth } from '../lib/auth';
import { DOC_TYPES } from '../lib/constants';
import { fmtBytes, fmtDate } from '../lib/format';
import { DOCS_BUCKET, supabase } from '../lib/supabase';
import type { DocumentRow } from '../lib/types';
import { useToast } from './Toast';
import { Badge, Button, Card, EmptyState, Select } from './ui';
import { DateInput } from './DateInput';

/** Secure document storage: files go to a private bucket; downloads use short-lived signed URLs. */
export function Documents({ entityType, entityId, defaultType = 'Other', title = 'Documents & attachments', types = DOC_TYPES, withExpiry }: {
  entityType: string; entityId: string; defaultType?: string; title?: string; types?: string[]; withExpiry?: boolean;
}) {
  const { data = [], isLoading } = useRows<DocumentRow>('documents', { filters: [{ col: 'entity_type', val: entityType }, { col: 'entity_id', val: entityId }], order: ['created_at', false] });
  const { session } = useAuth();
  const { toast, confirm } = useToast();
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [docType, setDocType] = useState(defaultType);
  const [expiry, setExpiry] = useState('');
  const [busy, setBusy] = useState(false);

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      for (const f of Array.from(files)) {
        const path = `${entityType}/${entityId}/${crypto.randomUUID()}-${f.name.replace(/[^\w.\-]+/g, '_')}`;
        const { error: e1 } = await supabase.storage.from(DOCS_BUCKET).upload(path, f, { contentType: f.type || undefined });
        if (e1) throw e1;
        const { error: e2 } = await supabase.from('documents').insert({
          entity_type: entityType, entity_id: entityId, doc_type: docType, file_name: f.name, storage_path: path,
          size_bytes: f.size, mime_type: f.type, expiry_date: expiry || null, uploaded_by: session?.user.id,
        });
        if (e2) { await supabase.storage.from(DOCS_BUCKET).remove([path]); throw e2; }
      }
      toast(`${files.length} file${files.length > 1 ? 's' : ''} uploaded`);
      qc.invalidateQueries({ queryKey: ['documents'] });
    } catch (e) { toast(errMsg(e), 'error'); }
    finally { setBusy(false); if (input.current) input.current.value = ''; }
  };

  const open = async (d: DocumentRow) => {
    const { data: s, error } = await supabase.storage.from(DOCS_BUCKET).createSignedUrl(d.storage_path, 300, { download: d.file_name });
    if (error) return toast(errMsg(error), 'error');
    window.open(s.signedUrl, '_blank');
  };
  const remove = async (d: DocumentRow) => {
    if (!(await confirm(`Delete "${d.file_name}"? This cannot be undone.`))) return;
    const { error } = await supabase.from('documents').delete().eq('id', d.id);
    if (error) return toast(errMsg(error), 'error');
    await supabase.storage.from(DOCS_BUCKET).remove([d.storage_path]);
    qc.invalidateQueries({ queryKey: ['documents'] });
    toast('Document deleted');
  };

  return (
    <Card title={<span className="inline-flex items-center gap-1.5"><Paperclip className="h-4 w-4" />{title} <span className="text-slate-400">({data.length})</span></span>}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Select className="!w-36 !py-1.5 text-xs" value={docType} onChange={(e) => setDocType(e.target.value)}>{types.map((t) => <option key={t}>{t}</option>)}</Select>
          {withExpiry && <DateInput className="w-36" value={expiry} onChange={setExpiry} placeholder="Expiry DD/MM/YYYY" />}
          <Button size="sm" icon={<Upload className="h-3.5 w-3.5" />} loading={busy} onClick={() => input.current?.click()}>Upload</Button>
          <input ref={input} type="file" multiple hidden onChange={(e) => upload(e.target.files)} />
        </div>
      }>
      {isLoading ? null : data.length === 0 ? <EmptyState title="No documents uploaded" icon={<FileText className="h-8 w-8 text-slate-300" />} /> : (
        <ul className="divide-y divide-slate-100 dark:divide-navy-800">
          {data.map((d) => (
            <li key={d.id} className="flex items-center gap-3 py-2">
              <FileText className="h-5 w-5 shrink-0 text-navy-400" />
              <div className="min-w-0 flex-1">
                <button className="block max-w-full truncate text-start text-sm font-medium text-navy-800 hover:underline dark:text-slate-100" onClick={() => open(d)}>{d.file_name}</button>
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                  <Badge className="bg-navy-50 text-navy-700 dark:bg-navy-800 dark:text-slate-200">{d.doc_type}</Badge>
                  <span>{fmtBytes(d.size_bytes)}</span><span>{fmtDate(d.created_at)}</span>
                  {d.expiry_date && <span className={d.expiry_date < new Date().toISOString().slice(0, 10) ? 'font-semibold text-red-600' : ''}>Expires {fmtDate(d.expiry_date)}</span>}
                </div>
              </div>
              <button className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-navy-700 dark:hover:bg-navy-800" title="Download" onClick={() => open(d)}><Download className="h-4 w-4" /></button>
              <button className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950" title="Delete" onClick={() => remove(d)}><Trash2 className="h-4 w-4" /></button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
