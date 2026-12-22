import { readFile } from 'node:fs/promises';
import { createGeminiClient } from '../src/widget-api.mjs';
import { validateWidget } from '../public/lib/widgets.mjs';

const key = process.env.GEMINI_API_KEY?.trim();
if (!key) {
  console.error('Gerçek Gemini değerlendirmesi için GEMINI_API_KEY gerekir.');
  process.exitCode = 1;
} else {
  const client = createGeminiClient({ key, model: process.env.GEMINI_MODEL?.trim() || undefined });
  const golden = JSON.parse(await readFile(new URL('./golden.json', import.meta.url), 'utf8'));
  let valid = 0;
  let correct = 0;
  for (const item of golden) {
    try {
      const widget = validateWidget(await client({
        intent: item.intent,
        current: item.current ?? null,
        timeZone: 'Europe/Istanbul',
        now: '2026-12-22T12:00:00+03:00'
      }));
      if (widget) valid++;
      const matched = widget?.type === item.expected.type;
      if (matched) correct++;
      console.log((matched ? 'GEÇTİ ' : 'KALDI ') + item.intent + ' → ' + (widget?.type ?? 'geçersiz'));
    } catch (error) {
      console.log('SAĞLAYICI HATASI ' + item.intent + ' → ' + error.message);
    }
  }
  console.log('Şema ' + valid + '/' + golden.length + ', kutu türü ' + correct + '/' + golden.length);
  if (correct !== golden.length) process.exitCode = 1;
}
