// Локальный хелпер: отдаёт ленту (http://localhost:PORT/), ручки инбокса,
// проф-перевод по требованию и встроенный таймер прогона.
import { createServer } from 'node:http';
import { loadEnv, loadSettings, saveRuntime, readJson, writeJson, paths } from './lib.mjs';
import { renderFeed } from './render.mjs';
import { runDigest } from './digest.mjs';
import { translate } from './translate.mjs';

loadEnv();

const PORT = Number(process.env.PORT || 8787);
let running = false;   // защита от параллельных прогонов
let timer = null;

function inbox() { return readJson(paths.inbox, { items: [], last_run: null }); }
function unreadCount(inb) { return inb.items.filter(i => !i.read).length; }

async function body(req) {
  let raw = '';
  for await (const c of req) raw += c;
  try { return raw ? JSON.parse(raw) : {}; } catch { return {}; }
}
function json(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(obj));
}

async function digestSafe() {
  if (running) return { skipped: true };
  running = true;
  try { return await runDigest({}); }
  finally { running = false; }
}

function scheduleTimer() {
  if (timer) clearInterval(timer);
  const hours = loadSettings().cadence_hours || 4;
  timer = setInterval(() => {
    console.log('[timer] плановый прогон…');
    digestSafe().then(r => console.log('[timer] итог:', r)).catch(e => console.error('[timer] ошибка:', e.message));
  }, hours * 3600 * 1000);
  console.log(`[timer] прогон каждые ${hours} ч`);
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const p = url.pathname;
  try {
    // страница ленты
    if (req.method === 'GET' && (p === '/' || p === '/feed.html')) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(renderFeed(inbox(), loadSettings()));
    }
    if (req.method === 'GET' && p === '/api/inbox') return json(res, 200, inbox());

    if (req.method === 'POST' && p === '/api/read') {
      const { id } = await body(req);
      const inb = inbox();
      const it = inb.items.find(x => x.id === id);
      if (!it) return json(res, 404, { error: 'нет такого item' });
      it.read = !it.read;
      writeJson(paths.inbox, inb);
      return json(res, 200, { read: it.read, unread: unreadCount(inb) });
    }

    if (req.method === 'POST' && p === '/api/read-all') {
      const inb = inbox();
      inb.items.forEach(i => (i.read = true));
      writeJson(paths.inbox, inb);
      return json(res, 200, { unread: 0 });
    }

    if (req.method === 'POST' && p === '/api/translate') {
      const { id } = await body(req);
      const inb = inbox();
      const it = inb.items.find(x => x.id === id);
      if (!it) return json(res, 404, { error: 'нет такого item' });
      if (it.translation) return json(res, 200, { translation: it.translation, cached: true });
      const src = it.source_text?.trim() || `${it.title_ru}\n${it.summary_ru}`;
      try {
        const translation = await translate(src);
        it.translation = translation;
        writeJson(paths.inbox, inb);
        return json(res, 200, { translation });
      } catch (e) {
        const msg = e.code === 'NO_KEY' ? 'не задан TRANSLATION_API_KEY в .env' : e.message;
        return json(res, 502, { error: msg });
      }
    }

    if (req.method === 'POST' && p === '/api/cadence') {
      const { hours } = await body(req);
      const h = Math.max(1, Math.min(72, Number(hours) || 4));
      saveRuntime({ cadence_hours: h });
      scheduleTimer();
      return json(res, 200, { ok: true, cadence_hours: h });
    }

    if (req.method === 'POST' && p === '/api/run') {
      const r = await digestSafe();
      return json(res, 200, { ...r, unread: unreadCount(inbox()) });
    }

    json(res, 404, { error: 'not found' });
  } catch (e) {
    console.error('[server] ошибка:', e.message);
    json(res, 500, { error: e.message });
  }
});

server.listen(PORT, () => {
  console.log(`\n  X News Feed → http://localhost:${PORT}/\n`);
  scheduleTimer();
  // первый прогон при старте, если инбокс пуст (не жжём токены зря при рестартах)
  if (inbox().items.length === 0) {
    console.log('[startup] инбокс пуст — стартовый прогон…');
    digestSafe().then(r => console.log('[startup] итог:', r)).catch(e => console.error('[startup] ошибка:', e.message));
  } else {
    console.log('[startup] в инбоксе уже есть новости — жду таймер или ручное «Обновить».');
  }
});
