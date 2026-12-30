import { supabase } from './supabase';

export type AiTask = 'email' | 'whatsapp' | 'meeting_summary' | 'business_card' | 'report';
export interface AiResult { subject?: string; body?: string; [k: string]: unknown }

/** Calls the `ai-assistant` edge function (requires ANTHROPIC_API_KEY secret on Supabase). */
export async function runAi(task: AiTask, payload: { instructions?: string; context?: unknown; image_base64?: string; media_type?: string; language?: string }): Promise<AiResult> {
  const { data, error } = await supabase.functions.invoke('ai-assistant', { body: { task, ...payload } });
  if (error) {
    let msg = error.message;
    try { const body = await (error as { context?: Response }).context?.json(); if (body?.error) msg = body.error; } catch { /* ignore */ }
    throw new Error(msg);
  }
  if (data?.error) throw new Error(data.error);
  return data.result as AiResult;
}

/** Downscale an image (phone photos can be 10MB+) and return base64 without the data: prefix */
export async function imageToBase64(file: File, max = 1600): Promise<{ data: string; type: string }> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return { data: c.toDataURL('image/jpeg', 0.88).split(',')[1], type: 'image/jpeg' };
  } finally { URL.revokeObjectURL(url); }
}
