---
name: x-news-feed
description: Личный AI-новостной инбокс. Grok live search собирает новости с курируемых X-аккаунтов и тем, копит непрочитанное в локальной ленте (feed.html через локальный хелпер), проф-перевод любой новости по клику через OpenAI-совместимый провайдер (DeepSeek). Use when the user wants to run, tune, or extend their personal X/AI news feed — add/remove source handles or topics, change refresh cadence, restyle the feed, or switch the translation model.
---

# x-news-feed

Адаптация навыка `x-agent-intelligence` (omarsar0) под движок **Grok live search** вместо платного X API.

## Архитектура (см. CONTEXT.md и docs/adr/)

- **Движок сбора** — локальный `grok` CLI (headless, `--json-schema`), живой поиск по X и вебу. ADR-0001.
- **Модель ленты** — накопительный **инбокс**: прогон добавляет только новое (дедуп по `state/seen.json`), непрочитанное копится. ADR-0003.
- **Проф-перевод** — по клику, через локальный **хелпер-сервер**, OpenAI-совместимый провайдер. ADR-0002.
- **Расписание** — таймер внутри хелпера, частота меняется прямо в ленте.

## Файлы

| Что | Где |
|-----|-----|
| Источники (handles + topics) | `config/sources.yaml` |
| Параметры (частота, окно, кол-во, тема) | `config/settings.json` |
| Секреты и выбор модели перевода | `.env` (из `.env.example`) |
| Хелпер-сервер | `src/server.mjs` |
| Прогон (Grok → инбокс) | `src/digest.mjs` |
| Рендер ленты | `src/render.mjs` |
| Проф-перевод | `src/translate.mjs` |
| Состояние | `state/inbox.json`, `state/seen.json` |

## Запуск

```bash
cp .env.example .env      # вписать TRANSLATION_API_KEY (перевод), остальное работает и без него
node src/server.mjs       # → http://localhost:8787/
```

Разовый прогон без сервера: `node src/digest.mjs`
Тест без токенов Grok: `node src/digest.mjs --mock test/mock.json`

## Как тюнить (частые задачи)

- **Другие аккаунты/темы** → правь `config/sources.yaml` (два списка, формат внутри файла).
- **Частота** → селектор в ленте, или `config/settings.json` → `cadence_hours`.
- **Окно / число новостей** → `settings.json` → `lookback_hours`, `max_items`.
- **Сменить тему ленты** (не AI) → `settings.json` → `topic` + перепиши `sources.yaml`.
- **Другая модель перевода** → `.env` → `TRANSLATION_MODEL` / `TRANSLATION_BASE_URL` (готовые слоты в `.env.example`).
- **Внешний вид** → `src/render.mjs` (CSS в `<style>`, разметка карточки в `card()`).
