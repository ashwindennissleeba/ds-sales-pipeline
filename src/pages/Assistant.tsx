import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { Bot, Check, Copy, Mail, MessageCircle, ScanLine, Send, Sparkles, X } from 'lucide-react';
import { errMsg, useLookups, useRows } from '../lib/api';
import { imageToBase64, runAi, type AiTask } from '../lib/ai';
import { useAuth } from '../lib/auth';
import { STAGE_MAP, label } from '../lib/constants';
import { addDays, fmtDate, fmtDateTime, fmtSAR, mailHref, riyadhISODate, todayISO, waHref } from '../lib/format';
import { useI18n } from '../lib/i18n';
import { closedOn, inRange, isLost, isOpen, isWon, oppValue, weighted } from '../lib/metrics';
import { supabase } from '../lib/supabase';
import type { Activity, AiDraft, Communication, Opportunity } from '../lib/types';
import { Badge, Button, Card, EmptyState, Field, Input, PageHeader, Select, StatusBadge, Tabs, Textarea } from '../components/ui';
import { DateInput } from '../components/DateInput';
import { CompanyModal } from '../components/Forms';
import { useToast } from '../components/Toast';

const TONES = ['Professional', 'Warm & friendly', 'Formal (government / developer)', 'Brief & direct', 'Persuasive'];
const PURPOSES: Record<string, string[]> = {
  email: ['Introduction & company profile', 'Follow up on quotation', 'Request meeting', 'Thank you after meeting', 'Submit revised quotation', 'Request vendor registration', 'Chase PO / award decision', 'Request site visit access', 'Custom'],
  whatsapp: ['Quick follow-up', 'Meeting reminder', 'Share company profile', 'Check on quotation status', 'Thank you', 'Custom'],
};

export default function Assistant() {
  const { t, lang } = useI18n();
  const { session, viewAll, can } = useAuth();
  const [params] = useSearchParams();
  const qc = useQueryClient();
  const { toast } = useToast();
  const lk = useLookups();
  const [tab, setTab] = useState(params.get('report') ? 'report' : 'compose');
  const [channel, setChannel] = useState<'email' | 'whatsapp'>('email');
  const [companyId, setCompanyId] = useState(params.get('company') ?? '');
  const [contactId, setContactId] = useState('');
  const [oppId, setOppId] = useState(params.get('opportunity') ?? '');
  const [purpose, setPurpose] = useState(PURPOSES.email[0]);
  const [tone, setTone] = useState(TONES[0]);
  const [instructions, setInstructions] = useState('');
  const [outLang, setOutLang] = useState(lang);
  const [busy, setBusy] = useState(false);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [notes, setNotes] = useState('');
  const [cardPrefill, setCardPrefill] = useState<Record<string, unknown> | null>(null);
  const [cardResult, setCardResult] = useState<Record<string, unknown> | null>(null);
  const cardInput = useRef<HTMLInputElement>(null);
  const rp = (params.get('report') ?? '').split('_');
  const [repFrom, setRepFrom] = useState(rp[0] || addDays(todayISO(), -30));
  const [repTo, setRepTo] = useState(rp[1] || todayISO());

  const drafts = useRows<AiDraft>('ai_drafts', { order: ['created_at', false], limit: 200 });
  const comms = useRows<Communication>('communications', { filters: [{ col: 'company_id', val: companyId }], order: ['occurred_at', false], limit: 6, enabled: Boolean(companyId) });
  const opps = useRows<Opportunity>('opportunities', { enabled: tab === 'report' });
  const acts = useRows<Activity>('activities', { filters: [{ col: 'status', val: 'pending' }], order: ['due_at'], enabled: tab === 'report' });

  // when an opportunity is chosen, fill its company & contact
  useEffect(() => { if (oppId) { const o = lk.opportunityById[oppId]; if (o?.company_id) setCompanyId(o.company_id); } }, [oppId, lk.opportunityById]);
  useEffect(() => { const first = lk.contacts.find((c) => c.company_id === companyId); setContactId(first?.id ?? ''); }, [companyId, lk.contacts]);
  useEffect(() => setPurpose(PURPOSES[channel][0]), [channel]);

  const contact = lk.contactById[contactId];
  const recipient = channel === 'email' ? contact?.email ?? '' : contact?.whatsapp || contact?.mobile || '';

  const buildContext = async () => {
    const ctx: Record<string, unknown> = { sender: { name: lk.profileById[session?.user.id ?? '']?.full_name, designation: lk.profileById[session?.user.id ?? '']?.designation } };
    if (companyId) {
      const { data: c } = await supabase.from('companies').select('name,brand,city,office_location,website,status').eq('id', companyId).single();
      ctx.client = { ...c, category: lk.categoryById[lk.companyById[companyId]?.category_id ?? '']?.name };
      ctx.recent_communications = (comms.data ?? []).map((x) => ({ date: fmtDate(x.occurred_at), channel: x.channel, subject: x.subject, summary: x.summary }));
    }
    if (contact) ctx.recipient = { name: contact.full_name, designation: contact.designation };
    if (oppId) {
      const { data: o } = await supabase.from('opportunities').select('*').eq('id', oppId).single();
      if (o) ctx.opportunity = { ref: o.ref_no, project: o.project_name, location: o.location, scope: o.scope, stage: STAGE_MAP[o.stage]?.en, work_type: o.work_type, quotation_value: o.quotation_value ? fmtSAR(o.quotation_value) : null, expected_award: fmtDate(o.expected_award_date), remarks: o.remarks };
    }
    return ctx;
  };

  const generate = async (task: AiTask, extra?: { instructions?: string; context?: unknown }) => {
    setBusy(true);
    try {
      const context = extra?.context ?? await buildContext();
      const ins = extra?.instructions ?? `Purpose: ${purpose}. Tone: ${tone}. ${instructions}`;
      const r = await runAi(task, { instructions: ins, context, language: outLang });
      setSubject(String(r.subject ?? '')); setBody(String(r.body ?? ''));
    } catch (e) { toast((e as Error).message, 'error'); }
    finally { setBusy(false); }
  };

  const saveDraft = async (kind: string) => {
    const { error } = await supabase.from('ai_drafts').insert({ kind, subject: subject || null, output: body, recipient: recipient || null, company_id: companyId || null, opportunity_id: oppId || null, prompt: `${purpose} · ${tone} · ${instructions}`, status: ['email', 'whatsapp'].includes(kind) ? 'pending_approval' : 'saved' });
    if (error) return toast(errMsg(error), 'error');
    toast(['email', 'whatsapp'].includes(kind) ? 'Draft saved — approve it in the Drafts tab before sending' : 'Saved'); qc.invalidateQueries({ queryKey: ['ai_drafts'] });
    setTab('drafts');
  };

  const setDraftStatus = async (d: AiDraft, status: string) => {
    const patch: Partial<AiDraft> = { status };
    if (status === 'approved') { patch.approved_by = session?.user.id ?? null; patch.approved_at = new Date().toISOString(); }
    if (status === 'sent') patch.sent_at = new Date().toISOString();
    const { error } = await supabase.from('ai_drafts').update(patch).eq('id', d.id);
    if (error) return toast(errMsg(error), 'error');
    qc.invalidateQueries({ queryKey: ['ai_drafts'] });
  };
  const send = async (d: AiDraft) => {
    if (d.status !== 'approved') return toast('Approve the draft first', 'error');
    if (!d.recipient) return toast('No recipient on this draft', 'error');
    window.open(d.kind === 'email' ? mailHref(d.recipient, d.subject ?? '', d.output ?? '') : waHref(d.recipient, d.output ?? ''), '_blank');
    await setDraftStatus(d, 'sent');
    if (d.company_id) {
      await supabase.from('communications').insert({ company_id: d.company_id, opportunity_id: d.opportunity_id, channel: d.kind, direction: 'outbound', subject: d.subject ?? `${label(d.kind)} message`, summary: d.output });
      qc.invalidateQueries({ queryKey: ['communications'] });
    }
    toast('Opened in your mail / WhatsApp app and logged to communication history');
  };

  const summarizeMeeting = () => generate('meeting_summary', { instructions: notes });
  const saveSummaryToHistory = async () => {
    if (!companyId) return toast('Choose a client to log this summary against', 'error');
    const { error } = await supabase.from('communications').insert({ company_id: companyId, contact_id: contactId || null, opportunity_id: oppId || null, channel: 'meeting', direction: 'outbound', subject: subject || 'Meeting summary', summary: body });
    if (error) return toast(errMsg(error), 'error');
    await saveDraft('meeting_summary');
    qc.invalidateQueries({ queryKey: ['communications'] }); toast('Summary saved to communication history');
  };

  const scanCard = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true);
    try {
      const img = await imageToBase64(f);
      const r = await runAi('business_card', { image_base64: img.data, media_type: img.type });
      setCardResult(r);
      await supabase.from('ai_drafts').insert({ kind: 'business_card', output: JSON.stringify(r, null, 2), status: 'saved', input: { file: f.name } });
    } catch (e) { toast((e as Error).message, 'error'); }
    finally { setBusy(false); if (cardInput.current) cardInput.current.value = ''; }
  };

  const reportContext = useMemo(() => {
    const range = { from: repFrom, to: repTo };
    const all = opps.data ?? [];
    const open = all.filter(isOpen);
    const won = all.filter((o) => isWon(o) && inRange(closedOn(o), range));
    const lost = all.filter((o) => isLost(o) && inRange(closedOn(o), range));
    const created = all.filter((o) => inRange(riyadhISODate(o.created_at), range));
    const overdue = (acts.data ?? []).filter((a) => new Date(a.due_at) < new Date());
    const nm = (id: string | null) => lk.companyById[id ?? '']?.name;
    return {
      period: `${fmtDate(repFrom)} – ${fmtDate(repTo)}`,
      totals: { new_opportunities: created.length, won: won.length, won_value: fmtSAR(won.reduce((a, o) => a + oppValue(o), 0)), lost: lost.length, lost_value: fmtSAR(lost.reduce((a, o) => a + oppValue(o), 0)), open_pipeline: fmtSAR(open.reduce((a, o) => a + oppValue(o), 0)), weighted_forecast: fmtSAR(open.reduce((a, o) => a + weighted(o), 0)), overdue_followups: overdue.length },
      won: won.map((o) => ({ project: o.project_name, client: nm(o.company_id), value: fmtSAR(oppValue(o)) })),
      lost: lost.map((o) => ({ project: o.project_name, client: nm(o.company_id), value: fmtSAR(oppValue(o)), reason: o.lost_reason })),
      top_open: [...open].sort((a, b) => weighted(b) - weighted(a)).slice(0, 10).map((o) => ({ project: o.project_name, client: nm(o.company_id), stage: STAGE_MAP[o.stage]?.en, value: fmtSAR(oppValue(o)), probability: `${o.probability}%`, expected_award: fmtDate(o.expected_award_date) })),
      upcoming: (acts.data ?? []).filter((a) => new Date(a.due_at) >= new Date()).slice(0, 10).map((a) => ({ when: fmtDateTime(a.due_at), what: a.title, type: a.type })),
      overdue: overdue.slice(0, 15).map((a) => ({ due: fmtDateTime(a.due_at), what: a.title })),
    };
  }, [opps.data, acts.data, repFrom, repTo, lk.companyById]);

  const pendingCount = (drafts.data ?? []).filter((d) => d.status === 'pending_approval').length;

  const contextPickers = (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <Field label="Client"><Select value={companyId} onChange={(e) => { setCompanyId(e.target.value); setOppId(''); }}><option value="">—</option>{lk.companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
      <Field label="Contact"><Select value={contactId} onChange={(e) => setContactId(e.target.value)}><option value="">—</option>{lk.contacts.filter((c) => !companyId || c.company_id === companyId).map((c) => <option key={c.id} value={c.id}>{c.full_name}{c.designation ? ` — ${c.designation}` : ''}</option>)}</Select></Field>
      <Field label="Opportunity"><Select value={oppId} onChange={(e) => setOppId(e.target.value)}><option value="">—</option>{lk.opportunities.filter((o) => !companyId || o.company_id === companyId).map((o) => <option key={o.id} value={o.id}>{o.ref_no} · {o.project_name}</option>)}</Select></Field>
    </div>
  );
  const resultEditor = (kind: string, actions?: ReactNode) => (body || subject) && (
    <Card className="mt-5" title={<span className="flex items-center gap-1.5"><Sparkles className="h-4 w-4 text-brand-red" />Draft — review & edit</span>}
      actions={<Button size="sm" variant="ghost" icon={<Copy className="h-3.5 w-3.5" />} onClick={() => { navigator.clipboard.writeText(`${subject ? `${subject}\n\n` : ''}${body}`); toast('Copied'); }}>Copy</Button>}>
      {kind !== 'whatsapp' && <Field label="Subject" className="mb-3"><Input value={subject} onChange={(e) => setSubject(e.target.value)} /></Field>}
      <Textarea rows={14} value={body} onChange={(e) => setBody(e.target.value)} dir="auto" />
      <div className="mt-3 flex flex-wrap justify-end gap-2">{actions}</div>
    </Card>
  );

  return (
    <div>
      <PageHeader title={<span className="flex items-center gap-2"><Bot className="h-6 w-6 text-brand-red" />{t('assistant')}</span>} subtitle="Drafts emails, WhatsApp messages, meeting summaries and reports. Nothing is sent without your approval." />
      <Tabs value={tab} onChange={(k) => { setTab(k); setSubject(''); setBody(''); }} tabs={[
        { key: 'compose', label: 'Email & WhatsApp' }, { key: 'meeting', label: 'Meeting summary' }, { key: 'card', label: 'Business card' },
        { key: 'report', label: 'Management report' }, { key: 'drafts', label: <span>Drafts & approvals{pendingCount > 0 && <Badge className="ms-1.5 bg-amber-100 text-amber-800">{pendingCount}</Badge>}</span> },
      ]} />

      {tab === 'compose' && (<>
        <Card>
          <div className="mb-4 flex gap-2">
            {(['email', 'whatsapp'] as const).map((c) => (
              <button key={c} onClick={() => setChannel(c)} className={clsx('flex items-center gap-1.5 rounded-lg border px-4 py-2 text-sm font-medium', channel === c ? 'border-navy-900 bg-navy-900 text-white' : 'border-slate-200 dark:border-navy-700')}>
                {c === 'email' ? <Mail className="h-4 w-4" /> : <MessageCircle className="h-4 w-4" />}{c === 'email' ? 'Email' : 'WhatsApp'}
              </button>
            ))}
          </div>
          {contextPickers}
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="Purpose"><Select value={purpose} onChange={(e) => setPurpose(e.target.value)}>{PURPOSES[channel].map((p) => <option key={p}>{p}</option>)}</Select></Field>
            <Field label="Tone"><Select value={tone} onChange={(e) => setTone(e.target.value)}>{TONES.map((p) => <option key={p}>{p}</option>)}</Select></Field>
            <Field label="Language"><Select value={outLang} onChange={(e) => setOutLang(e.target.value as 'en' | 'ar')}><option value="en">English</option><option value="ar">العربية</option></Select></Field>
          </div>
          <Field label="Extra instructions / key points" className="mt-3"><Textarea value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="e.g. mention our recent Riyadh Park fit-out, propose a meeting next Tuesday, keep it short" /></Field>
          <div className="mt-4 flex justify-end"><Button variant="red" icon={<Sparkles className="h-4 w-4" />} loading={busy} onClick={() => generate(channel)} disabled={!can('ai', 'write')}>{t('generate')}</Button></div>
        </Card>
        {resultEditor(channel, <>
          <span className="me-auto self-center text-xs text-slate-500">To: {recipient || <span className="text-amber-600">no {channel === 'email' ? 'email' : 'mobile'} on contact</span>}</span>
          <Button icon={<Check className="h-4 w-4" />} onClick={() => saveDraft(channel)}>Save for approval</Button>
        </>)}
      </>)}

      {tab === 'meeting' && (<>
        <Card>
          {contextPickers}
          <Field label="Raw meeting notes" className="mt-3"><Textarea rows={8} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Paste or type your notes: attendees, what was discussed, decisions, next steps, dates…" /></Field>
          <div className="mt-4 flex justify-end"><Button variant="red" icon={<Sparkles className="h-4 w-4" />} loading={busy} disabled={!notes.trim()} onClick={summarizeMeeting}>Summarise</Button></div>
        </Card>
        {resultEditor('meeting_summary', <Button icon={<Check className="h-4 w-4" />} onClick={saveSummaryToHistory}>Save to communication history</Button>)}
      </>)}

      {tab === 'card' && (
        <Card>
          <div className="flex flex-col items-center gap-3 py-8 text-center">
            <ScanLine className="h-10 w-10 text-navy-400" />
            <p className="max-w-md text-sm text-slate-500">Take a photo of a business card (English and/or Arabic). The assistant extracts the details and opens a new-client form for you to check before saving.</p>
            <Button variant="red" loading={busy} icon={<ScanLine className="h-4 w-4" />} onClick={() => cardInput.current?.click()}>Scan or upload card</Button>
            <input ref={cardInput} type="file" accept="image/*" capture="environment" hidden onChange={(e) => scanCard(e.target.files?.[0])} />
          </div>
          {cardResult && (
            <div className="mt-2 rounded-lg border border-slate-200 p-4 dark:border-navy-700">
              <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">{Object.entries(cardResult).filter(([, v]) => v).map(([k, v]) => <div key={k} className="flex gap-2"><dt className="w-28 shrink-0 text-slate-400">{label(k)}</dt><dd className="font-medium">{String(v)}</dd></div>)}</dl>
              <div className="mt-4 flex justify-end"><Button onClick={() => setCardPrefill({
                name: cardResult.company_name ?? cardResult.brand ?? '', brand: cardResult.brand ?? null, phone: cardResult.phone ?? null, website: cardResult.website ?? null, office_location: cardResult.address ?? null, country: cardResult.country ?? 'Saudi Arabia', source: 'Business card',
                _contact_name: cardResult.full_name ?? '', _contact_designation: cardResult.designation ?? '', _contact_mobile: cardResult.mobile ?? cardResult.whatsapp ?? '', _contact_email: cardResult.email ?? '' })}>Create client from card</Button></div>
            </div>
          )}
          <CompanyModal open={!!cardPrefill} onClose={() => setCardPrefill(null)} record={cardPrefill as never} />
        </Card>
      )}

      {tab === 'report' && (<>
        <Card>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <Field label="From"><DateInput value={repFrom} onChange={setRepFrom} /></Field>
            <Field label="To"><DateInput value={repTo} onChange={setRepTo} /></Field>
            <Field label="Language"><Select value={outLang} onChange={(e) => setOutLang(e.target.value as 'en' | 'ar')}><option value="en">English</option><option value="ar">العربية</option></Select></Field>
            <div className="flex items-end"><Button className="w-full" variant="red" icon={<Sparkles className="h-4 w-4" />} loading={busy || opps.isLoading} onClick={() => generate('report', { instructions: instructions || 'Management report for the sales director.', context: reportContext })}>Write report</Button></div>
          </div>
          <Field label="Focus (optional)" className="mt-3"><Input value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="e.g. focus on hospitality and mall projects, highlight risks for Q1" /></Field>
          <p className="mt-2 text-xs text-slate-400">Uses: {reportContext.totals.new_opportunities} new opportunities, {reportContext.totals.won} won, {reportContext.totals.lost} lost, {reportContext.top_open.length} top open deals, {reportContext.totals.overdue_followups} overdue follow-ups.</p>
        </Card>
        {resultEditor('report', <Button icon={<Check className="h-4 w-4" />} onClick={() => saveDraft('report')}>Save report</Button>)}
      </>)}

      {tab === 'drafts' && (
        <Card padded={false}>
          {(drafts.data ?? []).length === 0 ? <EmptyState title="No drafts yet" /> : (
            <ul className="divide-y divide-slate-100 dark:divide-navy-800">
              {(drafts.data ?? []).map((d) => (
                <li key={d.id} className="p-4">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <Badge className="bg-navy-50 text-navy-700 dark:bg-navy-800 dark:text-slate-200">{label(d.kind)}</Badge><StatusBadge status={d.status} />
                    <span>{fmtDateTime(d.created_at)}</span>{d.company_id && <span>· {lk.companyById[d.company_id]?.name}</span>}{d.recipient && <span>· to {d.recipient}</span>}
                    <span>· by {lk.profileById[d.created_by ?? '']?.full_name ?? ''}</span>
                    {d.approved_by && <span>· approved by {lk.profileById[d.approved_by]?.full_name ?? ''} {fmtDateTime(d.approved_at)}</span>}
                  </div>
                  {d.subject && <div className="mt-1.5 text-sm font-semibold">{d.subject}</div>}
                  <p className="mt-1 line-clamp-4 whitespace-pre-line text-sm text-slate-600 dark:text-slate-300" dir="auto">{d.output}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {d.status === 'pending_approval' && (d.created_by === session?.user.id || viewAll) && <>
                      <Button size="sm" icon={<Check className="h-3.5 w-3.5" />} onClick={() => setDraftStatus(d, 'approved')}>{t('approve')}</Button>
                      <Button size="sm" variant="secondary" icon={<X className="h-3.5 w-3.5" />} onClick={() => setDraftStatus(d, 'rejected')}>{t('reject')}</Button>
                    </>}
                    {d.status === 'approved' && ['email', 'whatsapp'].includes(d.kind) && <Button size="sm" variant="red" icon={<Send className="h-3.5 w-3.5" />} onClick={() => send(d)}>{d.kind === 'email' ? 'Open in email' : 'Open in WhatsApp'}</Button>}
                    <Button size="sm" variant="ghost" icon={<Copy className="h-3.5 w-3.5" />} onClick={() => { navigator.clipboard.writeText(`${d.subject ? `${d.subject}\n\n` : ''}${d.output ?? ''}`); toast('Copied'); }}>Copy</Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}
