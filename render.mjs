// Turns the content object into HTML pages. Every value is escaped: content is plain text, never HTML.
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { intl } from './schema.mjs';
import { faceCss, fontVars, mainFile } from './fonts.mjs';

const root = new URL('.', import.meta.url);
const icons = Object.fromEntries(readdirSync(new URL('src/icons/', root)).map((f) => {
  const n = f.replace('.svg', '');
  const inner = readFileSync(new URL('src/icons/' + f, root), 'utf8').replace(/<!--[\s\S]*?-->/g, '').replace(/^[\s\S]*?<svg[^>]*>|<\/svg>\s*$/g, '').replace(/<title>.*?<\/title>/, '').replace(/\s+/g, ' ').trim();
  const paint = ['whatsapp', 'facebook', 'instagram', 'tiktok'].includes(n) ? 'fill="currentColor"' : 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
  return [n, (cls) => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true" ${paint}>${inner}</svg>`];
}));
const icon = (n, cls = '') => icons[n](cls);
const cssVersion = createHash('sha256').update(readFileSync(new URL('public/assets/style.css', root))).digest('hex').slice(0, 10);
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ltr = (s) => `<bdi dir="ltr">${esc(s)}</bdi>`;
const visible = (xs) => xs.filter((x) => x.show);
const href = (id) => (id === 'index' ? '/' : `/${id}.html`);

export function render(c) {
  const pageOf = (id) => c.menu.some((m) => m.id === id) ? c.custom[id] ?? c[id] : null;
  const { clinic, common, theme, fonts } = c;
  const faces = faceCss([fonts.body, fonts.heading === 'same' ? fonts.body : fonts.heading]);
  const tel = clinic.phone && `tel:+${intl(clinic.phone)}`, wa = clinic.whatsapp && `https://wa.me/${intl(clinic.whatsapp)}`;
  const jobs = visible(c.jobs.items).length;
  const jobsText = jobs === 0 ? 'لا توجد وظائف متاحة حالياً' : jobs === 1 ? 'وظيفة واحدة متاحة' : jobs === 2 ? 'وظيفتان متاحتان' : `${jobs} ${jobs < 11 ? 'وظائف' : 'وظيفة'} متاحة`;
  const lines = (s) => esc(s).replace(/\n/g, '<br>');
  const anchor = (h, n) => (h ? `<a href="${esc(h)}"${h.startsWith('http') ? ' target="_blank" rel="noopener"' : ''}><b>${ltr(n)}</b></a>` : esc(common.soon));
  const address = [clinic.address, clinic.addressDetail].filter(Boolean).join('، ');
  // Inside links the numbers must stay plain text, because a link cannot contain another link.
  const fill = (html, plain) => html.replace(/\{(phone|whatsapp|hours|address|jobs)\}/g, (_, k) => ({
    phone: () => (plain ? (tel ? ltr(clinic.phone) : esc(common.soon)) : anchor(tel, clinic.phone)),
    whatsapp: () => (plain ? (wa ? ltr(clinic.whatsapp) : esc(common.soon)) : anchor(wa, clinic.whatsapp)),
    hours: () => lines(clinic.hours), address: () => esc(plain ? clinic.address : address), jobs: () => jobsText,
  }[k]()));
  const rich = (text) => {
    let out = '', para = [], items = [];
    const flush = () => {
      if (para.length) out += `<p>${para.join('<br>')}</p>`;
      if (items.length) out += `<ul class="dots">${items.map((x) => `<li>${x}</li>`).join('')}</ul>`;
      para = []; items = [];
    };
    for (const raw of text.split('\n')) {
      const l = raw.trim(), h = l.match(/^##\s*(.+)/), b = l.match(/^[-•]\s+(.+)/);
      if (!l) flush();
      else if (h) { flush(); out += `<h3>${fill(esc(h[1]))}</h3>`; }
      else if (b) { if (para.length) flush(); items.push(fill(esc(b[1]))); }
      else { if (items.length) flush(); para.push(fill(esc(l))); }
    }
    flush();
    return out;
  };

  const online = c.services.show ? visible(c.services.items).findIndex((x) => x.online) : -1;
  const targets = { whatsapp: wa, phone: tel, map: clinic.mapUrl, instagram: clinic.instagram, facebook: clinic.facebook, tiktok: clinic.tiktok, online: online >= 0 ? '/services.html#online' : c.services.show ? '/services.html' : '' };
  const link = ({ to, ic, title, sub, primary }) => {
    const tag = to ? 'a' : 'div';
    return `<${tag} class="link${primary ? ' primary' : ''}"${to ? ` href="${esc(to)}"${to.startsWith('http') ? ' target="_blank" rel="noopener"' : ''}` : ''}><span class="tile">${icon(ic)}</span><span class="t"><b>${esc(title)}</b>${sub ? `<small>${sub}</small>` : ''}</span>${to ? icon('arrow-left', 'go') : ''}</${tag}>`;
  };
  const homeCard = (x) => {
    if (pageOf(x.action)) return pageOf(x.action).show ? link({ to: href(x.action), ic: x.icon, title: x.title, sub: fill(esc(x.sub), true), primary: x.primary }) : '';
    const to = x.action === 'url' ? x.url : x.action === 'none' ? '' : targets[x.action];
    const missing = !to && x.action !== 'none';
    return link({ to, ic: x.icon, title: x.title, sub: missing ? esc(common.soon) : fill(esc(x.sub), true), primary: x.primary });
  };
  const waLink = () => link({ to: wa, ic: 'whatsapp', title: common.waTitle, sub: esc(wa ? common.waSub : common.soon), primary: true });
  const telLink = () => link({ to: tel, ic: 'phone', title: common.telTitle, sub: tel ? ltr(clinic.phone) : esc(common.soon) });
  const mapLink = () => link({ to: clinic.mapUrl, ic: 'map-pin', title: common.mapTitle, sub: esc(clinic.address) });
  const socials = () => [['instagram', 'انستغرام'], ['facebook', 'فيسبوك'], ['tiktok', 'تيك توك']].filter(([k]) => clinic[k]).map(([k, n]) => {
    const handle = k === 'facebook' ? '' : new URL(clinic[k]).pathname.split('/').filter(Boolean)[0] ?? '';
    return link({ to: clinic[k], ic: k, title: n, sub: handle ? ltr('@' + handle.replace(/^@/, '')) : esc(clinic.name) });
  }).join('');
  const row = (ic, html) => (html ? `<li>${icon(ic)}<span>${html}</span></li>` : '');
  const clinicCard = () => `<div class="card"><h2>${esc(clinic.name)}</h2>${clinic.nameEn ? `<p class="sub en" lang="en" dir="ltr">${esc(clinic.nameEn)}</p>` : ''}${clinic.slogan ? `<p class="sub">${esc(clinic.slogan)}</p>` : ''}
<ul class="info">${row('map-pin', [clinic.address, clinic.addressDetail].filter(Boolean).map(esc).join('<br>'))}${row('phone', tel ? `<a href="${tel}">${ltr(clinic.phone)}</a>` : `الهاتف: ${esc(common.soon)}`)}${row('whatsapp', wa ? `<a href="${wa}" target="_blank" rel="noopener">${ltr(clinic.whatsapp)}</a>` : `واتساب: ${esc(common.soon)}`)}${row('clock', lines(clinic.hours))}</ul></div>`;
  const alert = common.emergencyText ? `<div class="alert">${icon('siren')}<div><b>${esc(common.emergencyTitle)}</b>${lines(common.emergencyText)}</div></div>` : '';
  const booking = `<section class="block"><h2>${esc(common.bookingTitle)}</h2><p>${lines(common.bookingText)}</p><div class="stack">${waLink()}${telLink()}</div></section>`;
  const note = common.disclaimer ? `<p class="note">${lines(common.disclaimer)}</p>` : '';
  const card = (x, id = '') => `<article class="card"${id && ` id="${id}"`}><div class="head"><span class="tile">${icon(x.icon)}</span><h2>${esc(x.title)}</h2></div>${rich(x.body)}</article>`;
  const cards = (xs, extra = '') => `<div class="stack">${extra}${visible(xs).map((x) => card(x)).join('')}</div>`;
  const fold = (title, body, sub, ic) => `<details><summary>${ic ? `<span class="tile">${icon(ic)}</span>` : ''}<span class="t">${esc(title)}${sub ? `<small>${esc(sub)}</small>` : ''}</span>${icon('chevron-left', 'go')}</summary><div class="body">${rich(body)}</div></details>`;
  const pain = () => `<article class="card"><div class="head"><span class="tile">${icon('activity')}</span><h2>${esc(c.scales.painTitle)}</h2></div><p>${lines(c.scales.painText)}</p><div class="pain"><output id="pain-value" for="pain-range">0</output><p id="pain-label" aria-live="polite">لا ألم</p><input id="pain-range" type="range" min="0" max="10" value="0" aria-label="شدة الألم من 0 إلى 10"><div class="ends"><span>0 لا ألم</span><span>10 أسوأ ألم</span></div></div><p class="soon">لا يحفظ الموقع هذه النتيجة ولا يرسلها. دوّن الرقم وأخبر به طبيبك.</p></article>`;

  const logo = theme.logo || '/assets/logo.webp';
  const body = {
    index: () => `<header class="hero"><img src="${logo}" width="512" height="512" alt="شعار ${esc(clinic.shortName)}"><h1>${esc(c.home.title)}</h1><p>${esc(c.home.tagline)}</p></header>
${visible(c.home.doctors).map((d) => `<div class="doctor">${d.role ? `<p class="role">${esc(d.role)}</p>` : ''}<h2>${esc(d.name)}</h2>${d.degree ? `<p class="deg">${esc(d.degree)}</p>` : ''}${d.latin ? `<p class="lat">${ltr(d.latin)}</p>` : ''}</div>`).join('')}
<div class="stack">${visible(c.home.cards).map(homeCard).join('')}</div>`,
    services: () => `<div class="stack">${visible(c.services.items).map((x, i) => card(x, i === online ? 'online' : '')).join('')}</div>${booking}`,
    conditions: () => `<div class="stack">${visible(c.conditions.items).map((x) => fold(x.title, x.body, x.summary, 'book-open')).join('')}</div>${alert}${booking}${note}`,
    scales: () => `${cards(c.scales.items, c.scales.pain ? pain() : '')}${booking}${note}${c.scales.pain ? '<script src="/assets/pain.js" defer></script>' : ''}`,
    faq: () => `<div class="stack">${visible(c.faq.items).map((x) => fold(x.q, x.a)).join('')}</div>${alert}${booking}`,
    about: () => `${cards(c.about.items)}<div class="stack gap">${mapLink()}</div>${booking}`,
    contact: () => `${clinicCard()}<div class="stack gap">${mapLink()}</div>${alert}${booking}${socials() && `<section class="block"><h2>${esc(common.followTitle)}</h2><div class="stack">${socials()}</div></section>`}`,
    privacy: () => cards(c.privacy.items),
    jobs: () => (jobs ? `<div class="stack">${visible(c.jobs.items).map((x) => card({ ...x, icon: 'briefcase' })).join('')}</div>` : `<div class="card"><p>${lines(c.jobs.empty)}</p></div>`),
  };
  const nav = (...places) => [['index', 'الرئيسية'], ...c.menu.filter((m) => places.includes(m.place) && pageOf(m.id).show).map((m) => [m.id, pageOf(m.id).nav || pageOf(m.id).title])];
  const custom = (x) => `${cards(x.items)}${x.booking ? booking : ''}`;
  const bar = tel || wa ? `<div class="bar">${wa ? `<a class="wa" href="${wa}" target="_blank" rel="noopener">${icon('whatsapp')}احجز عبر واتساب</a>` : ''}${tel ? `<a href="${tel}">${icon('phone')}اتصال</a>` : ''}</div>` : '';
  const layout = (id, title, desc, inner) => {
    const home = id === 'index';
    const head = home ? '' : `<header class="top"><a href="/"><img src="${logo}" width="64" height="64" alt="${esc(clinic.shortName)}، الرئيسية"></a><nav aria-label="القائمة">${nav('both').map(([n, l]) => `<a href="${href(n)}"${n === id ? ' aria-current="page"' : ''}>${esc(l)}</a>`).join('')}</nav></header><div class="crumb"><a href="/">الرئيسية</a>${icon('chevron-left')}<b>${esc(title)}</b></div><h1>${esc(title)}</h1>${desc ? `<p class="lead">${lines(desc)}</p>` : '<p class="lead"></p>'}`;
    return `<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${home ? esc(common.seoTitle) : `${esc(title)} | ${esc(clinic.shortName)}`}</title><meta name="description" content="${esc(home ? common.seoText : desc)}"><meta name="theme-color" content="${theme.background}">
<link rel="icon" href="${theme.logo || '/assets/favicon.png'}"><link rel="apple-touch-icon" href="/assets/apple-touch-icon.png"><link rel="preload" as="font" type="font/woff2" href="/assets/fonts/${mainFile(fonts.body, fonts.weight.slice(1))}" crossorigin><link rel="stylesheet" href="/assets/style.css?v=${cssVersion}">
<style>${faces}:root{--slate:${theme.primary};--sage:${theme.accent};--bg:${theme.background};${fontVars(fonts)}}</style></head>
<body${bar ? ' class="has-bar"' : ''}>
<svg class="wave" viewBox="0 0 1200 160" preserveAspectRatio="none" fill="none" aria-hidden="true"><path d="M-20 120C260 160 420 90 640 50S1020 0 1220 40" stroke="url(#g)" stroke-width="28"/><defs><linearGradient id="g"><stop class="s1"/><stop class="s2" offset="1"/></linearGradient></defs></svg>
<main>${head}
${inner}
<footer><svg class="squiggle" viewBox="0 0 160 16" fill="none" aria-hidden="true"><path d="M0 11C24 9 32 2 54 4s28 10 50 8 28-12 56-8" stroke="url(#s)" stroke-width="2"/><defs><linearGradient id="s"><stop class="s1"/><stop class="s2" offset="1"/></linearGradient></defs></svg>
${clinicCard()}
${common.emergencyText ? `<p class="foot-alert"><b>${esc(common.emergencyTitle)}:</b> ${lines(common.emergencyText)}</p>` : ''}
<nav class="foot-nav" aria-label="روابط الموقع">${nav('both', 'footer').map(([n, l]) => `<a href="${href(n)}">${esc(l)}</a>`).join('')}</nav><p class="copy">© ${new Date().getFullYear()} ${esc(common.copyright)}</p></footer>
</main>${bar}</body></html>`;
  };
  const out = { index: layout('index', '', '', body.index()) };
  for (const { id } of c.menu) {
    const x = pageOf(id);
    if (x.show) out[id] = layout(id, x.title || x.nav, x.intro, c.custom[id] ? custom(x) : body[id]());
  }
  out['404'] = layout('404', 'الصفحة غير موجودة', 'ربما تغيّر الرابط. عد إلى الصفحة الرئيسية.', '');
  return out;
}
