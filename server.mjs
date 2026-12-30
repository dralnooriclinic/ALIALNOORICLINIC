// Public site + /admin dashboard. No dependencies. Everything that changes lives in DATA_DIR (a Railway volume in production).
import http from 'node:http';
import { promisify } from 'node:util';
import { gzipSync } from 'node:zlib';
import { createHash, createHmac, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import defaults from './content.default.mjs';
import { validate } from './schema.mjs';
import { render } from './render.mjs';
import { FONTS, faceCss } from './fonts.mjs';

const scrypt = promisify(scryptCb);
const ROOT = fileURLToPath(new URL('.', import.meta.url));
const ON_RAILWAY = !!process.env.RAILWAY_ENVIRONMENT_ID;
const DATA = process.env.RAILWAY_VOLUME_MOUNT_PATH || process.env.DATA_DIR || join(ROOT, 'data');
const PERSISTENT = !ON_RAILWAY || !!process.env.RAILWAY_VOLUME_MOUNT_PATH;
const SETUP_CODE = process.env.ADMIN_SETUP_CODE || '';
const KEEP = 60, SESSION_MS = 14 * 864e5, COOKIE = 'clinic_admin';
for (const d of ['', 'history', 'uploads']) mkdirSync(join(DATA, d), { recursive: true });

const readJson = (f) => (existsSync(join(DATA, f)) ? JSON.parse(readFileSync(join(DATA, f), 'utf8')) : null);
// Written aside, flushed to disk, then swapped in, so a crash never leaves a half-written file.
const writeFile = (f, data) => {
  const p = join(DATA, f), tmp = `${p}.${randomBytes(4).toString('hex')}.tmp`, fd = openSync(tmp, 'w', 0o600);
  try { writeFileSync(fd, data); fsyncSync(fd); } finally { closeSync(fd); }
  renameSync(tmp, p);
};
const sha = (s) => createHash('sha256').update(s).digest('hex');
const same = (a, b) => timingSafeEqual(Buffer.from(sha(a)), Buffer.from(sha(b)));

// ---- content
const stored = readJson('content.json');
let state = stored ? { ...stored, content: validate(stored.content, defaults).value } : { rev: 0, savedAt: null, content: defaults };
let pages = render(state.content);
const historyIds = () => readdirSync(join(DATA, 'history')).filter((f) => /^\d+\.json$/.test(f)).map((f) => +f.slice(0, -5)).sort((a, b) => b - a);
function save(content) {
  const nextPages = render(content);
  writeFile(`history/${state.rev}.json`, JSON.stringify(state));
  const next = { rev: state.rev + 1, savedAt: new Date().toISOString(), content };
  writeFile('content.json', JSON.stringify(next));
  state = next; pages = nextPages;
  for (const id of historyIds().slice(KEEP)) unlinkSync(join(DATA, 'history', `${id}.json`));
}

// ---- draft: unpublished work, saved while typing. The tag tells whether another device changed it meanwhile.
let draft = readJson('draft.json');
const setDraft = (next) => { if (next) writeFile('draft.json', JSON.stringify(next)); else rmSync(join(DATA, 'draft.json'), { force: true }); draft = next; };
const withDraft = () => ({ ...state, draft: draft && { tag: draft.tag, savedAt: draft.savedAt, content: validate(draft.content, state.content, true).value } });
const sameDraft = (tag) => { if (tag !== (draft?.tag ?? '')) throw new HttpError(409, 'توجد مسودة أحدث من جهاز أو تبويب آخر. أعد تحميل الصفحة لمتابعتها.'); };

// ---- login
let auth = readJson('auth.json');
const setupOpen = () => SETUP_CODE.length >= 12 && auth?.usedCode !== sha(SETUP_CODE);
const hash = async (pw, salt) => (await scrypt(pw.normalize('NFKC'), salt, 32)).toString('hex');
async function setPassword(pw, usedCode) {
  const salt = randomBytes(16).toString('hex');
  // A new secret signs out every other device.
  auth = { salt, hash: await hash(pw, salt), secret: randomBytes(32).toString('hex'), usedCode };
  writeFile('auth.json', JSON.stringify(auth));
}
const sign = (exp) => createHmac('sha256', auth.secret).update(String(exp)).digest('hex');
const cookie = (value, age) => `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${ON_RAILWAY ? '; Secure' : ''}`;
const login = () => { const exp = Date.now() + SESSION_MS; return { 'set-cookie': cookie(`${exp}.${sign(exp)}`, SESSION_MS / 1000) }; };
const isAdmin = (req) => {
  const m = (req.headers.cookie || '').match(new RegExp(`(?:^|; )${COOKIE}=(\\d+)\\.([0-9a-f]{64})(?:;|$)`));
  return !!(auth && m && +m[1] > Date.now() && same(m[2], sign(m[1])));
};
const fails = new Map();
const WINDOW = 15 * 6e4;
const ip = (req) => (ON_RAILWAY && req.headers['x-real-ip']) || req.socket.remoteAddress;
// Counted before the password is checked, so parallel guesses cannot slip through.
function attempt(req) {
  const now = Date.now();
  if (fails.size > 5000) for (const [k, v] of fails) if (v.until < now) fails.delete(k);
  const e = fails.get(ip(req));
  const cur = e && e.until > now ? e : { n: 0, until: now + WINDOW };
  fails.set(ip(req), { ...cur, n: cur.n + 1 });
  if (cur.n >= 8) throw new HttpError(429, 'محاولات كثيرة. انتظر 15 دقيقة ثم حاول مجدداً.');
}

// ---- http helpers
class HttpError extends Error { constructor(status, message, extra) { super(message); this.status = status; this.extra = extra; } }
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; frame-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
function send(req, res, status, type, body, headers = {}) {
  let buf = Buffer.from(body);
  const h = { 'content-type': type, 'content-security-policy': CSP, 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin', ...headers };
  if (/text|json/.test(type) && buf.length > 1000 && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) { buf = gzipSync(buf); h['content-encoding'] = 'gzip'; h.vary = 'accept-encoding'; }
  h['content-length'] = buf.length;
  res.writeHead(status, h).end(req.method === 'HEAD' ? undefined : buf);
}
const json = (req, res, status, data, headers) => send(req, res, status, 'application/json; charset=utf-8', JSON.stringify(data), { 'cache-control': 'no-store', ...headers });
async function read(req, limit) {
  const chunks = []; let n = 0;
  for await (const c of req) { n += c.length; if (n > limit) throw new HttpError(413, 'الملف أكبر من الحد المسموح.'); chunks.push(c); }
  return Buffer.concat(chunks);
}
async function readBody(req) {
  if (!/^application\/json/.test(req.headers['content-type'] || '')) throw new HttpError(415, 'طلب غير صالح.');
  try { const v = JSON.parse((await read(req, 1.5e6)).toString()); if (v && typeof v === 'object') return v; } catch (e) { if (e instanceof HttpError) throw e; }
  throw new HttpError(400, 'طلب غير صالح.');
}
// Anything a request leaves out keeps its current value, so a dashboard tab opened before an update cannot reset newer settings.
const checked = (input) => {
  const { value, errors } = validate(input, state.content);
  if (errors.length) throw new HttpError(400, errors[0], { errors });
  if (value.theme.logo && !existsSync(join(DATA, value.theme.logo))) throw new HttpError(400, 'ملف الشعار غير موجود. ارفعه مجدداً.');
  return value;
};
const password = (p) => { if (typeof p !== 'string' || p.length < 10 || p.length > 200) throw new HttpError(400, 'كلمة المرور يجب أن تكون 10 أحرف على الأقل.'); return p; };

const open = {
  'GET /api/state': (req) => ({ admin: isAdmin(req), hasPassword: !!auth, setupOpen: setupOpen(), persistent: PERSISTENT }),
  'POST /api/setup': async (req) => {
    const b = await readBody(req);
    attempt(req);
    if (!setupOpen() || typeof b.code !== 'string' || !same(b.code.trim(), SETUP_CODE)) throw new HttpError(403, 'رمز الإعداد غير صحيح أو استُخدم سابقاً.');
    await setPassword(password(b.password), sha(SETUP_CODE));
    fails.delete(ip(req));
    return [{ ok: true }, login()];
  },
  'POST /api/login': async (req) => {
    const b = await readBody(req);
    attempt(req);
    if (!auth || typeof b.password !== 'string' || b.password.length > 200 || !same(await hash(b.password, auth.salt), auth.hash)) throw new HttpError(401, 'كلمة المرور غير صحيحة.');
    fails.delete(ip(req));
    return [{ ok: true }, login()];
  },
  'POST /api/logout': () => [{ ok: true }, { 'set-cookie': cookie('', 0) }],
};
const meta = () => ({ rev: state.rev, savedAt: state.savedAt });
const admin = {
  'GET /api/content': () => withDraft(),
  'PUT /api/draft': async (req) => {
    const b = await readBody(req);
    if (b.rev !== state.rev) throw new HttpError(409, 'نُشرت تعديلات من جهاز آخر. أعد تحميل الصفحة ثم كرّر تعديلك.');
    sameDraft(b.draft);
    setDraft({ tag: randomBytes(8).toString('hex'), savedAt: new Date().toISOString(), content: validate(b.content, state.content, true).value });
    return { tag: draft.tag, savedAt: draft.savedAt };
  },
  'DELETE /api/draft': async (req) => { const b = await readBody(req); sameDraft(b.draft); setDraft(null); return withDraft(); },
  'PUT /api/content': async (req) => {
    const b = await readBody(req), content = checked(b.content);
    if (b.rev !== state.rev) throw new HttpError(409, 'حُفظت تعديلات من جهاز آخر. أعد تحميل الصفحة ثم كرّر تعديلك.');
    // Tabs opened before drafts existed do not send a tag; their publish leaves the draft alone.
    if (b.draft !== undefined) sameDraft(b.draft);
    save(content);
    if (b.draft !== undefined) setDraft(null);
    return withDraft();
  },
  'POST /api/preview': async (req) => { const b = await readBody(req), p = render(checked(b.content)); return { html: p[b.page] ?? p['404'] }; },
  'GET /api/history': () => ({ current: meta(), items: historyIds().map((id) => { const h = readJson(`history/${id}.json`); return { rev: h.rev, savedAt: h.savedAt }; }) }),
  'POST /api/restore': async (req) => {
    const b = await readBody(req);
    if (!Number.isInteger(b.rev) || !historyIds().includes(b.rev)) throw new HttpError(404, 'النسخة غير موجودة.');
    save(checked(validate(readJson(`history/${b.rev}.json`).content, defaults).value));
    setDraft(null);
    return withDraft();
  },
  'POST /api/logo': async (req) => {
    const buf = await read(req, 3e6);
    const ext = buf.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) ? 'png' : buf.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex')) ? 'jpg' : buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP' ? 'webp' : null;
    if (!ext) throw new HttpError(400, 'استخدم صورة PNG أو JPG أو WebP.');
    const name = `uploads/logo-${sha(buf).slice(0, 16)}.${ext}`;
    writeFile(name, buf);
    return { url: '/' + name };
  },
  'POST /api/password': async (req) => {
    const b = await readBody(req);
    attempt(req);
    if (typeof b.current !== 'string' || !same(await hash(b.current, auth.salt), auth.hash)) throw new HttpError(403, 'كلمة المرور الحالية غير صحيحة.');
    await setPassword(password(b.next), auth.usedCode);
    fails.delete(ip(req));
    return [{ ok: true }, login()];
  },
};

function file(req, res, dir, rel, cache, headers) {
  const p = join(dir, normalize('/' + rel));
  if (!TYPES[extname(p)] || !existsSync(p) || !statSync(p).isFile()) return false;
  send(req, res, 200, TYPES[extname(p)], readFileSync(p), { 'cache-control': cache, ...headers });
  return true;
}
async function handle(req, res) {
  let path;
  try { path = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { throw new HttpError(400, 'Bad request'); }
  if (path.includes('\0')) throw new HttpError(400, 'Bad request');
  const method = req.method === 'HEAD' ? 'GET' : req.method;
  if (path.startsWith('/api/')) {
    if (method !== 'GET' && req.headers.origin && URL.parse(req.headers.origin)?.host !== req.headers.host) throw new HttpError(403, 'طلب غير مسموح.');
    const key = `${method} ${path}`;
    let fn = Object.hasOwn(open, key) ? open[key] : null;
    if (!fn) { if (!isAdmin(req)) throw new HttpError(401, 'سجّل الدخول أولاً.'); fn = Object.hasOwn(admin, key) ? admin[key] : null; }
    if (!fn) throw new HttpError(404, 'غير موجود.');
    const r = await fn(req);
    return Array.isArray(r) ? json(req, res, 200, ...r) : json(req, res, 200, r);
  }
  if (method !== 'GET') throw new HttpError(405, 'Method not allowed');
  const priv = { 'x-robots-tag': 'noindex' };
  if (path === '/admin' || path === '/admin/') return file(req, res, join(ROOT, 'admin'), 'index.html', 'no-store', priv);
  if (path === '/admin/schema.mjs' || path === '/admin/fonts.mjs') return file(req, res, ROOT, path.slice(7), 'no-cache', priv);
  if (path === '/admin/fonts.css') return send(req, res, 200, TYPES['.css'], faceCss(Object.keys(FONTS)), { 'cache-control': 'no-cache', ...priv });
  if (path.startsWith('/admin/') && file(req, res, join(ROOT, 'admin'), path.slice(7), 'no-cache', priv)) return;
  if (path.startsWith('/assets/') && file(req, res, join(ROOT, 'public/assets'), path.slice(8), 'public, max-age=86400')) return;
  if (/^\/uploads\/logo-[0-9a-f]{16}\.(png|jpg|webp)$/.test(path) && file(req, res, join(DATA, 'uploads'), path.slice(9), 'public, max-age=31536000, immutable')) return;
  const id = path === '/' ? 'index' : path.match(/^\/([a-z]+(?:-\d+)?)(?:\.html)?$/)?.[1];
  const found = id && Object.hasOwn(pages, id);
  send(req, res, found ? 200 : 404, TYPES['.html'], pages[found ? id : '404'], { 'cache-control': 'no-cache' });
}
export const server = http.createServer((req, res) => handle(req, res).catch((e) => {
  if (!(e instanceof HttpError)) console.error(e);
  if (res.headersSent) return res.destroy();
  json(req, res, e.status ?? 500, { error: e instanceof HttpError ? e.message : 'حدث خطأ في الخادم.', ...e.extra }, e.status === 413 ? { connection: 'close' } : {});
}));
server.listen(process.env.PORT || 3000, () => console.log(`Listening on ${server.address().port}; data in ${DATA}${PERSISTENT ? '' : ' (NOT PERSISTENT: attach a volume)'}`));
process.on('SIGTERM', () => server.close(() => process.exit(0)));
