import { SCHEMA, FONT_DEFAULTS, blank } from '/admin/schema.mjs';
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
function touch() {
  const s = document.getElementById('status'); if (!s) return;
  const d = isDirty();
  s.textContent = d ? 'لديك تعديلات غير منشورة' : 'كل التعديلات منشورة'; s.className = d ? 'status dirty' : 'status';
  document.getElementById('save').disabled = !d;
}
addEventListener('beforeunload', (e) => { if (content && isDirty()) e.preventDefault(); });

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
  let input;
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
    new ResizeObserver((x, o) => { if (input.offsetHeight) { o.disconnect(); fit(input); } }).observe(input);
  } else {
    const ltr = f.t === 'url' || f.t === 'phone';
    input = el('input', { id, value: obj[f.k], maxLength: f.t === 'url' ? 1000 : f.max, dir: ltr ? 'ltr' : 'auto', type: 'text', inputMode: f.t === 'phone' ? 'tel' : f.t === 'url' ? 'url' : 'text', oninput: (e) => set(e.target.value) });
  }
  return el('div', { className: 'f' }, el('label', { htmlFor: id }, f.l), input, f.hint && el('p', { className: 'hint' }, f.hint));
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
  }), btn('تسجيل الخروج', run(async () => { if (isDirty() && !confirm('لديك تعديلات غير منشورة. هل تريد الخروج؟')) return; await api('POST', 'logout', {}); content = null; await start(); }), 'danger')));
}
async function preview() {
  const names = [['index', 'الصفحة الرئيسية'], ...SCHEMA.filter((s) => content[s.id].nav !== undefined && content[s.id].show).map((s) => [s.id, content[s.id].title])];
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
  const sent = JSON.stringify(content);
  const r = await api('PUT', 'content', { rev, content });
  if (JSON.stringify(content) === sent) { load(r); draw(); } else { rev = r.rev; saved = JSON.stringify(r.content); }
  touch(); toast('تم النشر، والتعديلات ظاهرة الآن في الموقع');
}

// ---- main screen
const EXTRA = [['history', 'النسخ السابقة'], ['security', 'كلمة المرور والحساب']];
function load(s) { content = structuredClone(s.content); saved = JSON.stringify(content); rev = s.rev; openItems = new WeakSet(); }
function draw() {
  document.querySelectorAll('nav.side button').forEach((b) => (b.dataset.id === section ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  document.querySelector('.pick').value = section;
  const box = document.getElementById('panel'), s = SCHEMA.find((x) => x.id === section);
  box.replaceChildren(el('h2', {}, s?.l ?? EXTRA.find((x) => x[0] === section)[1]));
  if (section === 'history') historyView(box).catch((e) => toast(e.message, true));
  else if (section === 'security') securityView(box);
  else {
    if (s.help) box.append(el('p', { className: 'help' }, s.help));
    if (section === 'theme') box.append(el('div', { className: 'tools', style: 'margin-top:14px' }, Object.entries(PRESETS).map(([l, v]) => btn(l, () => { Object.assign(content.theme, v); touch(); draw(); }))));
    const fields = el('div', { className: 'fields' }, s.fields.map((f) => control(f, content[section])));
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
  const go = (id) => { section = id; draw(); scrollTo(0, 0); };
  const all = [...SCHEMA.map((s) => [s.id, s.l]), ...EXTRA];
  app.replaceChildren(
    el('header', { className: 'bar' }, el('div', { className: 'in' }, el('h1', {}, 'لوحة تحكم الموقع'), el('span', { id: 'status', className: 'status', role: 'status' }), el('a', { className: 'btn', href: '/', target: '_blank', style: 'text-decoration:none' }, 'الموقع'), btn('معاينة', run(preview)), btn('نشر', async (e) => { e.currentTarget.disabled = true; try { await publish(); } catch (x) { toast(x.message, true); if (x.status === 401) sessionLost(); } touch(); }, 'main', { id: 'save' }))),
    el('div', { className: 'layout' }, el('nav', { className: 'side', ariaLabel: 'الأقسام' }, all.map(([id, l]) => { const b = el('button', { type: 'button', onclick: () => go(id) }, l); b.dataset.id = id; return b; })),
      el('main', {}, !persistent && el('p', { className: 'warn' }, 'تنبيه: التخزين الدائم غير مفعّل، وقد تضيع التعديلات عند إعادة تشغيل الموقع.'), el('select', { className: 'pick', ariaLabel: 'القسم', onchange: (e) => go(e.target.value) }, all.map(([v, l]) => el('option', { value: v }, l))), el('div', { id: 'panel', style: 'margin-top:14px' }))));
  draw(); touch();
}
// Sign in again without losing what was typed.
function sessionLost() {
  const pw = prompt('انتهت الجلسة. اكتب كلمة المرور لإكمال النشر:');
  if (pw) api('POST', 'login', { password: pw }).then(publish).catch((e) => toast(e.message, true)).finally(touch);
}
async function start() {
  const s = await api('GET', 'state');
  persistent = s.persistent;
  if (!s.admin) return loginView(s);
  load(await api('GET', 'content')); shell();
}
start().catch((e) => app.replaceChildren(el('p', { className: 'loading' }, e.message)));
