import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Database, Download, HardDriveDownload, Plus, Save, Trash2, UploadCloud } from 'lucide-react';
import { errMsg, fetchAll, useLookups, useRows } from '../lib/api';
import { useAuth } from '../lib/auth';
import { label } from '../lib/constants';
import { fmtBytes, fmtDateTime } from '../lib/format';
import { useI18n } from '../lib/i18n';
import { supabase } from '../lib/supabase';
import { useTheme } from '../lib/theme';
import type { AuditRow, Category, Role } from '../lib/types';
import { Badge, Button, Card, Field, Input, PageHeader, Select, Tabs } from '../components/ui';
import { useToast } from '../components/Toast';

const MODULES = ['dashboard', 'clients', 'opportunities', 'tenders', 'activities', 'vendors', 'awards', 'forecast', 'reports', 'ai', 'settings', 'users', 'audit'];
const ACTIONS = ['read', 'write', 'delete'];
const BACKUP_TABLES = ['categories', 'companies', 'contacts', 'communications', 'opportunities', 'stage_history', 'tenders', 'quotation_revisions', 'activities', 'vendor_registrations', 'awards', 'documents', 'targets', 'ai_drafts', 'profiles', 'roles'];

export default function SettingsPage() {
  const { t } = useI18n();
  const { can } = useAuth();
  const [tab, setTab] = useState('profile');
  const tabs = [
    { key: 'profile', label: 'My profile' },
    ...(can('users') ? [{ key: 'users', label: 'Users' }] : []),
    ...(can('users', 'write') ? [{ key: 'roles', label: 'Roles & permissions' }] : []),
    { key: 'categories', label: 'Industry categories' },
    { key: 'data', label: 'Data & backups' },
    ...(can('audit') ? [{ key: 'audit', label: 'Activity history' }] : []),
  ];
  return (
    <div>
      <PageHeader title={t('settings')} subtitle="Dennis Sleeba Sales Pipeline · SAR · Asia/Riyadh (UTC+3) · DD/MM/YYYY" />
      <Tabs value={tab} onChange={setTab} tabs={tabs} />
      {tab === 'profile' && <ProfileTab />}
      {tab === 'users' && <UsersTab />}
      {tab === 'roles' && <RolesTab />}
      {tab === 'categories' && <CategoriesTab />}
      {tab === 'data' && <DataTab />}
      {tab === 'audit' && <AuditTab />}
    </div>
  );
}

function ProfileTab() {
  const { profile, refreshProfile, session } = useAuth();
  const { setLang } = useI18n();
  const { setTheme } = useTheme();
  const { toast } = useToast();
  const [f, setF] = useState({ full_name: '', phone: '', designation: '', language: 'en', theme: 'light' });
  const [pw, setPw] = useState('');
  useEffect(() => { if (profile) setF({ full_name: profile.full_name ?? '', phone: profile.phone ?? '', designation: profile.designation ?? '', language: profile.language, theme: profile.theme }); }, [profile]);
  const save = async () => {
    const { error } = await supabase.from('profiles').update(f).eq('id', session!.user.id);
    if (error) return toast(errMsg(error), 'error');
    setLang(f.language as 'en' | 'ar'); setTheme(f.theme as 'light' | 'dark'); await refreshProfile(); toast('Profile saved');
  };
  const changePw = async () => {
    if (pw.length < 8) return toast('Password must be at least 8 characters', 'error');
    const { error } = await supabase.auth.updateUser({ password: pw });
    if (error) return toast(errMsg(error), 'error');
    setPw(''); toast('Password updated');
  };
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card title="Profile">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Full name"><Input value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} /></Field>
          <Field label="Designation"><Input value={f.designation} onChange={(e) => setF({ ...f, designation: e.target.value })} /></Field>
          <Field label="Mobile"><Input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="+966 5X XXX XXXX" /></Field>
          <Field label="Email"><Input value={profile?.email ?? ''} disabled /></Field>
          <Field label="Language"><Select value={f.language} onChange={(e) => setF({ ...f, language: e.target.value })}><option value="en">English</option><option value="ar">العربية</option></Select></Field>
          <Field label="Theme"><Select value={f.theme} onChange={(e) => setF({ ...f, theme: e.target.value })}><option value="light">Light</option><option value="dark">Dark</option></Select></Field>
        </div>
        <div className="mt-4 flex items-center justify-between"><span className="text-xs text-slate-400">Role: <Badge className="bg-navy-50 text-navy-700 dark:bg-navy-800 dark:text-slate-200">{profile?.role}</Badge></span><Button icon={<Save className="h-4 w-4" />} onClick={save}>Save</Button></div>
      </Card>
      <Card title="Security">
        <Field label="New password"><Input type="password" value={pw} onChange={(e) => setPw(e.target.value)} minLength={8} autoComplete="new-password" /></Field>
        <div className="mt-4 flex justify-end"><Button onClick={changePw}>Update password</Button></div>
        <p className="mt-4 text-xs text-slate-400">Sessions are secured by Supabase Auth (JWT). Every record is protected by row-level security in the database — permissions are enforced on the server, not just in the app.</p>
      </Card>
    </div>
  );
}

function UsersTab() {
  const { can, session } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const lk = useLookups();
  const roles = useRows<Role>('roles', { order: ['name'] });
  const update = async (id: string, patch: Record<string, unknown>) => {
    const { error } = await supabase.from('profiles').update(patch).eq('id', id);
    if (error) return toast(errMsg(error), 'error');
    toast('User updated'); qc.invalidateQueries({ queryKey: ['profiles'] });
  };
  return (
    <Card title={`Team (${lk.profiles.length})`}>
      <p className="mb-4 rounded-lg bg-navy-50 p-3 text-sm text-navy-800 dark:bg-navy-800 dark:text-slate-200">To add a team member, share the app link and ask them to create an account. New accounts start with the <b>Business Development Executive</b> role — change it here. To stop public sign-ups, turn off “Allow new users to sign up” in Supabase → Authentication → Providers and invite users from the Supabase dashboard instead.</p>
      <div className="overflow-x-auto"><table className="w-full text-sm">
        <thead><tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500 dark:border-navy-800">{['Name', 'Email', 'Role', 'Active', 'Joined'].map((h) => <th key={h} className="px-3 py-2 text-start">{h}</th>)}</tr></thead>
        <tbody>{lk.profiles.map((p) => (
          <tr key={p.id} className="border-b border-slate-100 dark:border-navy-800">
            <td className="px-3 py-2 font-medium">{p.full_name}{p.id === session?.user.id && <span className="ms-1 text-xs text-slate-400">(you)</span>}</td>
            <td className="px-3 py-2 text-slate-500">{p.email}</td>
            <td className="px-3 py-2"><Select className="!w-56 !py-1" disabled={!can('users', 'write') || p.id === session?.user.id} value={p.role} onChange={(e) => update(p.id, { role: e.target.value })}>{(roles.data ?? []).map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}</Select></td>
            <td className="px-3 py-2"><input type="checkbox" className="h-4 w-4 accent-navy-900" disabled={!can('users', 'write') || p.id === session?.user.id} checked={p.is_active} onChange={(e) => update(p.id, { is_active: e.target.checked })} /></td>
            <td className="px-3 py-2 text-slate-500">{fmtDateTime(p.created_at)}</td>
          </tr>
        ))}</tbody>
      </table></div>
    </Card>
  );
}

function RolesTab() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const { refreshProfile } = useAuth();
  const roles = useRows<Role>('roles', { order: ['created_at'] });
  const [edits, setEdits] = useState<Record<string, Record<string, unknown>>>({});
  const [newKey, setNewKey] = useState('');
  useEffect(() => setEdits(Object.fromEntries((roles.data ?? []).map((r) => [r.key, JSON.parse(JSON.stringify(r.permissions))]))), [roles.data]);
  const toggle = (role: string, mod: string, act: string) => setEdits((e) => {
    const p = { ...e[role] }; const list = new Set<string>((p[mod] as string[]) ?? []);
    if (list.has(act)) list.delete(act); else { list.add(act); if (act !== 'read') list.add('read'); }
    p[mod] = [...list]; return { ...e, [role]: p };
  });
  const save = async (key: string) => {
    const { error } = await supabase.from('roles').update({ permissions: edits[key] }).eq('key', key);
    if (error) return toast(errMsg(error), 'error');
    toast('Permissions saved'); qc.invalidateQueries({ queryKey: ['roles'] }); refreshProfile();
  };
  const add = async () => {
    const key = newKey.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_'); if (!key) return;
    const { error } = await supabase.from('roles').insert({ key, name: newKey.trim(), permissions: { dashboard: ['read'] } });
    if (error) return toast(errMsg(error), 'error');
    setNewKey(''); qc.invalidateQueries({ queryKey: ['roles'] });
  };
  const remove = async (r: Role) => {
    const { error } = await supabase.from('roles').delete().eq('key', r.key);
    if (error) return toast('Reassign users before deleting this role', 'error');
    qc.invalidateQueries({ queryKey: ['roles'] });
  };
  return (
    <div className="space-y-5">
      <Card><div className="flex gap-2"><Input placeholder="New role name, e.g. Estimator" value={newKey} onChange={(e) => setNewKey(e.target.value)} /><Button icon={<Plus className="h-4 w-4" />} onClick={add}>Add role</Button></div></Card>
      {(roles.data ?? []).map((r) => (
        <Card key={r.key} title={<span>{r.name} <span className="font-normal text-slate-400">· {r.description}</span></span>}
          actions={<>{!r.is_system && <Button size="sm" variant="ghost" icon={<Trash2 className="h-3.5 w-3.5 text-red-600" />} onClick={() => remove(r)} />}<Button size="sm" icon={<Save className="h-3.5 w-3.5" />} disabled={r.key === 'admin'} onClick={() => save(r.key)}>Save</Button></>}>
          <label className="mb-3 flex items-center gap-2 text-sm"><input type="checkbox" className="accent-navy-900" disabled={r.key === 'admin'} checked={Boolean(edits[r.key]?.view_all)} onChange={(e) => setEdits({ ...edits, [r.key]: { ...edits[r.key], view_all: e.target.checked } })} /><b>See all team records</b> <span className="text-slate-400">(otherwise only records they own)</span></label>
          <div className="overflow-x-auto"><table className="text-xs">
            <thead><tr><th className="pe-4 text-start" />{MODULES.map((m) => <th key={m} className="px-2 py-1 font-semibold capitalize">{m}</th>)}</tr></thead>
            <tbody>{ACTIONS.map((a) => (
              <tr key={a}><td className="pe-4 py-1 font-medium capitalize">{a}</td>
                {MODULES.map((m) => <td key={m} className="px-2 py-1 text-center"><input type="checkbox" className="accent-navy-900" disabled={r.key === 'admin'} checked={((edits[r.key]?.[m] as string[]) ?? []).includes(a)} onChange={() => toggle(r.key, m, a)} /></td>)}
              </tr>
            ))}</tbody>
          </table></div>
        </Card>
      ))}
    </div>
  );
}

function CategoriesTab() {
  const { can } = useAuth();
  const { toast, confirm } = useToast();
  const qc = useQueryClient();
  const { data = [] } = useRows<Category>('categories', { order: ['sort_order'] });
  const [n, setN] = useState({ name: '', name_ar: '', color: '#1e3a8a' });
  const add = async () => {
    if (!n.name.trim()) return;
    const { error } = await supabase.from('categories').insert({ ...n, name: n.name.trim(), is_custom: true, sort_order: 100 + data.length });
    if (error) return toast(errMsg(error), 'error');
    setN({ name: '', name_ar: '', color: '#1e3a8a' }); qc.invalidateQueries({ queryKey: ['categories'] }); toast('Category added');
  };
  const upd = async (c: Category, patch: Partial<Category>) => {
    const { error } = await supabase.from('categories').update(patch).eq('id', c.id);
    if (error) return toast(errMsg(error), 'error');
    qc.invalidateQueries({ queryKey: ['categories'] });
  };
  const del = async (c: Category) => {
    if (!(await confirm(`Delete category "${c.name}"? Clients and opportunities using it become uncategorised.`))) return;
    const { error } = await supabase.from('categories').delete().eq('id', c.id);
    if (error) return toast(errMsg(error), 'error');
    qc.invalidateQueries({ queryKey: ['categories'] });
  };
  return (
    <Card title="Industry categories">
      {can('clients', 'write') && (
        <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_80px_auto]">
          <Input placeholder="Category name (English)" value={n.name} onChange={(e) => setN({ ...n, name: e.target.value })} />
          <Input placeholder="الاسم بالعربية" dir="rtl" value={n.name_ar} onChange={(e) => setN({ ...n, name_ar: e.target.value })} />
          <input type="color" className="h-10 w-full cursor-pointer rounded-lg border border-slate-200" value={n.color} onChange={(e) => setN({ ...n, color: e.target.value })} />
          <Button icon={<Plus className="h-4 w-4" />} onClick={add}>Add custom</Button>
        </div>
      )}
      <ul className="divide-y divide-slate-100 dark:divide-navy-800">
        {data.map((c) => (
          <li key={c.id} className="flex items-center gap-3 py-2">
            <input type="color" disabled={!can('settings', 'write')} className="h-7 w-7 cursor-pointer rounded border-0" value={c.color} onChange={(e) => upd(c, { color: e.target.value })} />
            <span className="flex-1 font-medium">{c.name}</span>
            <span className="flex-1 text-slate-500" dir="rtl">{c.name_ar}</span>
            {c.is_custom ? <Badge className="bg-amber-50 text-amber-700">custom</Badge> : <Badge className="bg-slate-100 text-slate-500 dark:bg-navy-800">default</Badge>}
            {c.is_custom && can('settings', 'delete') && <button className="rounded p-1.5 text-slate-400 hover:text-red-600" onClick={() => del(c)}><Trash2 className="h-4 w-4" /></button>}
          </li>
        ))}
      </ul>
    </Card>
  );
}

interface BackupRow { id: string; storage_path: string; size_bytes: number; created_at: string; kind: string; row_counts: Record<string, number> }

function DataTab() {
  const { can, profile } = useAuth();
  const { toast, confirm } = useToast();
  const qc = useQueryClient();
  const [count, setCount] = useState<number | null>(null);
  const [busy, setBusy] = useState('');
  const isAdmin = profile?.role === 'admin';
  const backups = useRows<BackupRow>('backups', { order: ['created_at', false], enabled: isAdmin });
  const refreshCount = () => supabase.rpc('sample_data_count').then(({ data }) => setCount(Number(data ?? 0)));
  useEffect(() => { refreshCount(); }, []);

  const run = async (fn: 'load_sample_data' | 'clear_sample_data') => {
    if (fn === 'clear_sample_data' && !(await confirm('Remove all sample data? Your own records are not affected.', { ok: 'Remove sample data' }))) return;
    setBusy(fn);
    const { data, error } = await supabase.rpc(fn);
    setBusy('');
    if (error) return toast(errMsg(error), 'error');
    toast(String(data)); qc.invalidateQueries(); refreshCount();
  };
  const exportAll = async () => {
    setBusy('export');
    try {
      const out: Record<string, unknown[]> = {};
      for (const tb of BACKUP_TABLES) out[tb] = await fetchAll(tb);
      const blob = new Blob([JSON.stringify({ app: 'Dennis Sleeba Sales Pipeline', exported_at: new Date().toISOString(), tables: out }, null, 2)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `ds-pipeline-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click();
      toast('Backup downloaded');
    } catch (e) { toast(errMsg(e), 'error'); } finally { setBusy(''); }
  };
  const serverBackup = async () => {
    setBusy('server');
    const { data, error } = await supabase.functions.invoke('backup', { body: {} });
    setBusy('');
    if (error || data?.error) return toast(`Backup failed: ${data?.error ?? error?.message}. Is the 'backup' edge function deployed?`, 'error');
    toast('Server backup created'); qc.invalidateQueries({ queryKey: ['backups'] });
  };
  const dl = async (b: BackupRow) => {
    const { data, error } = await supabase.storage.from('backups').createSignedUrl(b.storage_path, 120, { download: true });
    if (error) return toast(errMsg(error), 'error');
    window.open(data.signedUrl, '_blank');
  };

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card title={<span className="flex items-center gap-1.5"><Database className="h-4 w-4" />Sample data</span>}>
        <p className="text-sm text-slate-600 dark:text-slate-300">Demo clients, opportunities across all stages, tenders with quotation revisions, follow-ups (some overdue), vendor registrations, awards and targets. Every sample record is flagged so it can be removed cleanly.</p>
        <p className="mt-2 text-sm">Sample records present: <b>{count ?? '…'}</b></p>
        <div className="mt-4 flex gap-2">
          {can('clients', 'write') && <Button loading={busy === 'load_sample_data'} onClick={() => run('load_sample_data')}>Load sample data</Button>}
          {can('clients', 'delete') && <Button variant="danger" icon={<Trash2 className="h-4 w-4" />} loading={busy === 'clear_sample_data'} disabled={!count} onClick={() => run('clear_sample_data')}>Remove sample data</Button>}
        </div>
      </Card>
      <Card title={<span className="flex items-center gap-1.5"><HardDriveDownload className="h-4 w-4" />Backups</span>}>
        <p className="text-sm text-slate-600 dark:text-slate-300">All data is stored permanently in PostgreSQL. Supabase also takes daily database backups on paid plans. In addition, the <code>backup</code> function writes a JSON snapshot every night (see README → automated backups).</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="secondary" icon={<Download className="h-4 w-4" />} loading={busy === 'export'} onClick={exportAll}>Download my data (JSON)</Button>
          {isAdmin && <Button icon={<UploadCloud className="h-4 w-4" />} loading={busy === 'server'} onClick={serverBackup}>Run server backup now</Button>}
        </div>
        {isAdmin && (
          <ul className="mt-4 max-h-64 divide-y divide-slate-100 overflow-y-auto text-sm dark:divide-navy-800">
            {(backups.data ?? []).map((b) => (
              <li key={b.id} className="flex items-center gap-2 py-2"><span className="flex-1">{fmtDateTime(b.created_at)} <span className="text-xs text-slate-400">· {b.kind} · {fmtBytes(b.size_bytes)} · {Object.values(b.row_counts ?? {}).reduce((a, x) => a + x, 0)} rows</span></span><button className="rounded p-1.5 text-slate-500 hover:bg-slate-100" onClick={() => dl(b)}><Download className="h-4 w-4" /></button></li>
            ))}
            {(backups.data ?? []).length === 0 && <li className="py-4 text-center text-slate-400">No server backups yet</li>}
          </ul>
        )}
      </Card>
    </div>
  );
}

function AuditTab() {
  const lk = useLookups();
  const [table, setTable] = useState('');
  const [user, setUser] = useState('');
  const { data = [], isLoading } = useRows<AuditRow>('audit_log', { order: ['changed_at', false], limit: 1000, filters: [...(table ? [{ col: 'table_name', val: table }] : []), ...(user ? [{ col: 'changed_by', val: user }] : [])] });
  return (
    <Card padded={false} title="Activity history (last 1,000 changes)" actions={<>
      <Select className="!w-44 !py-1.5" value={table} onChange={(e) => setTable(e.target.value)}><option value="">All records</option>{['companies', 'contacts', 'opportunities', 'tenders', 'quotation_revisions', 'activities', 'communications', 'vendor_registrations', 'awards', 'documents', 'targets', 'ai_drafts', 'categories', 'profiles', 'roles'].map((x) => <option key={x} value={x}>{label(x)}</option>)}</Select>
      <Select className="!w-44 !py-1.5" value={user} onChange={(e) => setUser(e.target.value)}><option value="">All users</option>{lk.profiles.map((p) => <option key={p.id} value={p.id}>{p.full_name || p.email}</option>)}</Select>
    </>}>
      {isLoading ? null : (
        <div className="max-h-[70vh] overflow-auto"><table className="w-full text-sm">
          <thead className="sticky top-0 bg-white dark:bg-navy-900"><tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500 dark:border-navy-800">{['When', 'User', 'Action', 'Record', 'Changes'].map((h) => <th key={h} className="px-3 py-2 text-start">{h}</th>)}</tr></thead>
          <tbody>{data.map((a) => {
            const changed = a.action === 'update' && a.old_data && a.new_data ? Object.keys(a.new_data).filter((k) => !['updated_at', 'sort_index', 'stage_changed_at'].includes(k) && JSON.stringify(a.new_data![k]) !== JSON.stringify(a.old_data![k])) : [];
            return (
              <tr key={a.id} className="border-b border-slate-100 align-top dark:border-navy-800">
                <td className="whitespace-nowrap px-3 py-2 text-xs text-slate-500">{fmtDateTime(a.changed_at)}</td>
                <td className="px-3 py-2 text-xs">{lk.profileById[a.changed_by ?? '']?.full_name ?? 'system'}</td>
                <td className="px-3 py-2"><Badge className={a.action === 'delete' ? 'bg-red-100 text-red-700' : a.action === 'insert' ? 'bg-green-100 text-green-700' : 'bg-sky-100 text-sky-700'}>{a.action}</Badge></td>
                <td className="px-3 py-2"><div className="text-xs text-slate-400">{label(a.table_name)}</div><div className="font-medium">{a.summary}</div></td>
                <td className="px-3 py-2 text-xs">{changed.slice(0, 6).map((k) => <div key={k}><span className="text-slate-400">{label(k)}:</span> {String(a.old_data![k] ?? '—').slice(0, 40)} → <b>{String(a.new_data![k] ?? '—').slice(0, 40)}</b></div>)}</td>
              </tr>
            );
          })}</tbody>
        </table></div>
      )}
    </Card>
  );
}
