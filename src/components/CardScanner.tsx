import { useRef, useState } from 'react';
import { ScanLine } from 'lucide-react';
import { imageToBase64, runAi } from '../lib/ai';
import { useAuth } from '../lib/auth';
import { CITIES } from '../lib/constants';
import { supabase } from '../lib/supabase';
import { Button } from './ui';
import { useToast } from './Toast';

/** Photograph or upload a business card → AI extracts details → opens the new-client form pre-filled for review. */
export function CardScanner({ onExtracted }: { onExtracted: (prefill: Record<string, unknown>) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();
  const { can } = useAuth();
  if (!can('ai', 'write')) return null;

  const scan = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true);
    try {
      const img = await imageToBase64(f);
      const r = await runAi('business_card', { image_base64: img.data, media_type: img.type });
      await supabase.from('ai_drafts').insert({ kind: 'business_card', output: JSON.stringify(r, null, 2), status: 'saved', input: { file: f.name } });
      const city = CITIES.find((c) => String(r.city ?? r.address ?? '').toLowerCase().includes(c.toLowerCase()));
      onExtracted({
        name: r.company_name ?? r.brand ?? '', brand: r.brand ?? null, phone: r.phone ?? null, email: null, website: r.website ?? null,
        office_location: r.address ?? null, city: city ?? null, country: r.country ?? 'Saudi Arabia', source: 'Business card',
        _contact_name: r.full_name ?? '', _contact_designation: r.designation ?? '', _contact_mobile: r.mobile ?? r.whatsapp ?? '', _contact_email: r.email ?? '',
      });
      toast('Card read — review the details and save');
    } catch (e) { toast(`Card scan failed: ${(e as Error).message}`, 'error'); }
    finally { setBusy(false); if (input.current) input.current.value = ''; }
  };

  return (
    <>
      <Button variant="secondary" icon={<ScanLine className="h-4 w-4" />} loading={busy} onClick={() => input.current?.click()}>Scan card</Button>
      <input ref={input} type="file" accept="image/*" capture="environment" hidden onChange={(e) => scan(e.target.files?.[0])} />
    </>
  );
}
