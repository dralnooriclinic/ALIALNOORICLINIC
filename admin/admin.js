import { SCHEMA, BUILT_IN, PAGE_FIELDS, PLACES, FONT_DEFAULTS, blank, newPage } from '/admin/schema.mjs';
import { FONTS, fontVars } from '/admin/fonts.mjs';

const app = document.getElementById('app');
let content, saved, rev, section = 'clinic', persistent = true, openItems = new WeakSet(), uid = 0;

// All text goes in through textContent/value, never as HTML.
function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v);
  }
  e.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false));
  return e;
}
const btn = (text, onclick, cls = '', props = {}) => el('button', { type: 'button', className: `btn ${cls}`, onclick, ...props }, text);
let toastTimer;
function toast(text, bad) {
  const t = document.getElementById('toast');
  t.textContent = text; t.className = bad ? 'on bad' : 'on';
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.className = ''; }, bad ? 7000 : 3000);
}
async function api(method, path, body) {
  const raw = body instanceof Blob;
  let r;
  try { r = await fetch('/api/' + path, { method, headers: body && !raw ? { 'content-type': 'application/json' } : {}, body: raw ? body : body && JSON.stringify(body) }); }
  catch { throw new Error('تعذّر الاتصال. تحقق من الإنترنت ثم حاول مجدداً.'); }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(data.error || 'حدث خطأ. حاول مجدداً.'), { status: r.status });
  return data;
}
// Runs an action with the button disabled and shows any error.
const run = (fn) => async (ev) => {
  const b = ev?.currentTarget; if (b) b.disabled = true;
  try { await fn(ev); } catch (e) { toast(e.message, true); } finally { if (b) b.disabled = false; }
};
const isDirty = () => JSON.stringify(content) !== saved;
// ---- drafts: every change is saved on the server shortly after typing stops, and stays private until published.
let draftTag = '', draftJson, draftTimer, sending = null, problem = '', stopped = false;
const unsaved = () => content && JSON.stringify(content) !== draftJson;
function touch() {
  drawNav();
  const s = document.getElementById('status'); if (!s) return;
  const d = isDirty();
  s.textContent = problem || (!d ? 'كل التعديلات منشورة' : unsaved() ? 'جارٍ حفظ المسودة…' : 'المسودة محفوظة ولم تُنشر بعد');
  s.className = problem ? 'status bad' : d ? 'status dirty' : 'status';
  document.getElementById('save').disabled = !d;
  document.getElementById('discard').hidden = !d;
  if (unsaved() && !stopped) schedule(1200);
}
function schedule(ms) { clearTimeout(draftTimer); draftTimer = setTimeout(saveDraft, ms); }
async function saveDraft() {
  clearTimeout(draftTimer);
  if (sending) return sending;
  if (!unsaved() || stopped) return;
  const json = JSON.stringify(content);
  sending = api('PUT', 'draft', { rev, draft: draftTag, content }).then((r) => { draftTag = r.tag; draftJson = json; problem = ''; }, (e) => {
    problem = e.status === 409 ? e.message : e.status === 401 ? 'انتهت الجلسة. اضغط «نشر» لتسجيل الدخول والمتابعة.' : 'لم تُحفظ المسودة. ستُعاد المحاولة…';
    stopped = e.status === 409 || e.status === 401;
    if (!stopped) schedule(5000);
  });
  await sending; sending = null;
  if (!problem || stopped) touch();
  else { const s = document.getElementById('status'); if (s) { s.textContent = problem; s.className = 'status bad'; } }
}
document.addEventListener('visibilitychange', () => { if (document.hidden) saveDraft(); });
addEventListener('beforeunload', (e) => { if (unsaved()) { saveDraft(); e.preventDefault(); } });

// ---- login
function loginView(state, setup = !state.hasPassword) {
  const msg = el('p', { className: 'error', hidden: true, role: 'alert' });
  const field = (l, name, type, ac) => { const id = 'i' + ++uid; return el('div', { className: 'f' }, el('label', { htmlFor: id }, l), el('input', { id, name, type, autocomplete: ac, required: true, dir: 'ltr' })); };
  const submit = async (ev) => {
    ev.preventDefault();
    const d = Object.fromEntries(new FormData(ev.target)), b = ev.target.querySelector('.main');
    msg.hidden = true; b.disabled = true;
    try {
      if (setup && d.password !== d.again) throw new Error('كلمتا المرور غير متطابقتين.');
      await api('POST', setup ? 'setup' : 'login', setup ? { code: d.code, password: d.password } : { password: d.password });
      await start();
    } catch (e) { msg.textContent = e.message; msg.hidden = false; b.disabled = false; }
  };
  app.replaceChildren(el('div', { className: 'login' }, el('img', { src: '/assets/logo.webp', alt: '' }), el('h1', {}, setup ? 'إنشاء كلمة المرور' : 'لوحة تحكم الموقع'),
    el('form', { className: 'panel', onsubmit: submit }, msg, el('div', { className: 'fields', style: 'margin:0 0 14px' },
      setup ? [field('رمز الإعداد', 'code', 'text', 'off'), field('كلمة المرور الجديدة (10 أحرف على الأقل)', 'password', 'password', 'new-password'), field('أعد كتابة كلمة المرور', 'again', 'password', 'new-password')] : field('كلمة المرور', 'password', 'password', 'current-password')),
    el('button', { className: 'btn main', type: 'submit' }, setup ? 'حفظ والدخول' : 'دخول')),
    state.hasPassword && el('button', { type: 'button', className: 'linkish', onclick: () => loginView(state, !setup) }, setup ? 'لدي كلمة مرور' : 'نسيت كلمة المرور؟')));
}

// ---- form fields
function control(f, obj) {
  const id = 'i' + ++uid, set = (v) => { obj[f.k] = v; touch(); };
  if (f.t === 'bool') return el('div', { className: 'f' }, el('label', { className: 'check' }, el('input', { type: 'checkbox', checked: obj[f.k], onchange: (e) => set(e.target.checked) }), f.l));
  if (f.t === 'list') return listControl(f, obj);
  if (f.t === 'image') return logoControl(f, obj);
  let input, bar;
  if (f.t === 'action') {
    const opts = { ...f.opts };
    // Page names follow whatever the pages are called now.
    for (const id of BUILT_IN) opts[id] = `صفحة: ${nameOf(id)}`;
    const own = Object.keys(content.custom).map((id) => [id, `صفحة: ${nameOf(id)}`]);
    f = { ...f, t: 'select', opts: { ...opts, ...Object.fromEntries(own) } };
  }
  if (f.t === 'range') {
    const text = (v) => `${v}${f.unit}`, out = el('output', { htmlFor: id, dir: 'ltr' }, text(obj[f.k]));
    const step = (d) => { input.value = +input.value + d * f.step; input.dispatchEvent(new Event('input', { bubbles: true })); };
    input = el('input', { id, type: 'range', min: f.min, max: f.max, step: f.step, oninput: () => { set(+input.value); out.textContent = text(+input.value); } });
    input.value = obj[f.k];
    return el('div', { className: 'f' }, el('label', { htmlFor: id }, f.l), el('div', { className: 'range' }, btn('−', () => step(-1), '', { ariaLabel: `تصغير: ${f.l}` }), input, btn('+', () => step(1), '', { ariaLabel: `تكبير: ${f.l}` }), out));
  }
  if (f.t === 'color') {
    const out = el('output', {}, obj[f.k]);
    input = el('div', { className: 'color' }, el('input', { id, type: 'color', value: obj[f.k], oninput: (e) => { set(e.target.value); out.textContent = e.target.value; contrast(); } }), out);
  } else if (f.t === 'select') {
    input = el('select', { id, onchange: (e) => set(e.target.value) }, Object.entries(f.opts).map(([v, l]) => el('option', { value: v, selected: v === obj[f.k], style: section === 'fonts' && Object.hasOwn(FONTS, v) ? `font-family:"f-${v}"` : undefined }, l)));
  } else if (f.t === 'long') {
    const fit = (e) => { e.style.height = 'auto'; e.style.height = Math.min(e.scrollHeight + 4, 560) + 'px'; };
    input = el('textarea', { id, value: obj[f.k], maxLength: f.max, oninput: (e) => { set(e.target.value); fit(e.target); } });
    if (f.rich) bar = formatBar(input);
    new ResizeObserver((x, o) => { if (input.offsetHeight) { o.disconnect(); fit(input); } }).observe(input);
  } else {
    const ltr = f.t === 'url' || f.t === 'phone';
    input = el('input', { id, value: obj[f.k], maxLength: f.t === 'url' ? 1000 : f.max, dir: ltr ? 'ltr' : 'auto', type: 'text', inputMode: f.t === 'phone' ? 'tel' : f.t === 'url' ? 'url' : 'text', oninput: (e) => set(e.target.value) });
  }
  return el('div', { className: 'f' }, el('label', { htmlFor: id }, f.l), bar, input, f.hint && el('p', { className: 'hint' }, f.hint));
}
// Bullet and heading buttons. They edit the plain-text markers, so the box always holds exactly what is saved.
const BULLET = /^\s*[-•]\s+/, HEADING = /^\s*##\s*/;
function formatBar(box) {
  const replace = (from, to, text, selFrom, selTo) => {
    if (box.value.length - (to - from) + text.length > box.maxLength) return toast('النص وصل إلى الحد الأقصى للطول.', true);
    box.focus(); box.setSelectionRange(from, to);
    // insertText keeps the browser's own undo (Ctrl+Z) working.
    if (!document.execCommand('insertText', false, text)) { box.setRangeText(text, from, to, 'end'); box.dispatchEvent(new Event('input', { bubbles: true })); }
    box.setSelectionRange(selFrom, selTo);
  };
  const toggle = (re, mark) => () => {
    const v = box.value, a = box.selectionStart, b = box.selectionEnd;
    const from = v.lastIndexOf('\n', a - 1) + 1;
    const last = b > a && v[b - 1] === '\n' ? b - 1 : b; // a selection ending at a line start does not include that line
    const end = v.indexOf('\n', last), to = end < 0 ? v.length : end;
    const lines = v.slice(from, to).split('\n'), full = lines.filter((l) => l.trim());
    const off = full.length > 0 && full.every((l) => re.test(l));
    const clean = (l) => l.replace(BULLET, '').replace(HEADING, '').trimStart();
    const text = lines.map((l) => (!l.trim() && lines.length > 1 ? l : (off ? '' : mark) + clean(l))).join('\n');
    if (a === b) { const at = from + text.length; replace(from, to, text, at, at); } else replace(from, to, text, from, from + text.length);
  };
  // Enter continues a list; Enter on an empty bullet ends it.
  box.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing || box.selectionStart !== box.selectionEnd) return;
    const at = box.selectionStart, from = box.value.lastIndexOf('\n', at - 1) + 1, line = box.value.slice(from, at), m = line.match(BULLET);
    if (!m && !/^\s*[-•]\s*$/.test(line)) return;
    e.preventDefault();
    if (line.replace(/^\s*[-•]\s*/, '')) replace(at, at, '\n- ', at + 3, at + 3); else replace(from, at, '', from, from);
  });
  const keep = { onmousedown: (e) => e.preventDefault() }; // do not lose the selection when a button is pressed
  return el('div', { className: 'format', role: 'group', ariaLabel: 'تنسيق النص' }, btn('• نقاط', toggle(BULLET, '- '), '', keep), btn('عنوان', toggle(HEADING, '## '), 'head', keep));
}
function listControl(f, obj) {
  const box = el('div', { className: 'items' });
  const draw = (focus) => {
    const xs = obj[f.k];
    box.replaceChildren(...xs.map((it, i) => {
      const name = el('b', {}, it[f.title] || 'بدون عنوان');
      const move = (d) => { [xs[i], xs[i + d]] = [xs[i + d], xs[i]]; touch(); draw(i + d); };
      const d = el('details', { className: 'item' + (it.show === false ? ' off' : ''), open: openItems.has(it) },
        el('summary', {}, name),
        el('div', { className: 'in', oninput: () => { name.textContent = it[f.title] || 'بدون عنوان'; }, onchange: () => d.classList.toggle('off', it.show === false) },
          f.fields.map((g) => control(g, it)),
          el('div', { className: 'tools' }, btn('نقل للأعلى', () => move(-1), '', { disabled: i === 0 }), btn('نقل للأسفل', () => move(1), '', { disabled: i === xs.length - 1 }),
            f.k === 'items' && cardPages().includes(section) && moveTo(it, xs, i),
            btn('حذف', () => { if (confirm(`حذف «${it[f.title] || 'بدون عنوان'}»؟`)) { xs.splice(i, 1); touch(); draw(); } }, 'danger'))));
      d.addEventListener('toggle', () => (d.open ? openItems.add(it) : openItems.delete(it)));
      return d;
    }));
    if (focus !== undefined) { box.children[focus].scrollIntoView({ block: 'center' }); box.children[focus].querySelector('summary').focus(); }
  };
  draw();
  return el('div', { className: 'f' }, el('span', { className: 'lab' }, f.l), box, btn('+ إضافة', () => {
    if (obj[f.k].length >= f.max) return toast(`الحد الأقصى ${f.max}`, true);
    const it = Object.fromEntries(f.fields.map((g) => [g.k, structuredClone(blank(g))]));
    obj[f.k].push(it); openItems.add(it); touch(); draw(obj[f.k].length - 1);
  }, 'add'));
}
// ---- pages
const pageOf = (id) => content.custom[id] ?? content[id];
const nameOf = (id) => pageOf(id).nav || pageOf(id).title || 'بدون اسم';
const cardPages = () => content.menu.map((m) => m.id).filter((id) => content.custom[id] || ['services', 'scales', 'about', 'privacy'].includes(id));
function moveTo(it, from, i) {
  return el('select', { className: 'btn', ariaLabel: 'نقل إلى صفحة أخرى', onchange: (e) => {
    const id = e.target.value; if (!id) return;
    const { show, icon, title, body } = it;
    pageOf(id).items.push({ show, icon, title, body, ...(id === 'services' ? { online: false } : {}) });
    from.splice(i, 1); touch(); draw(); toast(`نُقل إلى «${nameOf(id)}». اضغط «نشر» لحفظ التغيير.`);
  } }, el('option', { value: '' }, 'نقل إلى صفحة…'), cardPages().filter((id) => id !== section).map((id) => el('option', { value: id }, nameOf(id))));
}
function pagesView(box) {
  const add = () => {
    if (Object.keys(content.custom).length >= 30) return toast('الحد الأقصى 30 صفحة مضافة', true);
    const id = `page-${Math.max(0, ...Object.keys(content.custom).map((k) => +k.slice(5))) + 1}`;
    content.custom[id] = newPage('صفحة جديدة');
    const at = content.menu.findIndex((m) => m.id === 'contact');
    content.menu.splice(at < 0 ? content.menu.length : at, 0, { id, place: 'both' });
    go(id); toast('أُضيفت الصفحة. اكتب اسمها ومحتواها ثم اضغط «نشر».');
  };
  const redraw = (focus) => { touch(); draw(); if (focus) document.getElementById('row-' + focus)?.querySelector('button').focus(); };
  box.append(el('p', { className: 'help' }, 'غيّر أسماء الصفحات وترتيبها ومكان ظهورها، أو أضف صفحات جديدة.'), btn('+ إضافة صفحة جديدة', add, 'main', { style: 'margin-top:14px;width:100%' }),
    el('div', { className: 'pages' }, content.menu.map((m, i) => {
      const x = pageOf(m.id), own = !!content.custom[m.id], id = 'i' + ++uid;
      const move = (d) => { const xs = content.menu; [xs[i], xs[i + d]] = [xs[i + d], xs[i]]; redraw(m.id); };
      const row = el('div', { className: 'panel' + (x.show ? '' : ' off'), id: 'row-' + m.id },
        el('div', { className: 'f' }, el('label', { htmlFor: id }, 'الاسم في القائمة'), el('input', { id, value: x.nav, maxLength: 40, oninput: (e) => { x.nav = e.target.value; touch(); } })),
        el('div', { className: 'f' }, el('label', { htmlFor: id + 'p' }, 'مكان الظهور'), el('select', { id: id + 'p', onchange: (e) => { m.place = e.target.value; touch(); } }, Object.entries(PLACES).map(([v, l]) => el('option', { value: v, selected: v === m.place }, l)))),
        el('label', { className: 'check' }, el('input', { type: 'checkbox', checked: x.show, onchange: (e) => { x.show = e.target.checked; row.classList.toggle('off', !x.show); touch(); } }), 'ظاهرة في الموقع'),
        el('div', { className: 'tools' }, btn('تعديل المحتوى', () => go(m.id)), btn('للأعلى', () => move(-1), '', { disabled: i === 0 }), btn('للأسفل', () => move(1), '', { disabled: i === content.menu.length - 1 }),
          !content.home.cards.some((c) => c.action === m.id) && btn('أضف زراً في الرئيسية', () => { content.home.cards.push({ show: true, icon: 'link', title: nameOf(m.id), sub: '', action: m.id, url: '', primary: false }); redraw(m.id); toast('أُضيف الزر في آخر الصفحة الرئيسية'); }),
          own && btn('حذف الصفحة', () => {
            if (!confirm(`حذف صفحة «${nameOf(m.id)}» وكل محتواها؟`)) return;
            // Buttons to a deleted page would lead nowhere, so they go with it.
            content.home.cards = content.home.cards.filter((c) => c.action !== m.id);
            content.menu.splice(i, 1); delete content.custom[m.id]; redraw();
          }, 'danger')));
      return row;
    })), el('p', { className: 'help', style: 'margin-top:14px' }, 'الصفحات الأصلية يمكن إخفاؤها، أما الصفحات التي أضفتها فيمكن حذفها.'));
}
function logoControl(f, obj) {
  const img = el('img', { src: obj[f.k] || '/assets/logo.webp', alt: 'الشعار الحالي' });
  const input = el('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', onchange: run(async (e) => {
    const file = input.files[0]; input.value = ''; if (!file) return;
    if (file.size > 3e6) throw new Error('حجم الصورة أكبر من 3 ميغابايت.');
    obj[f.k] = (await api('POST', 'logo', file)).url; img.src = obj[f.k]; touch();
  }) });
  return el('div', { className: 'f' }, el('span', { className: 'lab' }, f.l), el('div', { className: 'logo' }, img, input, btn('اختيار صورة', () => input.click()), btn('الشعار الأصلي', () => { obj[f.k] = ''; img.src = '/assets/logo.webp'; touch(); })), el('p', { className: 'hint' }, 'PNG أو JPG أو WebP، ويفضَّل شعار مربع بخلفية شفافة.'));
}
const PRESETS = { 'ألوان الشعار': { primary: '#4c5366', accent: '#a7b9a8', background: '#f9fafa' }, 'أخضر بطاقة العيادة': { primary: '#1e7a6b', accent: '#8fc4b7', background: '#f8fbfa' } };
// White text sits on the primary colour, so warn when it would be hard to read.
function contrast() {
  const w = document.getElementById('contrast'); if (!w) return;
  const lum = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
  w.hidden = 1.05 / (lum(content.theme.primary) + 0.05) >= 4.5 && lum(content.theme.background) > 0.75;
}

// A live sample next to the controls, using the same variables as the site.
function fontSample() {
  const box = el('div', { className: 'sample', ariaLabel: 'عيّنة' }, el('h3', {}, content.home.title), el('p', {}, content.home.tagline), el('b', {}, 'حجز موعد عبر واتساب'), el('small', {}, 'أسرع طريقة لحجز موعدك – 0123456789'), el('p', {}, 'يقيّم الطبيب حالتك ويشخّصها، ثم توضع خطة علاجية يتم الاتفاق عليها بينك وبين الطبيب، وتتم المتابعة بمراجعات دورية.'));
  const update = () => { box.style.cssText = (content.fonts.tone === 'theme' ? `--text:${content.theme.primary};--ink:#262b3a;` : '') + fontVars(content.fonts); };
  update();
  return [box, update];
}

// ---- extra screens
async function historyView(box) {
  const h = await api('GET', 'history');
  const date = (s) => (s ? new Date(s).toLocaleString('ar-IQ', { dateStyle: 'medium', timeStyle: 'short' }) : 'النسخة الأصلية');
  box.append(el('p', { className: 'help' }, 'كل نشر يحفظ النسخة السابقة هنا. الاسترجاع نفسه يمكن التراجع عنه.'), el('div', { className: 'rows' },
    el('div', {}, el('span', {}, `${date(h.current.savedAt)} (الحالية)`)),
    h.items.map((x) => el('div', {}, el('span', {}, date(x.savedAt)), btn('استرجاع', run(async () => {
      if (!confirm('استرجاع هذه النسخة ونشرها الآن؟' + (isDirty() ? ' ستفقد التعديلات غير المنشورة.' : ''))) return;
      load(await api('POST', 'restore', { rev: x.rev })); shell(); toast('تم استرجاع النسخة ونشرها');
    }))))));
}
function securityView(box) {
  const f = (l, name, ac) => { const id = 'i' + ++uid; return el('div', { className: 'f' }, el('label', { htmlFor: id }, l), el('input', { id, name, type: 'password', autocomplete: ac, required: true, dir: 'ltr' })); };
  box.append(el('form', { className: 'fields', onsubmit: async (e) => {
    e.preventDefault(); const form = e.target, d = Object.fromEntries(new FormData(form));
    try { if (d.next !== d.again) throw new Error('كلمتا المرور غير متطابقتين.'); await api('POST', 'password', { current: d.current, next: d.next }); form.reset(); toast('تم تغيير كلمة المرور، وخرجت الأجهزة الأخرى من الحساب'); } catch (x) { toast(x.message, true); }
  } }, f('كلمة المرور الحالية', 'current', 'current-password'), f('كلمة المرور الجديدة (10 أحرف على الأقل)', 'next', 'new-password'), f('أعد كتابة الجديدة', 'again', 'new-password'), el('div', {}, el('button', { className: 'btn main', type: 'submit' }, 'تغيير كلمة المرور'))),
  el('div', { className: 'tools', style: 'margin-top:28px' }, btn('تنزيل نسخة احتياطية', () => {
    const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify(JSON.parse(saved), null, 2)], { type: 'application/json' })), download: `clinic-website-${new Date().toISOString().slice(0, 10)}.json` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }), btn('تسجيل الخروج', run(async () => { await saveDraft(); if (unsaved() && !confirm('تعذّر حفظ آخر التعديلات. هل تريد الخروج؟')) return; await api('POST', 'logout', {}); clearTimeout(draftTimer); content = null; await start(); }), 'danger')));
}
async function preview() {
  const names = [['index', 'الصفحة الرئيسية'], ...content.menu.filter((m) => pageOf(m.id).show).map((m) => [m.id, nameOf(m.id)])];
  const frame = el('iframe', { title: 'معاينة الموقع', sandbox: 'allow-same-origin' });
  const show = async () => { const { html } = await api('POST', 'preview', { content, page: pick.value }); frame.srcdoc = html; };
  const pick = el('select', { ariaLabel: 'الصفحة', onchange: run(show) }, names.map(([v, l]) => el('option', { value: v, selected: v === section }, l)));
  await show();
  const d = el('dialog', { onclose: () => d.remove() }, el('div', { className: 'phead' }, pick, btn('إغلاق', () => d.close())), frame);
  // Links do nothing in the preview; the page menu above switches pages.
  frame.addEventListener('load', () => frame.contentDocument?.addEventListener('click', (e) => { if (e.target.closest('a')) e.preventDefault(); }));
  document.body.append(d); d.showModal();
}
async function publish() {
  clearTimeout(draftTimer); if (sending) await sending;
  clearTimeout(draftTimer);
  const sent = JSON.stringify(content);
  const r = await api('PUT', 'content', { rev, draft: draftTag, content });
  if (JSON.stringify(content) === sent) { load(r); draw(); } else { rev = r.rev; saved = draftJson = JSON.stringify(r.content); draftTag = ''; problem = ''; stopped = false; }
  touch(); toast('تم النشر، والتعديلات ظاهرة الآن في الموقع');
}

// ---- main screen
const EXTRA = [['history', 'النسخ السابقة'], ['security', 'كلمة المرور والحساب']];
const label = (id) => SCHEMA.find((s) => s.id === id).l;
const groups = () => [
  ['عام', [['clinic', label('clinic')], ['home', label('home')], ['pages', 'إدارة الصفحات']]],
  ['محتوى الصفحات', content.menu.map((m) => [m.id, nameOf(m.id) + (pageOf(m.id).show ? '' : ' (مخفية)')])],
  ['الإعدادات', [...['common', 'fonts', 'theme'].map((id) => [id, label(id)]), ...EXTRA]],
];
function go(id) { section = id; draw(); scrollTo(0, 0); }
let navKey = '';
function drawNav() {
  const side = document.querySelector('nav.side'); if (!side) return;
  const g = groups(), key = JSON.stringify([g, section]);
  if (key === navKey && side.children.length) return;
  navKey = key;
  side.replaceChildren(...g.flatMap(([title, xs]) => [el('p', {}, title), ...xs.map(([id, l]) => { const b = el('button', { type: 'button', onclick: () => go(id) }, l); if (id === section) b.setAttribute('aria-current', 'page'); return b; })]));
  const pick = document.querySelector('.pick');
  pick.replaceChildren(...g.map(([title, xs]) => el('optgroup', { label: title }, xs.map(([v, l]) => el('option', { value: v }, l)))));
  pick.value = section;
  const h = document.querySelector('#panel > h2');
  if (h) h.textContent = g.flatMap((x) => x[1]).find((x) => x[0] === section)[1];
}
function load(s) {
  saved = JSON.stringify(s.content); rev = s.rev; openItems = new WeakSet();
  content = structuredClone(s.draft?.content ?? s.content); draftJson = JSON.stringify(content);
  draftTag = s.draft?.tag ?? ''; problem = ''; stopped = false;
}
const discard = run(async () => {
  if (!confirm('حذف كل التعديلات غير المنشورة والعودة إلى النسخة المنشورة؟')) return;
  clearTimeout(draftTimer); if (sending) await sending;
  clearTimeout(draftTimer);
  load(await api('DELETE', 'draft', { draft: draftTag })); draw(); touch(); toast('عادت النسخة المنشورة');
});
function draw() {
  if (section.startsWith('page-') && !content.custom[section]) section = 'pages';
  drawNav();
  const box = document.getElementById('panel'), s = content.custom[section] ? { fields: PAGE_FIELDS } : SCHEMA.find((x) => x.id === section);
  const data = content.custom[section] ?? content[section];
  box.replaceChildren(el('h2', {}, groups().flatMap((g) => g[1]).find((x) => x[0] === section)[1]));
  if (section === 'history') historyView(box).catch((e) => toast(e.message, true));
  else if (section === 'security') securityView(box);
  else if (section === 'pages') pagesView(box);
  else {
    if (s.help) box.append(el('p', { className: 'help' }, s.help));
    if (section === 'theme') box.append(el('div', { className: 'tools', style: 'margin-top:14px' }, Object.entries(PRESETS).map(([l, v]) => btn(l, () => { Object.assign(content.theme, v); touch(); draw(); }))));
    const fields = el('div', { className: 'fields' }, s.fields.map((f) => control(f, data)));
    if (section === 'fonts') {
      const [sample, update] = fontSample();
      fields.addEventListener('input', update); fields.addEventListener('change', update);
      box.append(sample, fields, btn('إعادة الخطوط الأصلية', () => { content.fonts = { ...FONT_DEFAULTS }; touch(); draw(); }, 'add'));
      return;
    }
    box.append(fields);
    if (section === 'theme') { box.append(el('p', { className: 'warn', id: 'contrast', style: 'margin-top:16px' }, 'قد تصعب قراءة النصوص بهذه الألوان. اختر لوناً أساسياً أغمق وخلفية فاتحة.')); contrast(); }
  }
}
function shell() {
  app.replaceChildren(
    el('header', { className: 'bar' }, el('div', { className: 'in' }, el('h1', {}, 'لوحة تحكم الموقع'), el('div', { className: 'state' }, el('span', { id: 'status', className: 'status', role: 'status' }), btn('تجاهل التعديلات', discard, 'small', { id: 'discard', hidden: true })), el('a', { className: 'btn', href: '/', target: '_blank', style: 'text-decoration:none' }, 'الموقع'), btn('معاينة', run(preview)), btn('نشر', async (e) => { e.currentTarget.disabled = true; try { await publish(); } catch (x) { toast(x.message, true); if (x.status === 401) sessionLost(); } touch(); }, 'main', { id: 'save' }))),
    el('div', { className: 'layout' }, el('nav', { className: 'side', ariaLabel: 'الأقسام' }),
      el('main', {}, !persistent && el('p', { className: 'warn' }, 'تنبيه: التخزين الدائم غير مفعّل، وقد تضيع التعديلات عند إعادة تشغيل الموقع.'), el('select', { className: 'pick', ariaLabel: 'القسم', onchange: (e) => go(e.target.value) }), el('div', { id: 'panel', style: 'margin-top:14px' }))));
  draw(); touch();
}
// Sign in again without losing what was typed.
function sessionLost() {
  const pw = prompt('انتهت الجلسة. اكتب كلمة المرور لإكمال النشر:');
  if (pw) api('POST', 'login', { password: pw }).then(() => { stopped = false; problem = ''; return publish(); }).catch((e) => toast(e.message, true)).finally(touch);
}
async function start() {
  const s = await api('GET', 'state');
  persistent = s.persistent;
  if (!s.admin) return loginView(s);
  load(await api('GET', 'content')); shell();
  if (isDirty()) toast('فُتحت مسودتك المحفوظة. يمكنك المتابعة من حيث توقفت.');
}
start().catch((e) => app.replaceChildren(el('p', { className: 'loading' }, e.message)));
