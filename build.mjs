// Generates the static pages in public/. Usage: node build.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import c from './site.config.mjs';

const root = new URL('.', import.meta.url);
const icon = (n, cls = '') => {
  const svg = readFileSync(new URL(`src/icons/${n}.svg`, root), 'utf8');
  const inner = svg.replace(/<!--[\s\S]*?-->/g, '').replace(/^[\s\S]*?<svg[^>]*>|<\/svg>\s*$/g, '').replace(/<title>.*?<\/title>/, '').replace(/\s+/g, ' ').trim();
  const brand = ['whatsapp', 'facebook', 'instagram'].includes(n);
  return `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true" ${brand ? 'fill="currentColor"' : 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"'}>${inner}</svg>`;
};
const ltr = (s) => `<bdi dir="ltr">${s}</bdi>`;
const tel = c.phone && `tel:+${c.phone.intl}`;
const wa = c.whatsapp && `https://wa.me/${c.whatsapp.intl}`;
const PHONE_SOON = 'سيُضاف الرقم قريباً', LINK_SOON = 'سيُضاف الرابط قريباً';

// A card without an href is rendered as plain text, so there are no dead links.
const link = ({ href, ic, title, sub, primary }) => {
  const tag = href ? 'a' : 'div';
  const ext = href?.startsWith('http') ? ' target="_blank" rel="noopener"' : '';
  return `<${tag} class="link${primary ? ' primary' : ''}"${href ? ` href="${href}"${ext}` : ''}><span class="tile">${icon(ic)}</span><span class="t"><b>${title}</b><small>${sub}</small></span>${href ? icon('arrow-left', 'go') : ''}</${tag}>`;
};
const L = {
  wa: () => link({ href: wa, ic: 'whatsapp', title: 'حجز موعد عبر واتساب', sub: wa ? 'أسرع طريقة لحجز موعدك' : PHONE_SOON, primary: true }),
  tel: () => link({ href: tel, ic: 'phone', title: 'اتصال بالعيادة', sub: tel ? ltr(c.phone.display) : PHONE_SOON }),
  map: () => link({ href: c.mapUrl, ic: 'map-pin', title: 'موقع العيادة على الخريطة', sub: c.address }),
  ig: () => link({ href: `https://www.instagram.com/${c.instagram}/`, ic: 'instagram', title: 'انستغرام', sub: ltr('@' + c.instagram) }),
  fb: () => link({ href: c.facebookUrl, ic: 'facebook', title: 'فيسبوك', sub: c.facebookUrl ? c.name : LINK_SOON }),
};
const jobsCount = c.jobs.length ? `${c.jobs.length} وظائف متاحة` : 'لا توجد وظائف متاحة حالياً';

const clinicCard = () => `<div class="card"><h2>${c.name}</h2><p class="sub" lang="en" dir="ltr" style="text-align:right">${c.nameEn}</p><p class="sub" style="margin-top:4px">${c.slogan}</p>
<ul class="info"><li>${icon('map-pin')}<span>${c.address}<br>${c.addressDetail}</span></li>
<li>${icon('phone')}<span>${tel ? `<a href="${tel}">${ltr(c.phone.display)}</a>` : `الهاتف: ${PHONE_SOON}`}</span></li>
<li>${icon('whatsapp')}<span>${wa ? `<a href="${wa}" target="_blank" rel="noopener">${ltr(c.whatsapp.display)}</a>` : `واتساب: ${PHONE_SOON}`}</span></li>
<li>${icon('clock')}<span>${c.hours.join('<br>')}</span></li></ul></div>`;
const EMERGENCY = 'عند وجود خطر على الحياة، توجّه فوراً إلى أقرب قسم طوارئ.';
const alert = `<div class="alert">${icon('siren')}<div><b>في حالة الطوارئ</b>${EMERGENCY}</div></div>`;
const booking = () => `<section class="block"><h2>احجز موعدك</h2><p>الحجز عبر واتساب أو بالاتصال بالعيادة. والاستشارة عن بُعد متاحة لمن هم خارج النجف.</p><div class="stack">${L.wa()}${L.tel()}</div></section>`;
const disclaimer = '<p class="note">هذه المعلومات للتثقيف الصحي العام، ولا تُغني عن استشارة الطبيب ولا عن التشخيص الطبي.</p>';
const card = (ic, title, body, id = '') => `<article class="card"${id && ` id="${id}"`}><div class="head"><span class="tile">${icon(ic)}</span><h2>${title}</h2></div>${body}</article>`;
const p = (...xs) => xs.map((x) => `<p>${x}</p>`).join('');
const dots = (...xs) => `<ul class="dots">${xs.map((x) => `<li>${x}</li>`).join('')}</ul>`;
const fold = (title, body, sub, ic) => `<details>
<summary>${ic ? `<span class="tile" style="flex:none">${icon(ic)}</span>` : ''}<span>${title}${sub ? `<small>${sub}</small>` : ''}</span>${icon('chevron-left', 'go')}</summary><div class="body">${body}</div></details>`;

const NAV = [['index', 'الرئيسية'], ['services', 'الخدمات'], ['conditions', 'الحالات'], ['faq', 'الأسئلة الشائعة'], ['about', 'عن العيادة'], ['contact', 'تواصل معنا']];
const FOOT = [...NAV, ['privacy', 'الخصوصية والسرية'], ['jobs', 'الوظائف']];

const home = () => `<header class="hero"><img src="assets/logo.webp" width="512" height="512" alt="شعار عيادة الدكتور علي النوري"><h1>عيادة الدكتور علي النوري</h1><p>عيادة متخصصة في طب المفاصل والفقرات والروماتيزم والتأهيل الطبي</p></header>
<div class="doctor"><p class="role">الطبيب الاختصاصي</p><h2>د. علي حسن النوري</h2><p class="deg">دكتوراه (بورد) في أمراض المفاصل والتأهيل الطبي</p><p class="lat">${ltr('M.B.Ch.B — F.I.B.M.S')}</p></div>
<div class="stack">${L.wa()}
${link({ href: 'services.html#online', ic: 'video', title: 'استشارة عن بُعد', sub: 'من خلال محادثة واتساب' })}
${link({ href: 'services.html', ic: 'heart-handshake', title: 'خدمات العيادة', sub: 'التقييم الأولي، تحديد خطة العلاج، العلاج الطبيعي، التواصل مع الطبيب، المتابعة الدورية' })}
${link({ href: 'conditions.html', ic: 'book-open', title: 'دليل أمراض المفاصل', sub: 'السوفان، التهاب المفاصل، الإصابات الرياضية، الانزلاق الغضروفي، وغيرها' })}
${link({ href: 'scales.html', ic: 'clipboard-list', title: 'مقاييس مفصلية مجانية', sub: 'الهشاشة، آلام الظهر، مقياس الألم' })}
${link({ href: 'faq.html', ic: 'circle-question-mark', title: 'الأسئلة الشائعة', sub: 'الحجز، الزيارة الأولى، المتابعة، العلاج الطبيعي' })}
${L.tel()}${L.map()}${L.ig()}${L.fb()}
${link({ href: 'jobs.html', ic: 'briefcase', title: 'الوظائف الشاغرة', sub: jobsCount })}</div>`;

const DURATION = '<h3>مدة الجلسة</h3><p>لا تُحدَّد بوقت ثابت، بل تستغرق ما يلزم للوصول إلى تشخيص دقيق.</p>';
const services = () => `<div class="stack">
${card('stethoscope', 'التقييم الأولي', p('جلسة يقوم فيها الطبيب المختص بتقييم الحالة وتشخيصها، ووضع خطة علاجية مناسبة قد تشمل العلاج الدوائي وغير الدوائي، ليتم الاتفاق عليها بينك وبين الطبيب.', 'إذا تقرّر أن يكون التدخّل الدوائي جزءاً من الخطة العلاجية، فسيناقش الطبيب معك منافع العلاج، والآثار الجانبية المحتملة، والتداخلات التي قد تحدث عند استخدام أدوية أخرى.') + DURATION)}
${card('video', 'الاستشارة عن بُعد', p('جلسة استشارية تُقدَّم عن بُعد من خلال الوسائل التقنية، باستخدام الصوت أو الفيديو، بطريقة آمنة.', 'الاستشارة عن بُعد متاحة لمن هم خارج النجف، فلا حاجة إلى السفر للحصول على الاستشارة.')
  + '<h3>كيف تتم؟</h3>' + dots(wa ? `تحجز موعدك عبر واتساب على الرقم <a href="${wa}"><b>${ltr(c.whatsapp.display)}</b></a>.` : 'تحجز موعدك عبر واتساب.', 'في الموعد تُعقد الجلسة مع الطبيب بالصوت أو الفيديو.', 'تتم الجلسة عبر Zoom أو Google Meet.', 'يمكن دفع أجور الجلسة عبر كي كارد (Qi Card) أو زين كاش (Zain Cash).')
  + '<h3>لمن تناسب؟</h3>' + dots('من يسكن خارج النجف، في محافظات العراق الأخرى.', 'من يصعب عليه الحضور إلى العيادة بنفسه.')
  + '<h3>متى لا تناسب؟</h3>' + dots('في حالات الطوارئ والخطر على الحياة: توجّه فوراً إلى أقرب قسم طوارئ.') + DURATION, 'online')}
${card('dumbbell', 'العلاج الطبيعي', p('يساعد العلاج الطبيعي على تخفيف الألم وتحسين حركة المفاصل وتقوية العضلات المحيطة بها، ويكون عن طريق جلسات متعددة حسب الحالة.', 'يحدد الطبيب الحاجة إليه ضمن خطة العلاج بعد تقييم حالتك.'))}
${card('pill', 'متابعة العلاج الدوائي', p('مراجعات متابعة مع الطبيب لتقييم الاستجابة للعلاج، وضبط الجرعات عند الحاجة، ومناقشة أي آثار جانبية.'))}
${card('clipboard-list', 'الاستبيانات والمقاييس', p('تُملأ فيها بعض الاستبيانات والمقاييس المعتمدة علمياً للمساعدة في تقييم الحالة وتشخيصها، ومتابعة الأعراض وتقدّم العلاج. ويقوم المراجع بملئها بمساعدة موظفي العيادة.'))}
</div>${booking()}`;

// General patient education; to be reviewed by Dr Ali before launch.
const cond = (title, sub, what, signs, when) => fold(title, `<p>${what}</p><h3>أبرز العلامات</h3>${dots(...signs)}<h3>متى تراجع الطبيب؟</h3><p>${when}</p>`, sub, 'book-open');
const conditions = () => `<div class="stack">
${cond('السوفان (الفصال العظمي)', 'تآكل تدريجي في غضروف المفصل', 'حالة شائعة يتآكل فيها غضروف المفصل تدريجياً، وتصيب غالباً الركبتين والوركين واليدين والعمود الفقري، ويزداد احتمالها مع التقدم في العمر وزيادة الوزن والإصابات السابقة.', ['ألم يزداد مع الحركة ويخف مع الراحة', 'تيبّس قصير بعد الجلوس أو عند الاستيقاظ', 'صوت طقطقة أو نقص في مدى الحركة'], 'إذا استمر الألم أو بدأ يحدّ من المشي أو الأعمال اليومية.')}
${cond('التهاب المفاصل', 'ألم وتورم وتيبّس في مفصل أو أكثر', 'مجموعة أمراض يلتهب فيها المفصل، منها التهاب المفاصل الرثوي (الروماتويد) الذي يهاجم فيه الجهاز المناعي بطانة المفاصل. ويساعد التشخيص المبكر على حماية المفاصل.', ['تورم أو سخونة أو ألم في المفاصل', 'تيبّس صباحي يستمر أكثر من نصف ساعة', 'تعب عام مع أعراض المفاصل'], 'إذا استمر تورم المفاصل أو تيبّسها عدة أسابيع. أما المفصل المتورم الساخن فجأة مع حمّى فيحتاج إلى مراجعة عاجلة.')}
${cond('الإصابات الرياضية', 'التواء أو شد أو تمزق أثناء النشاط', 'إصابات تصيب الأربطة أو العضلات أو الأوتار أو الغضاريف أثناء التمرين، بسبب حركة مفاجئة أو إجهاد متكرر.', ['ألم مفاجئ أثناء الحركة أو بعدها', 'تورم أو كدمات', 'ضعف أو عدم ثبات في المفصل'], 'إذا لم تتحسن الإصابة خلال أيام. وراجع الطوارئ إذا تعذّر تحميل الوزن على الطرف أو ظهر تشوّه فيه.')}
${cond('الانزلاق الغضروفي', 'ضغط على العصب مع ألم في الظهر أو الرقبة', 'يبرز فيه جزء من القرص الموجود بين الفقرات، وقد يضغط على عصب مجاور فيسبب ألماً يمتد إلى الساق أو الذراع.', ['ألم في الظهر أو الرقبة يمتد إلى الطرف', 'خدر أو تنميل', 'ضعف في عضلات الطرف'], 'إذا امتد الألم إلى الطرف أو لم يتحسن. وتوجّه فوراً إلى الطوارئ عند فقدان السيطرة على البول أو البراز، أو خدر المنطقة بين الفخذين، أو ضعف متزايد في الساقين.')}
</div>${alert}${booking()}${disclaimer}`;

const scales = () => `<div class="stack">${card('activity', 'مقياس الألم', `<p>حرّك المؤشر إلى الرقم الذي يصف شدة ألمك الآن، من 0 إلى 10.</p><div class="pain"><output id="pain-value" for="pain-range">0</output><p id="pain-label" aria-live="polite">لا ألم</p><input id="pain-range" type="range" min="0" max="10" value="0" aria-label="شدة الألم من 0 إلى 10"><div class="ends"><span>0 لا ألم</span><span>10 أسوأ ألم</span></div></div><p class="soon" style="margin-top:12px">لا يحفظ الموقع هذه النتيجة ولا يرسلها. دوّن الرقم وأخبر به طبيبك.</p>`)}
${card('clipboard-list', 'مقياس الهشاشة', '<p class="soon">قيد الإعداد.</p>')}${card('clipboard-list', 'مقياس آلام الظهر', '<p class="soon">قيد الإعداد.</p>')}</div>${booking()}${disclaimer}
<script>(()=>{const r=document.getElementById('pain-range'),v=document.getElementById('pain-value'),l=document.getElementById('pain-label'),u=()=>{const n=+r.value;v.textContent=n;l.textContent=n===0?'لا ألم':n<4?'ألم خفيف':n<7?'ألم متوسط':'ألم شديد'};r.addEventListener('input',u);u()})()</script>`;

const FAQ = [
  ['كيف أحجز موعداً؟', wa ? `عبر واتساب على الرقم ${ltr(c.whatsapp.display)}، وهي أسرع طريقة، أو بالاتصال بالعيادة.` : 'عبر واتساب، وهي أسرع طريقة، أو بالاتصال بالعيادة.'],
  ['ماذا يحدث في الزيارة الأولى؟', 'يقيّم الطبيب حالتك ويشخّصها، وقد تملأ بعض الاستبيانات والمقاييس بمساعدة موظفي العيادة. ثم توضع خطة علاجية قد تشمل العلاج الدوائي وغير الدوائي، ويتم الاتفاق عليها بينك وبين الطبيب.'],
  ['كم تستغرق الجلسة؟', 'لا تُحدَّد بوقت ثابت، بل تستغرق ما يلزم للوصول إلى تشخيص دقيق.'],
  ['كيف تتم المتابعة؟', 'من خلال مراجعات دورية مع الطبيب لتقييم الاستجابة للعلاج، وضبط الجرعات عند الحاجة، ومناقشة أي آثار جانبية.'],
  ['هل تقدّم العيادة العلاج الطبيعي؟', 'نعم، العلاج الطبيعي من خدمات العيادة، ويحدد الطبيب الحاجة إليه ضمن خطة العلاج بعد تقييم حالتك.'],
  ['هل تتوفر استشارة عن بُعد؟', 'نعم، بالصوت أو الفيديو عبر Zoom أو Google Meet لمن هم خارج النجف أو يصعب عليهم الحضور. ويتم الحجز عبر واتساب.'],
  ['كيف أدفع أجور الاستشارة عن بُعد؟', 'يمكن الدفع عبر كي كارد (Qi Card) أو زين كاش (Zain Cash).'],
  ['ما مواعيد عمل العيادة؟', c.hours.join('، و') + '.'],
  ['أين تقع العيادة؟', `في ${c.address}، ${c.addressDetail}.`],
];
const faq = () => `<div class="stack">${FAQ.map(([q, a]) => fold(q, p(a))).join('')}</div>${alert}${booking()}`;

const about = () => `<div class="stack">${card('stethoscope', 'الطبيب', p('د. علي حسن النوري، دكتوراه (بورد) في أمراض المفاصل والتأهيل الطبي.', ltr('M.B.Ch.B — F.I.B.M.S')))}
${card('heart-handshake', 'نهجنا في العلاج', p('تبدأ الرعاية بتقييم يفهم فيه الطبيب حالتك ويشخّصها، ثم توضع خطة علاجية يتم الاتفاق عليها بينك وبين الطبيب.', 'قد تجمع الخطة بين العلاج الدوائي وغير الدوائي حسب الحالة، وتستعين العيادة باستبيانات ومقاييس معتمدة علمياً للمساعدة في التشخيص ومتابعة التقدّم.'))}
${L.map()}</div>${booking()}`;

const contact = () => `${clinicCard()}<div class="stack" style="margin-top:12px">${L.map()}</div>${alert}${booking()}<section class="block"><h2>تابع العيادة</h2><div class="stack">${L.ig()}${L.fb()}</div></section>`;

const privacy = () => `<div class="stack">${card('heart-handshake', 'سرية معلوماتك', p('ما تشاركه مع طبيبك يبقى سرياً، فالسرية أساس من أخلاقيات المهنة الطبية. ولا تُشارَك معلوماتك مع أي جهة دون موافقتك، إلا في الحالات التي يفرضها القانون.'))}
${card('clipboard-list', 'ما الذي يجمعه الموقع؟', p('لا يطلب هذا الموقع أي معلومات صحية أو بيانات دفع، ولا يستخدم أدوات إحصاء أو إعلانات. ونتيجة مقياس الألم تبقى على جهازك ولا تُرسل.'))}
${card('whatsapp', 'الحجز عبر واتساب', p('تمر رسائل واتساب عبر خدمة واتساب نفسها وتخضع لسياسة الخصوصية الخاصة بها.'))}</div>`;

const jobs = () => c.jobs.length ? `<div class="stack">${c.jobs.map((j) => card('briefcase', j.title, p(j.text))).join('')}</div>` : `<div class="stack">${card('briefcase', '0 وظائف متاحة', p('لا توجد وظائف شاغرة حالياً. تُنشر الوظائف الجديدة في هذه الصفحة.'))}</div>`;

const PAGES = [
  ['index', 'عيادة الدكتور علي النوري لأمراض المفاصل في النجف', 'عيادة متخصصة في طب المفاصل والفقرات والروماتيزم والتأهيل الطبي في النجف الأشرف.', home],
  ['services', 'خدمات صحة المفاصل', 'ما تقدّمه عيادة الدكتور علي النوري لمراجعيها.', services],
  ['conditions', 'دليل أمراض المفاصل', 'معلومات مبسّطة عن أمراض شائعة: ما هي، وما علاماتها، ومتى تراجع الطبيب.', conditions],
  ['scales', 'مقاييس مفصلية مجانية', 'مقاييس بسيطة تساعدك على وصف حالتك لطبيبك.', scales],
  ['faq', 'الأسئلة الشائعة', 'الحجز، الزيارة الأولى، المتابعة، العلاج الطبيعي.', faq],
  ['about', 'عن العيادة', `عيادة متخصصة في طب المفاصل والفقرات والروماتيزم والتأهيل الطبي في ${c.address}.`, about],
  ['contact', 'تواصل معنا', 'احجز موعدك عبر واتساب أو بالهاتف، أو زر العيادة في شارع الكليدار بالنجف الأشرف. وإذا كنت خارج النجف يمكنك حجز استشارة عن بُعد.', contact],
  ['privacy', 'الخصوصية والسرية', 'كيف تتعامل العيادة وهذا الموقع مع معلوماتك.', privacy],
  ['jobs', 'الوظائف الشاغرة', 'فرص الانضمام إلى فريق العيادة.', jobs],
];
const url = (id) => `${id}.html`;
for (const [id, title, desc, body] of PAGES) {
  const isHome = id === 'index';
  const head = isHome ? '' : `<header class="top"><a href="index.html"><img src="assets/logo.webp" width="64" height="64" alt="عيادة الدكتور علي النوري، الرئيسية"></a><nav aria-label="القائمة">${NAV.map(([n, t]) => `<a href="${url(n)}"${n === id ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</nav></header><div class="crumb"><a href="index.html">الرئيسية</a>${icon('chevron-left')}<b>${title}</b></div><h1 id="main">${title}</h1><p class="lead">${desc}</p>`;
  const bar = tel || wa ? `<div class="bar">${wa ? `<a class="wa" href="${wa}">${icon('whatsapp')}احجز عبر واتساب</a>` : ''}${tel ? `<a href="${tel}">${icon('phone')}اتصال</a>` : ''}</div>` : '';
  writeFileSync(new URL(`public/${id}.html`, root), `<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${title}${isHome ? '' : ' | عيادة الدكتور علي النوري'}</title><meta name="description" content="${desc}"><meta name="theme-color" content="#f9fafa">
<link rel="icon" href="assets/favicon.png"><link rel="apple-touch-icon" href="assets/apple-touch-icon.png"><link rel="preload" as="font" type="font/woff2" href="assets/fonts/plex-arabic-400.woff2" crossorigin><link rel="stylesheet" href="assets/style.css"></head>
<body${bar ? ' class="has-bar"' : ''}>
<svg class="wave" viewBox="0 0 1200 160" preserveAspectRatio="none" fill="none" aria-hidden="true"><path d="M-20 120C260 160 420 90 640 50S1020 0 1220 40" stroke="url(#g)" stroke-width="28"/><defs><linearGradient id="g"><stop stop-color="#a7b9a8"/><stop offset="1" stop-color="#4c5366"/></linearGradient></defs></svg>
<main>
${head}
${body()}
<footer><svg class="squiggle" viewBox="0 0 160 16" fill="none" aria-hidden="true"><path d="M0 11C24 9 32 2 54 4s28 10 50 8 28-12 56-8" stroke="url(#s)" stroke-width="2"/><defs><linearGradient id="s"><stop stop-color="#a7b9a8"/><stop offset="1" stop-color="#4c5366"/></linearGradient></defs></svg>
${clinicCard()}
<p class="foot-alert"><b>في حالة الطوارئ:</b> ${EMERGENCY}</p>
<nav class="foot-nav" aria-label="روابط الموقع">${FOOT.map(([n, t]) => `<a href="${url(n)}">${t}</a>`).join('')}</nav><p class="copy">© ${new Date().getFullYear()} عيادة الدكتور علي النوري</p></footer>
</main>${bar}</body></html>
`);
}
console.log(`Built ${PAGES.length} pages`);
