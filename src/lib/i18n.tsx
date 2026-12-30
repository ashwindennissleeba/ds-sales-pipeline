import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

type Lang = 'en' | 'ar';
type Dict = Record<string, [string, string]>; // key: [en, ar]

const D: Dict = {
  appName: ['Dennis Sleeba Sales Pipeline', 'دينيس سليبا لإدارة المبيعات'],
  tagline: ['Connect. Follow Up. Convert. Grow.', 'تواصل. تابع. حوّل. انمُ.'],
  // navigation
  dashboard: ['Dashboard', 'لوحة التحكم'],
  pipeline: ['Pipeline', 'مسار المبيعات'],
  clients: ['Clients', 'العملاء'],
  opportunities: ['Opportunities', 'الفرص'],
  tenders: ['Tenders & Quotations', 'المناقصات وعروض الأسعار'],
  followUps: ['Follow-ups', 'المتابعات'],
  calendar: ['Calendar', 'التقويم'],
  forecast: ['Forecast & Targets', 'التوقعات والأهداف'],
  vendors: ['Vendor Registrations', 'تسجيلات الموردين'],
  awards: ['Awards & Handover', 'الترسية والتسليم'],
  reports: ['Reports', 'التقارير'],
  assistant: ['AI Assistant', 'المساعد الذكي'],
  settings: ['Settings', 'الإعدادات'],
  // actions
  add: ['Add', 'إضافة'], new: ['New', 'جديد'], save: ['Save', 'حفظ'], cancel: ['Cancel', 'إلغاء'], delete: ['Delete', 'حذف'],
  edit: ['Edit', 'تعديل'], close: ['Close', 'إغلاق'], search: ['Search', 'بحث'], filters: ['Filters', 'التصفية'],
  clear: ['Clear', 'مسح'], export: ['Export', 'تصدير'], import: ['Import', 'استيراد'], apply: ['Apply', 'تطبيق'],
  bulkEdit: ['Bulk edit', 'تعديل جماعي'], selected: ['selected', 'محدد'], all: ['All', 'الكل'], view: ['View', 'عرض'],
  signOut: ['Sign out', 'تسجيل الخروج'], signIn: ['Sign in', 'تسجيل الدخول'], loading: ['Loading…', 'جارٍ التحميل…'],
  markDone: ['Mark done', 'تم الإنجاز'], snooze: ['Snooze 1 day', 'تأجيل يوم'], upload: ['Upload', 'رفع'],
  approve: ['Approve', 'موافقة'], reject: ['Reject', 'رفض'], send: ['Send', 'إرسال'], generate: ['Generate', 'إنشاء'],
  searchPlaceholder: ['Search clients, contacts, projects, tenders…', 'ابحث عن العملاء، جهات الاتصال، المشاريع، المناقصات…'],
  // KPIs
  totalLeads: ['Total Leads', 'إجمالي العملاء المحتملين'],
  activeOpps: ['Active Opportunities', 'الفرص النشطة'],
  pipelineValue: ['Pipeline Value', 'قيمة المسار'],
  weightedForecast: ['Weighted Forecast', 'التوقع المرجّح'],
  salesTarget: ['Sales Target (YTD)', 'هدف المبيعات (منذ بداية العام)'],
  projectsWon: ['Projects Won', 'المشاريع الفائزة'],
  projectsLost: ['Projects Lost', 'المشاريع الخاسرة'],
  conversionRate: ['Conversion Rate', 'معدل التحويل'],
  wonValue: ['Won Value', 'قيمة المشاريع الفائزة'],
  overdue: ['Overdue', 'متأخر'], today: ['Today', 'اليوم'], upcoming: ['Upcoming', 'القادمة'], completed: ['Completed', 'مكتمل'],
  // fields
  company: ['Company', 'الشركة'], brand: ['Brand', 'العلامة التجارية'], category: ['Category', 'الفئة'], stage: ['Stage', 'المرحلة'],
  value: ['Value', 'القيمة'], probability: ['Probability', 'الاحتمالية'], priority: ['Priority', 'الأولوية'], owner: ['Owner', 'المسؤول'],
  status: ['Status', 'الحالة'], location: ['Location', 'الموقع'], contact: ['Contact', 'جهة الاتصال'], contacts: ['Contacts', 'جهات الاتصال'],
  nextFollowUp: ['Next follow-up', 'المتابعة التالية'], expectedAward: ['Expected award', 'الترسية المتوقعة'],
  documents: ['Documents', 'المستندات'], activities: ['Activities', 'الأنشطة'], history: ['History', 'السجل'],
  communication: ['Communication history', 'سجل التواصل'], notes: ['Notes', 'ملاحظات'], details: ['Details', 'التفاصيل'],
  // misc
  lightMode: ['Light mode', 'الوضع الفاتح'], darkMode: ['Dark mode', 'الوضع الداكن'], language: ['العربية', 'English'],
  noData: ['Nothing here yet', 'لا توجد بيانات بعد'], sampleBanner: ['Your workspace is empty. Load sample data to explore, then remove it anytime from Settings.', 'مساحة العمل فارغة. حمّل بيانات تجريبية للاستكشاف ثم احذفها من الإعدادات.'],
  loadSample: ['Load sample data', 'تحميل بيانات تجريبية'],
};

interface I18nCtx { lang: Lang; dir: 'ltr' | 'rtl'; t: (k: string) => string; setLang: (l: Lang) => void; pick: (en: string, ar?: string | null) => string }
const Ctx = createContext<I18nCtx>(null as unknown as I18nCtx);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => (localStorage.getItem('ds-lang') as Lang) || 'en');
  const dir = lang === 'ar' ? 'rtl' : 'ltr';
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
    try { localStorage.setItem('ds-lang', lang); } catch { /* storage unavailable */ }
  }, [lang, dir]);
  const t = (k: string) => { const e = D[k]; if (!e) return k; return lang === 'ar' ? e[1] : e[0]; };
  const pick = (en: string, ar?: string | null) => (lang === 'ar' && ar ? ar : en);
  return <Ctx.Provider value={{ lang, dir, t, setLang: setLangState, pick }}>{children}</Ctx.Provider>;
}
export const useI18n = () => useContext(Ctx);
