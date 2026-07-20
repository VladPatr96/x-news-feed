---
name: x-news-feed
description: Личный AI-новостной инбокс в газетной вёрстке. Grok live search собирает новости с курируемых X-аккаунтов и тем, копит непрочитанное в ленте (feed.html через локальный хелпер), показывает настоящие встроенные твиты по клику, проф-перевод любой новости через OpenAI-совместимый провайдер (DeepSeek). Use when the user wants to run, tune, or extend their personal X/AI news feed — add/remove source handles or topics, change refresh cadence, restyle the feed, adjust categories, or switch the translation model.
---

# x-news-feed

Адаптация артефакта `x-agent-intelligence` (omarsar0) под движок **Grok live search** вместо платного X API, в газетной вёрстке оригинала.

## Архитектура (см. CONTEXT.md и docs/adr/)

- **Движок сбора** — локальный `grok` CLI (headless, `--json-schema`), живой поиск по X и вебу. ADR-0001.
- **Модель ленты** — накопительный **инбокс**: прогон добавляет только новое (дедуп по `state/seen.json`). ADR-0003.
- **Проф-перевод** — по клику, через локальный **хелпер-сервер**, OpenAI-совместимый провайдер. ADR-0002.
- **Вёрстка** — газетная (serif, группировка по дням, табы-категории, поиск, «Почему важно») + **настоящий X-embed** твитов по клику (`widgets.js`, для статей — текстовый fallback). ADR-0004.
- **Расписание** — таймер внутри хелпера, частота меняется прямо в ленте.

## Файлы

| Что | Где |
|-----|-----|
| Источники (handles + topics) | `config/sources.yaml` |
| Параметры (частота, окно, кол-во, тема, куратор) | `config/settings.json` |
| Секреты и выбор модели перевода | `.env` (из `.env.example`) |
| Хелпер-сервер | `src/server.mjs` |
| Прогон (Grok → инбокс) | `src/digest.mjs` |
| Рендер газетной ленты | `src/render.mjs` |
| Проф-перевод | `src/translate.mjs` |
| Состояние | `state/inbox.json`, `state/seen.json` |

## Запуск

```bash
cp .env.example .env      # вписать TRANSLATION_API_KEY (перевод), остальное работает и без него
node src/server.mjs       # → http://localhost:8787/
```

Разовый прогон: `node src/digest.mjs` · Тест без токенов: `node src/digest.mjs --mock test/mock.json`

## Как тюнить (частые задачи)

- **Другие аккаунты/темы** → `config/sources.yaml` (два списка).
- **Свой ник в шапке** → `config/settings.json → curator`.
- **Частота** → селектор в ленте или `settings.json → cadence_hours`.
- **Окно / число новостей** → `settings.json → lookback_hours`, `max_items`.
- **Категории** → набор фиксирован (coding-agents, frameworks, agent-research, papers, models, meta) в `src/digest.mjs` (`CATEGORIES`) и `src/render.mjs` (`CAT`, `TAB_ORDER`).
- **Модель перевода** → `.env → TRANSLATION_MODEL` / `TRANSLATION_BASE_URL` (слоты в `.env.example`).
- **Внешний вид** → `src/render.mjs` (CSS в `<style>`, разметка карточки в `story()`).
