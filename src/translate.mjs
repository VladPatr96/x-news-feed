// Проф-перевод по требованию через OpenAI-совместимый провайдер (по умолчанию DeepSeek).
// Настройки берутся из .env: TRANSLATION_BASE_URL / TRANSLATION_MODEL / TRANSLATION_API_KEY.

const SYSTEM = [
  'Ты — профессиональный переводчик технических текстов об ИИ на русский язык.',
  'Переводи точно и естественно: сохраняй смысл, терминологию и тон.',
  'Общепринятые технические термины и названия продуктов/моделей оставляй как есть латиницей',
  '(например Claude Code, transformer, fine-tuning, RAG, embeddings).',
  'Не добавляй пояснений от себя, не сокращай — верни только перевод.',
].join(' ');

export function translationConfig() {
  return {
    baseUrl: (process.env.TRANSLATION_BASE_URL || 'https://api.deepseek.com/v1').replace(/\/+$/, ''),
    model: process.env.TRANSLATION_MODEL || 'deepseek-chat',
    apiKey: process.env.TRANSLATION_API_KEY || '',
  };
}

export async function translate(text) {
  const { baseUrl, model, apiKey } = translationConfig();
  if (!apiKey) {
    const err = new Error('нет TRANSLATION_API_KEY — заполни .env');
    err.code = 'NO_KEY';
    throw err;
  }
  if (!text || !text.trim()) return '(пустой исходный текст)';

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: SYSTEM },
        { role: 'user', content: text },
      ],
      temperature: 0.3,
      stream: false,
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`провайдер перевода ${res.status}: ${body.slice(0, 300)}`);
  }
  const data = await res.json();
  const out = data?.choices?.[0]?.message?.content?.trim();
  if (!out) throw new Error('провайдер вернул пустой ответ');
  return out;
}
