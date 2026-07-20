// Прогон: Grok live search → items → merge в накопительный инбокс (дедуп по seen).
import { readFileSync, writeFileSync } from 'node:fs';
import { runGrok, parseJsonText } from './grok.mjs';
import { renderFeed } from './render.mjs';
import {
  paths, loadSettings, loadSources, readJson, writeJson,
  normUrl, idFrom,
} from './lib.mjs';

const CATEGORIES = ['coding-agents', 'frameworks', 'agent-research', 'papers', 'models', 'meta'];

const ITEM_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          title_ru: { type: 'string', description: 'Короткий заголовок-хедлайн на русском' },
          summary_ru: { type: 'string', description: 'Почему это важно — 1-2 фразы на русском' },
          source_text: { type: 'string', description: 'Оригинальный текст поста/аннотации как есть (для проф-перевода и показа твита)' },
          url: { type: 'string', description: 'Рабочая прямая ссылка на первоисточник (пост в X или статья)' },
          handle: { type: 'string', description: 'X-аккаунт автора в формате @name, если это пост из X' },
          source: { type: 'string', description: 'Аккаунт или тема, откуда взято' },
          author: { type: 'string', description: 'Имя автора' },
          published: { type: 'string', description: 'Дата публикации в формате YYYY-MM-DD (по возможности точная)' },
          category: { type: 'string', description: 'Одна из: coding-agents, frameworks, agent-research, papers, models, meta' },
        },
        required: ['title_ru', 'summary_ru', 'url'],
      },
    },
  },
  required: ['items'],
};

function buildPrompt(sources, settings) {
  const handles = sources.handles.join(', ') || '(нет)';
  const topics = sources.topics.map(t => `"${t}"`).join(', ') || '(нет)';
  return [
    `Ты — новостной агент. Используя ЖИВОЙ поиск по X (Twitter) и вебу, собери топ-новости по теме: ${settings.topic}.`,
    ``,
    `Окно: только материалы за последние ${settings.lookback_hours} часов.`,
    `Курируемые X-аккаунты (ищи их свежие посты, from:): ${handles}`,
    `Темы/ключи (ищи по смыслу, автор не важен): ${topics}`,
    ``,
    `Верни до ${settings.max_items} самых значимых, НЕдублирующихся новостей.`,
    `Для КАЖДОЙ новости:`,
    `- title_ru: короткий газетный заголовок на русском;`,
    `- summary_ru: «почему это важно» — 1-2 фразы на русском;`,
    `- source_text: оригинальный (обычно английский) текст поста или аннотации статьи, дословно;`,
    `- url: РАБОЧАЯ прямая ссылка на первоисточник (пост в X вида x.com/user/status/... или статья), не поисковая выдача;`,
    `- handle: X-аккаунт автора в формате @name (если новость — пост из X);`,
    `- source, author;`,
    `- published: дата публикации YYYY-MM-DD;`,
    `- category: ровно одна из [${CATEGORIES.join(', ')}].`,
    ``,
    `Не выдумывай ссылки. Если реальной новости за окно нет — верни меньше items или пустой список. Только JSON по схеме.`,
  ].join('\n');
}

function normCategory(c) {
  const v = String(c || '').toLowerCase().trim().replace(/\s+/g, '-');
  return CATEGORIES.includes(v) ? v : 'other';
}

export async function runDigest({ mock = null, log = console.log } = {}) {
  const settings = loadSettings();
  const sources = loadSources();

  let items;
  if (mock) {
    log(`[digest] MOCK: беру ${mock}`);
    items = JSON.parse(readFileSync(mock, 'utf8')).items;
  } else {
    log(`[digest] Grok ищет новости (окно ${settings.lookback_hours}ч, до ${settings.max_items})…`);
    const { text } = await runGrok(buildPrompt(sources, settings), {
      model: settings.grok_model, schema: ITEM_SCHEMA, timeoutMs: 600000,
    });
    const parsed = parseJsonText(text);
    items = Array.isArray(parsed) ? parsed : (parsed.items || []);
  }
  log(`[digest] получено кандидатов: ${items.length}`);

  // merge в инбокс с дедупом по нормализованному url
  const inbox = readJson(paths.inbox, { items: [], last_run: null });
  const seen = readJson(paths.seen, { urls: [] });
  const seenSet = new Set(seen.urls);
  const knownIds = new Set(inbox.items.map(i => i.id));

  let added = 0;
  const stamp = new Date().toISOString();
  const today = stamp.slice(0, 10);
  for (const it of items) {
    const key = normUrl(it.url);
    if (!key || seenSet.has(key)) continue;
    seenSet.add(key);
    const id = idFrom(key);
    if (knownIds.has(id)) continue;
    knownIds.add(id);
    const pub = /^\d{4}-\d{2}-\d{2}/.test(it.published || '') ? it.published.slice(0, 10) : today;
    inbox.items.unshift({
      id,
      title_ru: it.title_ru || '(без заголовка)',
      summary_ru: it.summary_ru || '',
      source_text: it.source_text || '',
      url: it.url,
      handle: it.handle || '',
      source: it.source || '',
      author: it.author || '',
      published: pub,
      category: normCategory(it.category),
      read: false,
      translation: null,
      added_stamp: stamp,
    });
    added++;
  }

  inbox.last_run = stamp;
  seen.urls = [...seenSet].slice(-2000); // не растим бесконечно
  writeJson(paths.inbox, inbox);
  writeJson(paths.seen, seen);

  // снимок ленты на диск (для «открыть файл»; основной вход — http://localhost)
  writeFileSync(paths.feedHtml, renderFeed(inbox, settings), 'utf8');

  const unread = inbox.items.filter(i => !i.read).length;
  log(`[digest] добавлено новых: ${added}; непрочитано в инбоксе: ${unread}`);
  return { added, unread, total: inbox.items.length };
}

// standalone-запуск: node src/digest.mjs [--mock path]
if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('digest.mjs')) {
  const { loadEnv } = await import('./lib.mjs');
  loadEnv();
  const mi = process.argv.indexOf('--mock');
  const mock = mi >= 0 ? process.argv[mi + 1] : null;
  runDigest({ mock }).then(r => {
    console.log('[digest] готово:', r);
  }).catch(e => { console.error('[digest] ошибка:', e.message); process.exit(1); });
}
