import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { canPlace, firstPosition, parseBoard, validateWidget } from '../public/lib/widgets.mjs';
import { createGeminiClient, createWidgetHandler } from '../src/widget-api.mjs';

const golden = JSON.parse(await readFile(new URL('./golden.json', import.meta.url), 'utf8'));

function send(handler, input, method = 'POST') {
  return handler(new Request('https://tuval.example/api/widget', {
    method,
    ...(method === 'POST' ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) } : {})
  }));
}

for (const item of golden) {
  test('Golden sözleşme: ' + item.intent, async () => {
    const handler = createWidgetHandler(async input => {
      assert.equal(input.intent, item.intent);
      assert.equal(input.timeZone, 'Europe/Istanbul');
      return item.expected;
    });
    const reply = await send(handler, { intent: item.intent, current: item.current, timeZone: 'Europe/Istanbul' });
    assert.equal(reply.status, 200);
    const { widget } = await reply.json();
    assert.deepEqual(widget, validateWidget(item.expected));
    assert.equal(widget.type, item.expected.type);
  });
}

test('Geçersiz istek sağlayıcıya gönderilmez', async () => {
  const handler = createWidgetHandler(() => { throw new Error('Çağrılmamalı'); });
  assert.equal((await send(handler, { intent: ' ' })).status, 400);
  assert.equal((await send(handler, {}, 'GET')).status, 405);
  assert.equal((await send(handler, { intent: 'a'.repeat(14000) })).status, 413);
});

test('Uygunsuz bağlantı ve bozuk model çıktısı reddedilir', async () => {
  assert.equal(validateWidget({ type: 'link', title: 'Örnek', url: 'javascript:alert(1)' }), null);
  const handler = createWidgetHandler(async () => ({ type: 'note' }));
  const response = await send(handler, { intent: 'Not yaz' });
  assert.equal(response.status, 502);
  assert.equal(typeof (await response.json()).error, 'string');
});

test('Zaman aşımı anlaşılır bir hata döndürür', async () => {
  const handler = createWidgetHandler(async () => { throw new DOMException('timeout', 'TimeoutError'); });
  const response = await send(handler, { intent: 'Not yaz' });
  assert.equal(response.status, 504);
  assert.match((await response.json()).error, /zamanında/);
});

test('Açıklama gerektiğinde kullanıcıya soru gönderilir', async () => {
  const handler = createWidgetHandler(async () => ({ type: 'clarification', message: 'Sınav hangi tarihte?' }));
  const response = await send(handler, { intent: 'Sınav için geri sayım' });
  assert.deepEqual(await response.json(), { clarification: 'Sınav hangi tarihte?' });
});

test('Gemini isteği şema kullanır, sunucu anahtarını HTTP başlığında tutar', async () => {
  const client = createGeminiClient({
    key: 'fixture',
    request: async (url, options) => {
      assert.match(url, /generativelanguage\.googleapis\.com/);
      assert.equal(options.headers['x-goog-api-key'], 'fixture');
      const data = JSON.parse(options.body);
      assert.equal(data.generationConfig.responseMimeType, 'application/json');
      assert.equal(data.generationConfig.temperature, 0);
      assert.ok(data.generationConfig.responseJsonSchema.anyOf.length >= 5);
      return Response.json({ candidates: [{ finishReason: 'STOP', content: {
        parts: [{ text: JSON.stringify(golden[0].expected) }]
      } }] });
    }
  });
  assert.deepEqual(await client({ intent: golden[0].intent }), golden[0].expected);
});

test('Geçici Gemini hatasında aynı süre sınırı içinde bir kez daha denenir', async () => {
  const signals = [];
  const generate = createGeminiClient({
    key: 'fixture',
    request: async (_url, { signal }) => {
      signals.push(signal);
      return new Response(null, { status: 503 });
    }
  });
  const response = await send(createWidgetHandler(generate), { intent: 'Not ekle' });
  assert.equal(signals.length, 2);
  assert.equal(signals[0], signals[1]);
  assert.equal(response.status, 502);
  assert.equal(typeof (await response.json()).error, 'string');
});

test('Dört kutu çakışmadan konumlanır ve yerleşim tekrar yüklenir', () => {
  const board = [];
  for (let i = 0; i < 4; i++) {
    const layout = firstPosition(board);
    assert.ok(layout);
    assert.ok(canPlace(layout, board));
    board.push({ id: String(i), widget: golden[i].expected, createdAt: 1, layout });
  }
  assert.deepEqual(board.map(card => card.layout), [
    { x: 0, y: 0, w: 4, h: 5 }, { x: 4, y: 0, w: 4, h: 5 },
    { x: 8, y: 0, w: 4, h: 5 }, { x: 0, y: 5, w: 4, h: 5 }
  ]);
  assert.equal(canPlace(board[1].layout, board, board[0].id), false);
  assert.equal(canPlace({ ...board[3].layout, w: 5, h: 6 }, board, board[3].id), true);
  const restored = parseBoard(JSON.parse(JSON.stringify(board)));
  assert.deepEqual(restored.map(card => card.layout), board.map(card => card.layout));
});
