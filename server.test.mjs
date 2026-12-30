import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';

const dir = mkdtempSync(join(tmpdir(), 'clinic-')), CODE = 'test-setup-code-123', PW = 'correct horse 1';
let child, base, cookie;
const boot = (code = CODE) => new Promise((ok, bad) => {
  child = spawn(process.execPath, ['server.mjs'], { env: { PATH: process.env.PATH, PORT: '0', DATA_DIR: dir, ADMIN_SETUP_CODE: code } });
  child.stderr.on('data', (d) => bad(new Error(String(d))));
  child.stdout.on('data', (d) => { base = 'http://127.0.0.1:' + String(d).match(/on (\d+)/)[1]; ok(); });
});
const stop = () => new Promise((r) => { child.once('exit', r); child.kill('SIGKILL'); });
const call = async (method, path, body, headers = {}) => {
  const r = await fetch(base + path, { method, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}), ...headers }, body: body && JSON.stringify(body) });
  return { status: r.status, headers: r.headers, text: await r.text().then((t) => t), get json() { return JSON.parse(this.text); } };
};
const page = async (p) => (await call('GET', p)).text;
const grab = (r) => { cookie = r.headers.get('set-cookie').split(';')[0]; };
before(() => boot());
after(() => child.kill('SIGKILL'));

test('public pages work and private files do not', async () => {
  for (const p of ['/', '/index.html', '/services.html', '/services', '/jobs.html', '/admin', '/admin/schema.mjs', '/assets/style.css']) assert.equal((await call('GET', p)).status, 200, p);
  for (const p of ['/server.mjs', '/content.json', '/auth.json', '/uploads/auth.json', '/assets/..%2f..%2fserver.mjs', '/admin/..%2fserver.mjs', '/uploads/..%2fauth.json', '/404', '/constructor']) assert.equal((await call('GET', p)).status, 404, p);
  assert.equal((await call('GET', '/%00')).status, 400);
});
test('every admin route needs a login', async () => {
  for (const [m, p] of [['GET', 'content'], ['PUT', 'content'], ['POST', 'preview'], ['GET', 'history'], ['PUT', 'draft'], ['DELETE', 'draft'], ['POST', 'restore'], ['POST', 'logo'], ['POST', 'password']]) assert.equal((await call(m, '/api/' + p, m === 'GET' ? undefined : {})).status, 401, p);
  assert.equal((await call('GET', '/api/content', undefined, { cookie: `clinic_admin=9999999999999.${'a'.repeat(64)}` })).status, 401);
});
test('setup code works once', async () => {
  assert.equal((await call('POST', '/api/setup', { code: 'wrong', password: PW })).status, 403);
  assert.equal((await call('POST', '/api/setup', { code: CODE, password: 'short' })).status, 400);
  const r = await call('POST', '/api/setup', { code: CODE, password: PW });
  assert.equal(r.status, 200); assert.match(r.headers.get('set-cookie'), /HttpOnly; SameSite=Strict/); grab(r);
  assert.equal((await call('POST', '/api/setup', { code: CODE, password: PW })).status, 403);
  assert.ok(!readFileSync(join(dir, 'auth.json'), 'utf8').includes(PW));
});
test('edits publish, escape HTML, and reject bad values', async () => {
  const s = (await call('GET', '/api/content')).json, c = s.content;
  c.clinic.phone = '٠٧٧٠ ١٢٣ ٤٥٦٧'; c.clinic.tiktok = 'www.tiktok.com/@x';
  c.home.title = '<script>alert(1)</script>"';
  c.faq.items.push({ show: true, q: 'سؤال جديد', a: 'اتصل {phone}\n- <img src=x onerror=1>' });
  c.jobs.show = false;
  assert.equal((await call('PUT', '/api/content', { rev: s.rev, content: c }, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await call('PUT', '/api/content', { rev: s.rev, content: c })).status, 200);
  const home = await page('/'), faq = await page('/faq.html');
  assert.ok(home.includes('tel:+9647701234567') && home.includes('&lt;script&gt;alert(1)') && !home.includes('<script>alert') && !home.includes('/jobs.html'));
  assert.ok(faq.includes('سؤال جديد') && faq.includes('&lt;img src=x') && !faq.includes('<img src=x'));
  assert.equal((await call('GET', '/jobs.html')).status, 404);
  assert.equal((await call('PUT', '/api/content', { rev: s.rev, content: c })).status, 409);
  for (const [k, f, v] of [['clinic', 'mapUrl', 'javascript:alert(1)'], ['clinic', 'phone', 'abc'], ['theme', 'primary', 'red;}'], ['theme', 'logo', '/uploads/../auth.json'], ['theme', 'logo', '/uploads/logo-0000000000000000.png']]) {
    const x = structuredClone(c); x[k][f] = v;
    assert.equal((await call('PUT', '/api/content', { rev: s.rev + 1, content: x })).status, 400, v);
  }
});
test('added pages: menu, button, order, delete, and older tabs cannot reset them', async () => {
  let s = (await call('GET', '/api/content')).json, c = s.content;
  c.custom['page-1'] = { show: true, nav: 'علاج الركبة', title: 'العلاج الطبيعي للركبة', intro: '', booking: true, items: [{ show: true, icon: 'bone', title: '<b>x', body: '- سوفان الركبة' }] };
  c.menu.unshift({ id: 'page-1', place: 'both' }, { id: 'page-1', place: 'none' }, { id: 'ghost', place: 'both' });
  c.menu.find((m) => m.id === 'faq').place = 'none';
  c.home.cards.push({ show: true, icon: 'bone', title: 'زر الركبة', sub: '', action: 'page-1', url: '', primary: false }, { show: true, icon: 'bone', title: 'زر قديم', sub: '', action: 'page-99', url: '', primary: false });
  s = (await call('PUT', '/api/content', { rev: s.rev, content: c })).json;
  assert.equal(s.content.menu.length, 9);
  const p = await page('/page-1.html'), home = await page('/');
  assert.ok(p.includes('سوفان الركبة') && p.includes('&lt;b&gt;x') && p.includes('احجز موعدك') && !p.includes('/faq.html'));
  assert.ok(p.indexOf('/page-1.html') < p.indexOf('/services.html'));
  assert.ok(home.includes('href="/page-1.html"') && !home.includes('page-99') && home.includes('/faq.html'));
  const old = structuredClone(s.content); delete old.custom; delete old.menu; delete old.fonts; old.home.title = 'من تبويب قديم';
  s = (await call('PUT', '/api/content', { rev: s.rev, content: old })).json;
  assert.ok(s.content.custom['page-1'] && s.content.menu[0].id === 'page-1' && (await page('/')).includes('من تبويب قديم'));
  for (const id of ['__proto__x', 'services', 'page-0', '../x']) assert.equal((await call('PUT', '/api/content', { rev: s.rev, content: { ...s.content, custom: { [id]: {} } } })).status, 400, id);
  s.content.custom = {};
  s = (await call('PUT', '/api/content', { rev: s.rev, content: s.content })).json;
  assert.equal((await call('GET', '/page-1.html')).status, 404); assert.equal(s.content.menu.length, 8);
});
test('drafts are saved, private, survive restarts, and do not overwrite each other', async () => {
  let s = (await call('GET', '/api/content')).json;
  assert.equal(s.draft, null);
  const c = structuredClone(s.content); c.home.title = 'عنوان في المسودة'; c.clinic.phone = '07';
  const d = await call('PUT', '/api/draft', { rev: s.rev, draft: '', content: c });
  assert.equal(d.status, 200);
  assert.ok(!(await page('/')).includes('عنوان في المسودة'));
  assert.equal((await call('PUT', '/api/draft', { rev: s.rev, draft: '', content: s.content })).status, 409);
  await stop(); await boot();
  s = (await call('GET', '/api/content')).json;
  assert.equal(s.draft.content.home.title, 'عنوان في المسودة'); assert.equal(s.draft.content.clinic.phone, '07');
  assert.notEqual(s.content.home.title, 'عنوان في المسودة');
  assert.equal((await call('PUT', '/api/content', { rev: s.rev, draft: s.draft.tag, content: s.draft.content })).status, 400);
  c.clinic.phone = s.content.clinic.phone;
  assert.equal((await call('PUT', '/api/content', { rev: s.rev, draft: 'other', content: c })).status, 409);
  const p = (await call('PUT', '/api/content', { rev: s.rev, draft: s.draft.tag, content: c })).json;
  assert.equal(p.draft, null); assert.ok((await page('/')).includes('عنوان في المسودة'));
  assert.equal((await call('PUT', '/api/draft', { rev: s.rev, draft: '', content: c })).status, 409);
  const t = (await call('PUT', '/api/draft', { rev: p.rev, draft: '', content: s.content })).json.tag;
  assert.equal((await call('DELETE', '/api/draft', { draft: 'x' })).status, 409);
  assert.equal((await call('DELETE', '/api/draft', { draft: t })).json.draft, null);
});
test('font settings reach the pages, and content saved before they existed still loads', async () => {
  const s = (await call('GET', '/api/content')).json, c = s.content;
  Object.assign(c.fonts, { body: 'cairo', heading: 'amiri', size: 18, headingWeight: 'w800', tone: 'black' });
  assert.equal((await call('PUT', '/api/content', { rev: s.rev, content: c })).status, 200);
  const home = await page('/');
  assert.ok(home.includes('--ff:"f-cairo"') && home.includes('--ffh:"f-amiri"') && home.includes('--fs:1.2;') && home.includes('--fw:400;') && home.includes('font-weight:200 1000;') && home.includes('--fwh:800') && home.includes('fonts/cairo-arabic-var.woff2') && !home.includes('fonts/plex-'));
  for (const file of home.match(/\/assets\/fonts\/[\w-]+\.woff2/g)) assert.equal((await fetch(base + file)).status, 200, file);
  for (const [k, v] of [['body', 'x;}</style>'], ['body', 'same'], ['size', 99], ['size', '15'], ['weight', '400;}']]) {
    const x = structuredClone(c); x.fonts[k] = v;
    assert.equal((await call('PUT', '/api/content', { rev: s.rev + 1, content: x })).status, 400, `${k} ${v}`);
  }
  await stop();
  const old = JSON.parse(readFileSync(join(dir, 'content.json'), 'utf8')); delete old.content.fonts;
  writeFileSync(join(dir, 'content.json'), JSON.stringify(old));
  await boot();
  assert.ok((await page('/')).includes('--ff:"f-plex"'));
});
test('logo upload checks the real file type', async () => {
  const up = (b) => fetch(base + '/api/logo', { method: 'POST', headers: { cookie }, body: b });
  assert.equal((await up('<svg onload=1>')).status, 400);
  const { url } = await (await up(readFileSync('public/assets/logo.webp'))).json();
  const r = await call('GET', url); assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'image/webp');
});
test('edits and login survive a restart; restore undoes', async () => {
  await stop(); await boot();
  assert.ok((await page('/')).includes('9647701234567'));
  assert.equal((await call('GET', '/api/content')).status, 200);
  assert.equal((await call('POST', '/api/restore', { rev: 0 })).status, 200);
  assert.ok((await page('/')).includes('tel:+9647826500600'));
});
test('password change signs out old sessions; guessing is limited', async () => {
  const old = cookie;
  assert.equal((await call('POST', '/api/password', { current: 'nope', next: 'another pass 2' })).status, 403);
  grab(await call('POST', '/api/password', { current: PW, next: 'another pass 2' }));
  assert.equal((await call('GET', '/api/content')).status, 200);
  assert.equal((await call('GET', '/api/content', undefined, { cookie: old })).status, 401);
  const codes = await Promise.all(Array.from({ length: 12 }, () => call('POST', '/api/login', { password: 'guess guess' }).then((r) => r.status)));
  assert.equal(codes.filter((c) => c === 401).length, 8); assert.equal(codes.filter((c) => c === 429).length, 4);
});
test('a new setup code resets a forgotten password', async () => {
  await stop(); await boot('another-setup-code-9');
  assert.equal((await call('POST', '/api/setup', { code: 'another-setup-code-9', password: 'brand new pass' })).status, 200);
});
