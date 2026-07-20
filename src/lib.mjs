// Общие утилиты: пути, конфиг, состояние, мини-парсер sources.yaml.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
export const ROOT = join(__dirname, '..');

export const paths = {
  root: ROOT,
  env: join(ROOT, '.env'),
  settings: join(ROOT, 'config', 'settings.json'),
  sources: join(ROOT, 'config', 'sources.yaml'),
  runtime: join(ROOT, 'config', 'runtime.json'), // переопределения из ленты (напр. частота)
  state: join(ROOT, 'state'),
  inbox: join(ROOT, 'state', 'inbox.json'),
  seen: join(ROOT, 'state', 'seen.json'),
  feedHtml: join(ROOT, 'feed.html'),
};

// .env грузим через встроенный Node (>=20.6), без зависимостей.
export function loadEnv() {
  try {
    if (existsSync(paths.env)) process.loadEnvFile(paths.env);
  } catch (e) {
    console.warn('[env] не удалось прочитать .env:', e.message);
  }
}

export function readJson(file, fallback) {
  try {
    if (!existsSync(file)) return fallback;
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (e) {
    console.warn(`[state] битый JSON ${file}: ${e.message} — беру дефолт`);
    return fallback;
  }
}

export function writeJson(file, data) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(data, null, 2), 'utf8');
}

// settings.json + runtime.json (runtime перекрывает settings).
export function loadSettings() {
  const base = readJson(paths.settings, {
    cadence_hours: 4, lookback_hours: 24, max_items: 15,
    topic: 'AI', grok_model: 'grok-4.5',
  });
  const runtime = readJson(paths.runtime, {});
  return { ...base, ...runtime };
}

export function saveRuntime(patch) {
  const cur = readJson(paths.runtime, {});
  writeJson(paths.runtime, { ...cur, ...patch });
}

// Мини-парсер нашего простого YAML: только ключи со списками строк.
//   handles:
//     - "@foo"   # коммент
//     - bar
export function loadSources() {
  const out = { handles: [], topics: [] };
  if (!existsSync(paths.sources)) return out;
  let cur = null;
  for (let raw of readFileSync(paths.sources, 'utf8').split(/\r?\n/)) {
    const line = raw.replace(/\t/g, '  ');
    if (/^\s*#/.test(line) || /^\s*$/.test(line)) continue;
    const key = line.match(/^([A-Za-z_]\w*):\s*$/);
    if (key) { cur = key[1]; if (!out[cur]) out[cur] = []; continue; }
    const item = line.match(/^\s*-\s*(.+?)\s*$/);
    if (item && cur) {
      let v = item[1];
      // отрезаем хвостовой комментарий вне кавычек
      if (!/^["']/.test(v)) v = v.replace(/\s+#.*$/, '').trim();
      v = v.replace(/^["']|["']$/g, '').trim();
      if (v) out[cur].push(v);
    }
  }
  out.handles ||= [];
  out.topics ||= [];
  return out;
}

// Нормализация URL для дедупа (без utm/#, без хвостового слэша, X→x.com).
export function normUrl(u) {
  if (!u) return '';
  try {
    const url = new URL(u.trim());
    url.hash = '';
    for (const p of [...url.searchParams.keys()]) {
      if (/^utm_|^ref$|^s$|^t$/i.test(p)) url.searchParams.delete(p);
    }
    let host = url.hostname.replace(/^www\./, '').replace(/(^|\.)twitter\.com$/, '$1x.com');
    let path = url.pathname.replace(/\/+$/, '');
    const qs = url.searchParams.toString();
    return `${host}${path}${qs ? '?' + qs : ''}`.toLowerCase();
  } catch {
    return u.trim().toLowerCase();
  }
}

// Детерминированный короткий id из строки (без Math.random / Date).
export function idFrom(str) {
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

export function escapeHtml(s) {
  return String(s ?? '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}
