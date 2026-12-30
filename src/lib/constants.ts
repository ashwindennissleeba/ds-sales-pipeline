export interface StageDef { key: string; en: string; ar: string; color: string; probability: number; group: 'open' | 'won' | 'lost' | 'hold' }

export const STAGES: StageDef[] = [
  { key: 'new_lead', en: 'New Lead', ar: 'عميل محتمل جديد', color: '#64748b', probability: 5, group: 'open' },
  { key: 'initial_contact', en: 'Initial Contact', ar: 'التواصل الأولي', color: '#0ea5e9', probability: 10, group: 'open' },
  { key: 'meeting_scheduled', en: 'Meeting Scheduled', ar: 'اجتماع مجدول', color: '#06b6d4', probability: 15, group: 'open' },
  { key: 'vendor_registration', en: 'Vendor Registration', ar: 'تسجيل المورد', color: '#14b8a6', probability: 15, group: 'open' },
  { key: 'prequalification', en: 'Prequalification', ar: 'التأهيل المسبق', color: '#10b981', probability: 20, group: 'open' },
  { key: 'project_identified', en: 'Project Identified', ar: 'تم تحديد المشروع', color: '#22c55e', probability: 20, group: 'open' },
  { key: 'site_survey', en: 'Site Survey', ar: 'مسح الموقع', color: '#84cc16', probability: 30, group: 'open' },
  { key: 'rfq_received', en: 'RFQ / BOQ Received', ar: 'استلام طلب التسعير / جدول الكميات', color: '#eab308', probability: 30, group: 'open' },
  { key: 'estimation', en: 'Estimation', ar: 'التقدير', color: '#f59e0b', probability: 35, group: 'open' },
  { key: 'quotation_submitted', en: 'Quotation Submitted', ar: 'تم تقديم العرض', color: '#f97316', probability: 50, group: 'open' },
  { key: 'revised_quotation', en: 'Revised Quotation', ar: 'عرض سعر معدل', color: '#fb923c', probability: 55, group: 'open' },
  { key: 'negotiation', en: 'Negotiation', ar: 'التفاوض', color: '#8b5cf6', probability: 70, group: 'open' },
  { key: 'awaiting_approval', en: 'Awaiting Approval', ar: 'بانتظار الموافقة', color: '#6366f1', probability: 80, group: 'open' },
  { key: 'po_received', en: 'PO Received', ar: 'استلام أمر الشراء', color: '#2563eb', probability: 95, group: 'won' },
  { key: 'project_awarded', en: 'Project Awarded', ar: 'تمت ترسية المشروع', color: '#16a34a', probability: 100, group: 'won' },
  { key: 'lost', en: 'Lost', ar: 'خسارة', color: '#dc2626', probability: 0, group: 'lost' },
  { key: 'on_hold', en: 'On Hold', ar: 'معلق', color: '#94a3b8', probability: 10, group: 'hold' },
];
export const STAGE_MAP = Object.fromEntries(STAGES.map((s) => [s.key, s])) as Record<string, StageDef>;
export const OPEN_STAGES = STAGES.filter((s) => s.group === 'open').map((s) => s.key);
export const WON_STAGES = ['po_received', 'project_awarded'];

export const WORK_TYPES = ['Interior Fit-out', 'MEP', 'Civil Works', 'General Contracting', 'Joinery', 'Design & Build', 'Maintenance'];
export const PRIORITIES = [
  { key: 'low', en: 'Low', ar: 'منخفضة', cls: 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200' },
  { key: 'medium', en: 'Medium', ar: 'متوسطة', cls: 'bg-sky-100 text-sky-800 dark:bg-sky-900 dark:text-sky-200' },
  { key: 'high', en: 'High', ar: 'عالية', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200' },
  { key: 'critical', en: 'Critical', ar: 'حرجة', cls: 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-200' },
];
export const ACTIVITY_TYPES = [
  { key: 'call', en: 'Call', ar: 'مكالمة' },
  { key: 'meeting', en: 'Meeting', ar: 'اجتماع' },
  { key: 'email', en: 'Email', ar: 'بريد إلكتروني' },
  { key: 'whatsapp', en: 'WhatsApp', ar: 'واتساب' },
  { key: 'site_visit', en: 'Site Visit', ar: 'زيارة موقع' },
  { key: 'tender_submission', en: 'Tender Submission', ar: 'تقديم مناقصة' },
  { key: 'follow_up', en: 'Follow-up', ar: 'متابعة' },
  { key: 'renewal', en: 'Renewal', ar: 'تجديد' },
  { key: 'other', en: 'Other', ar: 'أخرى' },
];
export const CHANNELS = ['call', 'email', 'whatsapp', 'meeting', 'site_visit', 'linkedin', 'letter', 'other'];
export const TENDER_TYPES = ['RFQ', 'BOQ', 'Tender', 'Direct Quotation', 'Design & Build'];
export const TENDER_STATUSES = ['received', 'in_estimation', 'submitted', 'revised', 'won', 'lost', 'cancelled', 'no_bid'];
export const REVISION_STATUSES = ['draft', 'submitted', 'accepted', 'rejected', 'superseded'];
export const VENDOR_STATUSES = ['not_started', 'in_progress', 'submitted', 'under_review', 'approved', 'rejected', 'expired'];
export const COMPANY_STATUSES = ['prospect', 'active', 'inactive', 'blacklisted'];
export const HANDOVER_STATUSES = ['pending', 'in_progress', 'handed_over'];
export const DOC_TYPES = ['RFQ', 'BOQ', 'Drawing', 'Specification', 'Quotation', 'PO', 'Contract', 'Company Profile', 'CR', 'VAT Certificate', 'GOSI', 'Zakat', 'Bank Guarantee', 'Vendor Form', 'Photo', 'Handover', 'Other'];
export const SOURCES = ['Referral', 'LinkedIn', 'Exhibition', 'Cold Call', 'Website', 'Consultant', 'Tender Portal', 'Repeat Client', 'Other'];
export const CITIES = ['Riyadh', 'Jeddah', 'Dammam', 'Al Khobar', 'Dhahran', 'Makkah', 'Madinah', 'NEOM', 'AlUla', 'Abha', 'Tabuk', 'Dubai', 'Abu Dhabi', 'Doha', 'Kuwait City', 'Manama', 'Muscat'];

export const label = (s: string) => s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

export const STATUS_COLORS: Record<string, string> = {
  approved: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200',
  won: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200',
  accepted: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200',
  handed_over: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200',
  active: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200',
  done: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200',
  sent: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200',
  submitted: 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200',
  under_review: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900 dark:text-indigo-200',
  in_progress: 'bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200',
  in_estimation: 'bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200',
  pending: 'bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200',
  pending_approval: 'bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200',
  revised: 'bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-200',
  received: 'bg-sky-100 text-sky-800 dark:bg-sky-900 dark:text-sky-200',
  prospect: 'bg-sky-100 text-sky-800 dark:bg-sky-900 dark:text-sky-200',
  draft: 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200',
  not_started: 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200',
  inactive: 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200',
  superseded: 'bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-300',
  cancelled: 'bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-300',
  no_bid: 'bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-300',
  saved: 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200',
  rejected: 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-200',
  lost: 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-200',
  expired: 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-200',
  blacklisted: 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-200',
};
