// Обёртка над локальным grok CLI (headless, структурированный JSON-вывод).
// Зовём реальный бинарь напрямую (без shell) — промпт передаём как аргумент,
// поэтому эскейпинг не нужен даже для длинных многострочных промптов.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

function grokBin() {
  if (process.platform === 'win32') {
    const exe = join(homedir(), '.grok', 'bin', 'grok.exe');
    if (existsSync(exe)) return { cmd: exe, shell: false };
    return { cmd: 'grok.cmd', shell: true };
  }
  return { cmd: 'grok', shell: false };
}

// Вызов grok в single-turn режиме. Возвращает { text, raw }.
export function runGrok(prompt, { model = 'grok-4.5', schema = null, timeoutMs = 300000 } = {}) {
  const { cmd, shell } = grokBin();
  const args = ['-p', prompt, '--model', model, '--output-format', 'json'];
  if (schema) args.push('--json-schema', JSON.stringify(schema));

  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { shell, windowsHide: true });
    let out = '', err = '';
    const timer = setTimeout(() => { child.kill(); reject(new Error('grok timeout')); }, timeoutMs);
    child.stdout.on('data', d => (out += d));
    child.stderr.on('data', d => (err += d));
    child.on('error', e => { clearTimeout(timer); reject(e); });
    child.on('close', code => {
      clearTimeout(timer);
      if (code !== 0 && !out) return reject(new Error(`grok exit ${code}: ${err.slice(0, 500)}`));
      try {
        const env = JSON.parse(out);
        resolve({ text: env.text ?? '', raw: env });
      } catch (e) {
        reject(new Error(`не разобрал вывод grok: ${e.message}\n${out.slice(0, 500)}`));
      }
    });
  });
}

// Достаёт JSON из ответа grok. Особенность: при --json-schema поле .text может
// содержать СКЛЕЙКУ нескольких JSON (эхо схемы-плейсхолдера + реальные данные).
// Поэтому собираем все top-level объекты/массивы и берём тот, где items непустой.
export function parseJsonText(text) {
  let t = String(text).trim();
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) t = fence[1].trim();

  const objs = extractJsonValues(t);
  if (!objs.length) throw new Error('в ответе grok не найден валидный JSON');

  let best = null;
  for (const o of objs) {
    const items = Array.isArray(o?.items) ? o.items : (Array.isArray(o) ? o : null);
    if (items && items.length && (!best || items.length >= bestLen(best))) best = o;
  }
  return best || objs[objs.length - 1];
}
function bestLen(o) { return Array.isArray(o) ? o.length : (o?.items?.length || 0); }

// Побратно-сбалансированный разбор: возвращает все верхнеуровневые {…}/[…], которые парсятся.
function extractJsonValues(s) {
  const out = [];
  let depth = 0, start = -1, inStr = false, esc = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') { inStr = true; continue; }
    if (ch === '{' || ch === '[') { if (depth === 0) start = i; depth++; }
    else if (ch === '}' || ch === ']') {
      depth--;
      if (depth === 0 && start >= 0) {
        try { out.push(JSON.parse(s.slice(start, i + 1))); } catch {}
        start = -1;
      }
      if (depth < 0) depth = 0;
    }
  }
  return out;
}
