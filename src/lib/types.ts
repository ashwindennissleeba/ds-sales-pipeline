export type UUID = string;

export interface Role { key: string; name: string; description: string | null; permissions: Record<string, unknown>; is_system: boolean }
export interface Profile {
  id: UUID; full_name: string | null; email: string | null; phone: string | null; designation: string | null;
  role: string; is_active: boolean; language: 'en' | 'ar'; theme: 'light' | 'dark'; created_at: string;
}
export interface Category { id: UUID; name: string; name_ar: string | null; color: string; is_custom: boolean; sort_order: number }
export interface Company {
  id: UUID; name: string; brand: string | null; category_id: UUID | null; industry: string | null; phone: string | null;
  email: string | null; website: string | null; linkedin: string | null; office_location: string | null; city: string | null;
  country: string | null; maps_url: string | null; cr_number: string | null; vat_number: string | null; source: string | null;
  status: string; notes: string | null; owner_id: UUID | null; is_sample: boolean; created_at: string; updated_at: string;
}
export interface Contact {
  id: UUID; company_id: UUID; full_name: string; designation: string | null; mobile: string | null; whatsapp: string | null;
  email: string | null; linkedin: string | null; is_primary: boolean; notes: string | null; is_sample: boolean; created_at: string;
}
export interface Communication {
  id: UUID; company_id: UUID | null; contact_id: UUID | null; opportunity_id: UUID | null; channel: string; direction: string;
  subject: string | null; summary: string | null; occurred_at: string; created_by: UUID | null;
}
export interface Opportunity {
  id: UUID; ref_no: string; project_name: string; company_id: UUID | null; contact_id: UUID | null; category_id: UUID | null;
  work_type: string | null; location: string | null; city: string | null; scope: string | null; stage: string;
  estimated_value: number | null; quotation_value: number | null; estimated_cost: number | null; probability: number;
  expected_award_date: string | null; priority: string; next_follow_up: string | null; source: string | null;
  lost_reason: string | null; remarks: string | null; stage_changed_at: string; won_at: string | null; lost_at: string | null;
  sort_index: number; owner_id: UUID | null; is_sample: boolean; created_at: string; updated_at: string;
}
export interface Tender {
  id: UUID; ref_no: string; title: string; opportunity_id: UUID | null; company_id: UUID | null; tender_type: string;
  client_ref: string | null; received_date: string | null; site_visit_date: string | null; clarification_deadline: string | null;
  submission_deadline: string | null; status: string; estimated_cost: number | null; notes: string | null; owner_id: UUID | null;
  is_sample: boolean; created_at: string;
}
export interface Revision {
  id: UUID; tender_id: UUID; revision_no: number; quote_date: string | null; gross_amount: number; discount_pct: number;
  discount_amount: number; net_amount: number; estimated_cost: number; gross_profit: number; margin_pct: number; vat_pct: number;
  status: string; notes: string | null; created_at: string;
}
export interface Activity {
  id: UUID; type: string; title: string; description: string | null; due_at: string; duration_min: number | null;
  location: string | null; status: string; outcome: string | null; completed_at: string | null; reminder_min: number | null;
  company_id: UUID | null; contact_id: UUID | null; opportunity_id: UUID | null; tender_id: UUID | null;
  vendor_registration_id: UUID | null; auto_generated: boolean; owner_id: UUID | null; is_sample: boolean; created_at: string;
}
export interface VendorRegistration {
  id: UUID; company_id: UUID; portal_name: string | null; vendor_code: string | null; category_registered: string | null;
  submitted_date: string | null; status: string; approved_date: string | null; expiry_date: string | null;
  renewal_reminder_days: number; contact_name: string | null; contact_email: string | null; notes: string | null;
  owner_id: UUID | null; is_sample: boolean; created_at: string;
}
export interface Award {
  id: UUID; opportunity_id: UUID | null; company_id: UUID | null; contract_value: number; estimated_cost: number | null;
  po_number: string | null; po_date: string | null; award_date: string | null; start_date: string | null;
  completion_date: string | null; scope: string | null; payment_terms: string | null; advance_pct: number | null;
  retention_pct: number | null; handover_status: string; project_manager: string | null; handover_notes: string | null;
  owner_id: UUID | null; is_sample: boolean; created_at: string;
}
export interface DocumentRow {
  id: UUID; entity_type: string; entity_id: UUID; doc_type: string; file_name: string; storage_path: string;
  size_bytes: number | null; mime_type: string | null; expiry_date: string | null; uploaded_by: UUID | null; created_at: string;
}
export interface Target { id: UUID; year: number; month: number | null; user_id: UUID | null; target_value: number; gp_target: number | null }
export interface AiDraft {
  id: UUID; kind: string; prompt: string | null; input: unknown; output: string | null; subject: string | null; recipient: string | null;
  status: string; company_id: UUID | null; opportunity_id: UUID | null; created_by: UUID | null; approved_by: UUID | null;
  approved_at: string | null; sent_at: string | null; created_at: string;
}
export interface AuditRow {
  id: number; table_name: string; record_id: UUID | null; action: string; summary: string | null; changed_by: UUID | null;
  changed_at: string; old_data: Record<string, unknown> | null; new_data: Record<string, unknown> | null;
}
