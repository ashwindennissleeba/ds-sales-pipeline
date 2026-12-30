import { useEffect, useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from './supabase';
import type { Category, Company, Contact, Opportunity, Profile } from './types';

export type Filter = { col: string; op?: 'eq' | 'neq' | 'in' | 'gte' | 'lte' | 'gt' | 'lt' | 'is'; val: unknown };
export interface ListOpts { select?: string; order?: [string, boolean?]; filters?: Filter[]; enabled?: boolean; limit?: number }

/** Fetch every row the user may see (RLS applies), paging past the 1000-row API cap. */
export async function fetchAll<T>(table: string, opts: ListOpts = {}): Promise<T[]> {
  const out: T[] = [];
  const page = 1000;
  const max = opts.limit ?? 20000;
  for (let from = 0; from < max; from += page) {
    let q = supabase.from(table).select(opts.select ?? '*');
    for (const f of opts.filters ?? []) {
      const op = f.op ?? 'eq';
      if (op === 'in') q = q.in(f.col, f.val as unknown[]);
      else if (op === 'is') q = q.is(f.col, f.val as null);
      else q = (q as unknown as Record<string, (c: string, v: unknown) => typeof q>)[op](f.col, f.val);
    }
    if (opts.order) q = q.order(opts.order[0], { ascending: opts.order[1] ?? true });
    const { data, error } = await q.range(from, Math.min(from + page, max) - 1);
    if (error) throw error;
    out.push(...((data ?? []) as T[]));
    if (!data || data.length < page) break;
  }
  return out;
}

export function useRows<T>(table: string, opts: ListOpts = {}) {
  return useQuery({
    queryKey: [table, 'list', opts.select ?? '*', JSON.stringify(opts.filters ?? []), JSON.stringify(opts.order ?? []), opts.limit ?? 0],
    queryFn: () => fetchAll<T>(table, opts),
    enabled: opts.enabled ?? true,
  });
}

export function useRow<T>(table: string, id: string | undefined, select = '*') {
  return useQuery({
    queryKey: [table, 'one', id, select],
    enabled: Boolean(id),
    queryFn: async () => {
      const { data, error } = await supabase.from(table).select(select).eq('id', id!).maybeSingle();
      if (error) throw error;
      return data as T | null;
    },
  });
}

/** Insert (no id) or update (with id). Returns the saved row. */
export function useSave<T extends { id?: string }>(table: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (row: Partial<T> & Record<string, unknown>) => {
      const { id, ...rest } = row as Record<string, unknown>;
      const clean = Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, v === '' ? null : v]));
      const res = id
        ? await supabase.from(table).update(clean).eq('id', id as string).select().single()
        : await supabase.from(table).insert(clean).select().single();
      if (res.error) throw res.error;
      return res.data as T;
    },
    onSuccess: () => invalidateRelated(qc, table),
  });
}

export function useRemove(table: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (ids: string | string[]) => {
      const list = Array.isArray(ids) ? ids : [ids];
      const { error } = await supabase.from(table).delete().in('id', list);
      if (error) throw error;
    },
    onSuccess: () => invalidateRelated(qc, table),
  });
}

/** Tables whose rows change as a side effect of DB triggers on another table */
const RELATED: Record<string, string[]> = {
  opportunities: ['activities', 'awards', 'stage_history'],
  tenders: ['activities'],
  vendor_registrations: ['activities'],
  companies: ['contacts', 'opportunities'],
};
export function invalidateRelated(qc: ReturnType<typeof useQueryClient>, table: string) {
  qc.invalidateQueries({ queryKey: [table] });
  for (const t of RELATED[table] ?? []) qc.invalidateQueries({ queryKey: [t] });
  qc.invalidateQueries({ queryKey: ['audit_log'] });
}

const REALTIME_TABLES = ['companies', 'contacts', 'opportunities', 'tenders', 'quotation_revisions', 'activities', 'communications',
  'vendor_registrations', 'awards', 'documents', 'targets', 'ai_drafts', 'categories', 'profiles'];

/** Live updates: any change by any user refreshes the affected lists everywhere. */
export function useRealtime(enabled: boolean) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!enabled) return;
    const ch = supabase.channel('crm-live');
    for (const t of REALTIME_TABLES) {
      ch.on('postgres_changes', { event: '*', schema: 'public', table: t }, () => invalidateRelated(qc, t));
    }
    ch.subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [enabled, qc]);
}

/** Lightweight lookup lists used by forms, tables and filters */
export function useLookups() {
  const companies = useRows<Pick<Company, 'id' | 'name' | 'brand' | 'category_id' | 'city' | 'owner_id'>>('companies', { select: 'id,name,brand,category_id,city,owner_id', order: ['name'] });
  const contacts = useRows<Pick<Contact, 'id' | 'company_id' | 'full_name' | 'designation' | 'email' | 'mobile' | 'whatsapp'>>('contacts', { select: 'id,company_id,full_name,designation,email,mobile,whatsapp', order: ['full_name'] });
  const categories = useRows<Category>('categories', { order: ['sort_order'] });
  const profiles = useRows<Profile>('profiles', { order: ['full_name'] });
  const opportunities = useRows<Pick<Opportunity, 'id' | 'project_name' | 'company_id' | 'ref_no' | 'stage'>>('opportunities', { select: 'id,project_name,company_id,ref_no,stage', order: ['project_name'] });
  return useMemo(() => {
    const byId = <T extends { id: string }>(arr: T[] | undefined) => Object.fromEntries((arr ?? []).map((r) => [r.id, r])) as Record<string, T>;
    return {
      companies: companies.data ?? [], contacts: contacts.data ?? [], categories: categories.data ?? [],
      profiles: profiles.data ?? [], opportunities: opportunities.data ?? [],
      companyById: byId(companies.data), contactById: byId(contacts.data), categoryById: byId(categories.data),
      profileById: byId(profiles.data), opportunityById: byId(opportunities.data),
      loading: companies.isLoading || categories.isLoading,
    };
  }, [companies.data, contacts.data, categories.data, profiles.data, opportunities.data, companies.isLoading, categories.isLoading]);
}

export const errMsg = (e: unknown) => (e && typeof e === 'object' && 'message' in e ? String((e as { message: string }).message) : String(e));
