// Saudi Arabia time zone (UTC+3, no daylight saving), DD/MM/YYYY dates, SAR currency.
export const TZ = 'Asia/Riyadh';
const RIYADH_OFFSET = '+03:00';

const dateParts = (d: Date) => {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return { y: get('year'), m: get('month'), d: get('day'), h: get('hour') === '24' ? '00' : get('hour'), min: get('minute') };
};

const toDate = (v: string | Date | null | undefined): Date | null => {
  if (!v) return null;
  if (v instanceof Date) return v;
  // A plain YYYY-MM-DD is a calendar date — anchor it at noon Riyadh to avoid shifting
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return new Date(`${v}T12:00:00${RIYADH_OFFSET}`);
  const d = new Date(v);
  return isNaN(d.getTime()) ? null : d;
};

export const fmtDate = (v: string | Date | null | undefined) => {
  const d = toDate(v); if (!d) return '—';
  const p = dateParts(d); return `${p.d}/${p.m}/${p.y}`;
};
export const fmtTime = (v: string | Date | null | undefined) => {
  const d = toDate(v); if (!d) return '';
  const p = dateParts(d); return `${p.h}:${p.min}`;
};
export const fmtDateTime = (v: string | Date | null | undefined) => {
  const d = toDate(v); if (!d) return '—';
  return `${fmtDate(d)} ${fmtTime(d)}`;
};

/** Today's date in Riyadh as YYYY-MM-DD */
export const todayISO = () => { const p = dateParts(new Date()); return `${p.y}-${p.m}-${p.d}`; };
/** Riyadh calendar date (YYYY-MM-DD) for an instant */
export const riyadhISODate = (v: string | Date) => { const d = toDate(v)!; const p = dateParts(d); return `${p.y}-${p.m}-${p.d}`; };
export const riyadhHM = (v: string | Date) => { const d = toDate(v)!; const p = dateParts(d); return `${p.h}:${p.min}`; };
/** Combine a Riyadh calendar date + HH:MM into a UTC ISO instant */
export const riyadhToISO = (date: string, time = '09:00') => new Date(`${date}T${time}:00${RIYADH_OFFSET}`).toISOString();

export const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10);
};
export const daysBetween = (aIso: string, bIso: string) =>
  Math.round((new Date(`${bIso}T12:00:00Z`).getTime() - new Date(`${aIso}T12:00:00Z`).getTime()) / 86400000);

/** Parse DD/MM/YYYY (also accepts D/M/YY, DD-MM-YYYY, YYYY-MM-DD, Excel serials) → YYYY-MM-DD or null */
export const parseDMY = (s: unknown): string | null => {
  if (s === null || s === undefined || s === '') return null;
  if (typeof s === 'number' && s > 20000 && s < 80000) { // Excel serial date
    const d = new Date(Math.round((s - 25569) * 86400000)); return d.toISOString().slice(0, 10);
  }
  if (s instanceof Date) return riyadhISODate(s);
  const str = String(s).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);
  const m = str.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4})$/);
  if (!m) return null;
  let [, dd, mm, yy] = m; if (yy.length === 2) yy = `20${yy}`;
  const day = +dd, mon = +mm;
  if (mon < 1 || mon > 12 || day < 1 || day > 31) return null;
  return `${yy}-${String(mon).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
};

const sarFmt = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const sarFmt2 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const fmtSAR = (n: number | null | undefined, decimals = false) =>
  n === null || n === undefined || isNaN(Number(n)) ? '—' : `SAR ${(decimals ? sarFmt2 : sarFmt).format(Number(n))}`;
export const fmtNum = (n: number | null | undefined) => (n === null || n === undefined ? '—' : sarFmt.format(Number(n)));
export const fmtCompact = (n: number | null | undefined) => {
  const v = Number(n ?? 0); const a = Math.abs(v);
  if (a >= 1e9) return `SAR ${(v / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `SAR ${(v / 1e6).toFixed(2)}M`;
  if (a >= 1e3) return `SAR ${(v / 1e3).toFixed(0)}K`;
  return `SAR ${v.toFixed(0)}`;
};
export const fmtPct = (n: number | null | undefined, d = 1) => (n === null || n === undefined || !isFinite(n) ? '—' : `${n.toFixed(d)}%`);
export const fmtBytes = (n: number | null | undefined) => {
  const v = Number(n ?? 0); if (v < 1024) return `${v} B`; if (v < 1048576) return `${(v / 1024).toFixed(0)} KB`; return `${(v / 1048576).toFixed(1)} MB`;
};

// ---- Link helpers (clickable phone / WhatsApp / email / LinkedIn / web / maps) ----
export const digits = (s: string | null | undefined) => (s ?? '').replace(/[^\d+]/g, '');
export const telHref = (s: string) => `tel:${digits(s)}`;
export const waHref = (s: string, text?: string) => {
  let d = digits(s).replace(/^\+/, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('05') && d.length === 10) d = `966${d.slice(1)}`; // local Saudi mobile
  return `https://wa.me/${d}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
};
export const mailHref = (s: string, subject?: string, body?: string) =>
  `mailto:${s}${subject || body ? `?${[subject && `subject=${encodeURIComponent(subject)}`, body && `body=${encodeURIComponent(body)}`].filter(Boolean).join('&')}` : ''}`;
export const urlHref = (s: string) => (/^https?:\/\//i.test(s) ? s : `https://${s}`);
export const mapsHref = (q: string) => (/^https?:\/\//i.test(q) ? q : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`);

export const normalize = (s: string | null | undefined) =>
  (s ?? '').toLowerCase().replace(/\b(co|company|llc|est|establishment|trading|group|ltd|limited|wll|the)\b/g, '').replace(/[^a-z0-9؀-ۿ]/g, '');
