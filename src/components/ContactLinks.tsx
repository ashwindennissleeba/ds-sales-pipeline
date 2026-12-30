import { Globe, Linkedin, Mail, MapPin, MessageCircle, Phone } from 'lucide-react';
import clsx from 'clsx';
import type { MouseEvent } from 'react';
import { mailHref, mapsHref, telHref, urlHref, waHref } from '../lib/format';

interface Props { phone?: string | null; mobile?: string | null; whatsapp?: string | null; email?: string | null; linkedin?: string | null; website?: string | null; maps?: string | null; size?: 'sm' | 'md' }

const btn = 'inline-flex items-center justify-center rounded-lg border transition';

/** Row of one-tap actions: call, WhatsApp, email, LinkedIn, website, Google Maps */
export function ContactLinks({ phone, mobile, whatsapp, email, linkedin, website, maps, size = 'sm' }: Props) {
  const s = size === 'sm' ? 'h-7 w-7' : 'h-9 w-9';
  const i = size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4';
  const stop = (e: MouseEvent) => e.stopPropagation();
  const call = mobile || phone;
  const wa = whatsapp || mobile;
  return (
    <div className="flex flex-wrap items-center gap-1.5" onClick={stop}>
      {call && <a href={telHref(call)} title={`Call ${call}`} className={clsx(btn, s, 'border-sky-200 text-sky-700 hover:bg-sky-50 dark:border-sky-900 dark:text-sky-300 dark:hover:bg-sky-950')}><Phone className={i} /></a>}
      {wa && <a href={waHref(wa)} target="_blank" rel="noreferrer" title={`WhatsApp ${wa}`} className={clsx(btn, s, 'border-green-200 text-green-700 hover:bg-green-50 dark:border-green-900 dark:text-green-300 dark:hover:bg-green-950')}><MessageCircle className={i} /></a>}
      {email && <a href={mailHref(email)} title={email} className={clsx(btn, s, 'border-red-200 text-brand-red hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950')}><Mail className={i} /></a>}
      {linkedin && <a href={urlHref(linkedin)} target="_blank" rel="noreferrer" title="LinkedIn" className={clsx(btn, s, 'border-blue-200 text-blue-700 hover:bg-blue-50 dark:border-blue-900 dark:text-blue-300 dark:hover:bg-blue-950')}><Linkedin className={i} /></a>}
      {website && <a href={urlHref(website)} target="_blank" rel="noreferrer" title={website} className={clsx(btn, s, 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-navy-700 dark:text-slate-300 dark:hover:bg-navy-800')}><Globe className={i} /></a>}
      {maps && <a href={mapsHref(maps)} target="_blank" rel="noreferrer" title="Open in Google Maps" className={clsx(btn, s, 'border-amber-200 text-amber-700 hover:bg-amber-50 dark:border-amber-900 dark:text-amber-300 dark:hover:bg-amber-950')}><MapPin className={i} /></a>}
    </div>
  );
}
