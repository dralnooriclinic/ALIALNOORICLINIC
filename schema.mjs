// Single description of everything editable. The server validates with it and the dashboard draws its forms from it.
import { FONTS } from './fonts.mjs';

export const ICONS = {
  whatsapp: 'واتساب', phone: 'هاتف', video: 'فيديو', 'message-circle': 'محادثة', 'map-pin': 'موقع', calendar: 'تقويم', clock: 'ساعة',
  stethoscope: 'سماعة طبيب', 'heart-handshake': 'رعاية', 'heart-pulse': 'نبض', activity: 'نشاط', bone: 'عظم', dumbbell: 'تمارين', hand: 'يد',
  footprints: 'قدم', accessibility: 'تأهيل', pill: 'دواء', syringe: 'حقنة', 'clipboard-list': 'استبيان', 'book-open': 'كتاب',
  'circle-question-mark': 'سؤال', 'shield-check': 'خصوصية', briefcase: 'وظائف', 'user-round': 'شخص', users: 'فريق', link: 'رابط',
  instagram: 'انستغرام', facebook: 'فيسبوك', tiktok: 'تيك توك',
};
export const ACTIONS = {
  whatsapp: 'يفتح واتساب', phone: 'يتصل بالعيادة', map: 'يفتح الخريطة', instagram: 'يفتح انستغرام', facebook: 'يفتح فيسبوك', tiktok: 'يفتح تيك توك',
  online: 'خدمة الاستشارة عن بُعد', services: 'صفحة الخدمات', conditions: 'صفحة الحالات', scales: 'صفحة المقاييس', faq: 'صفحة الأسئلة',
  about: 'صفحة عن العيادة', contact: 'صفحة التواصل', privacy: 'صفحة الخصوصية', jobs: 'صفحة الوظائف', url: 'رابط آخر', none: 'بدون رابط',
};
const RICH = 'سطر فارغ = فقرة جديدة. ابدأ السطر بـ «- » لنقطة، أو «## » لعنوان صغير.';
const t = (k, l, x = {}) => ({ k, l, t: 'text', max: 200, ...x });
const long = (k, l, x = {}) => ({ k, l, t: 'long', max: 6000, ...x });
const show = (l = 'ظاهر في الموقع') => ({ k: 'show', l, t: 'bool' });
const icon = { k: 'icon', l: 'الأيقونة', t: 'select', opts: ICONS };
const list = (k, l, title, fields, x = {}) => ({ k, l, t: 'list', max: 60, title, fields, ...x });
const page = (...more) => [show('إظهار هذه الصفحة'), t('nav', 'الاسم في القائمة', { max: 40 }), t('title', 'عنوان الصفحة'), long('intro', 'المقدمة', { max: 600 }), ...more];
const cards = (l, extra = []) => list('items', l, 'title', [show(), icon, t('title', 'العنوان'), long('body', 'النص', { hint: RICH }), ...extra]);

const names = Object.fromEntries(Object.entries(FONTS).map(([k, v]) => [k, v.l]));
const WEIGHTS = { w300: 'خفيف', w400: 'عادي', w500: 'متوسط', w600: 'شبه عريض', w700: 'عريض', w800: 'عريض جداً' };
const range = (k, l, def, min, max, step, unit) => ({ k, l, t: 'range', def, min, max, step, unit });
const pick = (k, l, def, opts, x = {}) => ({ k, l, t: 'select', def, opts, ...x });
const FONT_FIELDS = [
  pick('body', 'خط النصوص', 'plex', names), pick('heading', 'خط العناوين', 'same', { same: 'نفس خط النصوص', ...names }),
  range('size', 'حجم الخط العام', 15, 13, 20, 0.5, 'px'), range('headingSize', 'حجم العناوين', 100, 80, 150, 5, '%'),
  range('buttonSize', 'حجم عناوين الأزرار والأسئلة', 100, 85, 135, 5, '%'), range('smallSize', 'حجم النصوص الصغيرة', 100, 90, 130, 5, '%'),
  pick('weight', 'سماكة النصوص', 'w400', WEIGHTS), pick('headingWeight', 'سماكة العناوين', 'w700', WEIGHTS),
  pick('buttonWeight', 'سماكة عناوين الأزرار والأسئلة', 'w700', WEIGHTS, { hint: 'بعض الخطوط لا تتضمن كل السماكات، فيُعرض أقرب المتوفر.' }),
  range('lineHeight', 'المسافة بين الأسطر', 1.65, 1.3, 2.2, 0.05, ''),
  pick('align', 'محاذاة الفقرات', 'start', { start: 'إلى اليمين', justify: 'ضبط من الجانبين' }),
  pick('tone', 'لون النصوص', 'theme', { theme: 'حسب لون الموقع', dark: 'أغمق', black: 'أسود' }),
];
export const FONT_DEFAULTS = Object.fromEntries(FONT_FIELDS.map((f) => [f.k, f.def]));

export const SCHEMA = [
  { id: 'clinic', l: 'التواصل والدوام', help: 'تُستخدم هذه البيانات في كل صفحات الموقع.', fields: [
    t('shortName', 'اسم العيادة المختصر'), t('name', 'الاسم الكامل'), t('nameEn', 'الاسم بالإنكليزية'), t('slogan', 'الشعار النصي'),
    t('phone', 'رقم الهاتف', { t: 'phone' }), t('whatsapp', 'رقم واتساب', { t: 'phone' }),
    t('address', 'العنوان'), t('addressDetail', 'تفاصيل العنوان'), t('mapUrl', 'رابط خرائط Google', { t: 'url' }),
    long('hours', 'مواعيد العمل', { max: 400, hint: 'كل سطر يظهر في سطر مستقل.' }),
    t('instagram', 'رابط انستغرام', { t: 'url' }), t('facebook', 'رابط فيسبوك', { t: 'url' }), t('tiktok', 'رابط تيك توك', { t: 'url' }),
  ] },
  { id: 'home', l: 'الصفحة الرئيسية', fields: [
    t('title', 'العنوان الرئيسي'), t('tagline', 'الوصف تحت العنوان', { max: 300 }),
    list('doctors', 'الأطباء', 'name', [show(), t('role', 'الصفة'), t('name', 'الاسم'), t('degree', 'الشهادة'), t('latin', 'الاختصارات أو الاسم بالإنكليزية')]),
    list('cards', 'أزرار الصفحة الرئيسية', 'title', [show(), icon, t('title', 'العنوان'), t('sub', 'النص الصغير', { max: 300, hint: 'يمكن كتابة {phone} أو {whatsapp} أو {address} أو {jobs}.' }), { k: 'action', l: 'عند الضغط', t: 'select', opts: ACTIONS }, t('url', 'الرابط (عند اختيار «رابط آخر»)', { t: 'url' }), { k: 'primary', l: 'زر بارز بلون الموقع', t: 'bool' }]),
  ] },
  { id: 'services', l: 'الخدمات', fields: page(cards('الخدمات', [{ k: 'online', l: 'هذه هي خدمة الاستشارة عن بُعد', t: 'bool' }])) },
  { id: 'conditions', l: 'دليل الأمراض', fields: page(list('items', 'الأمراض', 'title', [show(), t('title', 'اسم المرض'), t('summary', 'وصف قصير'), long('body', 'الشرح', { hint: RICH })])) },
  { id: 'scales', l: 'المقاييس', fields: page({ k: 'pain', l: 'إظهار مقياس الألم التفاعلي (0–10)', t: 'bool' }, t('painTitle', 'عنوان مقياس الألم'), long('painText', 'تعليمات مقياس الألم', { max: 600 }), cards('مقاييس أخرى')) },
  { id: 'faq', l: 'الأسئلة الشائعة', fields: page(list('items', 'الأسئلة', 'q', [show(), t('q', 'السؤال', { max: 300 }), long('a', 'الجواب', { hint: 'تُستبدل {phone} و{whatsapp} و{hours} و{address} ببيانات العيادة تلقائياً.' })])) },
  { id: 'about', l: 'عن العيادة', fields: page(cards('الأقسام')) },
  { id: 'contact', l: 'صفحة التواصل', fields: page() },
  { id: 'privacy', l: 'الخصوصية', fields: page(cards('الأقسام')) },
  { id: 'jobs', l: 'الوظائف', fields: page(t('empty', 'النص عند عدم وجود وظائف', { max: 300 }), list('items', 'الوظائف', 'title', [show(), t('title', 'اسم الوظيفة'), long('body', 'التفاصيل وطريقة التقديم', { hint: RICH })])) },
  { id: 'common', l: 'نصوص مشتركة', help: 'نصوص تتكرر في أكثر من صفحة.', fields: [
    t('bookingTitle', 'عنوان قسم الحجز'), long('bookingText', 'نص قسم الحجز', { max: 600 }), t('waTitle', 'زر واتساب'), t('waSub', 'النص الصغير لزر واتساب'), t('telTitle', 'زر الاتصال'), t('mapTitle', 'زر الخريطة'), t('followTitle', 'عنوان حسابات التواصل'),
    t('emergencyTitle', 'عنوان الطوارئ'), long('emergencyText', 'نص الطوارئ', { max: 600 }), long('disclaimer', 'التنبيه الطبي', { max: 600 }),
    t('soon', 'النص عند نقص رقم أو رابط'), t('copyright', 'سطر الحقوق'),
    t('seoTitle', 'عنوان الموقع في Google'), long('seoText', 'وصف الموقع في Google', { max: 320 }),
  ] },
  { id: 'fonts', l: 'الخطوط', help: 'تتغير العيّنة أدناه مباشرة، ولا يتغير الموقع قبل النشر.', fields: FONT_FIELDS },
  { id: 'theme', l: 'الشعار والألوان', fields: [
    { k: 'logo', l: 'الشعار', t: 'image' },
    { k: 'primary', l: 'اللون الأساسي', t: 'color' }, { k: 'accent', l: 'اللون الثانوي', t: 'color' }, { k: 'background', l: 'لون الخلفية', t: 'color' },
  ] },
];

const digits = (s) => s.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
// Local Iraqi numbers (07…) become 9647…; returns '' when it is not a usable phone number.
export const intl = (s) => {
  let d = digits(String(s)).replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2); else if (d.startsWith('0')) d = '964' + d.slice(1);
  return /^\d{9,15}$/.test(d) ? d : '';
};

function check(f, v, d, path, errors) {
  if (v === undefined) return structuredClone(d);
  const bad = (m) => { errors.push(`${path}: ${m}`); return d; };
  switch (f.t) {
    case 'bool': return v === true;
    case 'color': return /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : bad('لون غير صالح');
    case 'select': return Object.hasOwn(f.opts, v) ? v : bad('خيار غير صالح');
    case 'range': return typeof v === 'number' && v >= f.min && v <= f.max ? +(f.min + Math.round((v - f.min) / f.step) * f.step).toFixed(2) : bad('قيمة غير صالحة');
    case 'image': return v === '' || /^\/uploads\/logo-[0-9a-f]{16}\.(png|jpg|webp)$/.test(v) ? v : bad('صورة غير صالحة');
    case 'list': {
      if (!Array.isArray(v)) return bad('قائمة غير صالحة');
      if (v.length > f.max) return bad(`الحد الأقصى ${f.max}`);
      return v.map((it, i) => Object.fromEntries(f.fields.map((g) => [g.k, check(g, it?.[g.k], blank(g), `${path} (${i + 1}) › ${g.l}`, errors)])));
    }
  }
  if (typeof v !== 'string') return bad('نص غير صالح');
  let s = v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f]/g, ' ').trim();
  if (f.t !== 'long') s = s.replace(/\n+/g, ' ');
  if (s.length > f.max && f.t !== 'url') return bad(`النص أطول من ${f.max} حرف`);
  if (f.t === 'phone' && s && !intl(s)) return bad('رقم غير صالح، مثال: 078 26 500 600');
  if (f.t === 'url' && s) {
    if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
    try { const u = new URL(s); if (!u.hostname.includes('.') || s.length > 1000) throw 0; s = u.href; } catch { return bad('رابط غير صالح'); }
  }
  return s;
}
export const blank = (f) => ({ bool: f.k === 'show', color: '#4c5366', select: f.k === 'icon' ? 'stethoscope' : 'none', list: [] }[f.t] ?? '');

export function validate(input, defaults) {
  const errors = [];
  const value = Object.fromEntries(SCHEMA.map((s) => [s.id, Object.fromEntries(s.fields.map((f) => [f.k, check(f, input?.[s.id]?.[f.k], defaults[s.id][f.k], `${s.l} › ${f.l}`, errors)]))]));
  return { value, errors };
}
