import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { handleWidget } from './widget-api.mjs';

const assets = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/styles.css', ['styles.css', 'text/css; charset=utf-8']],
  ['/app.mjs', ['app.mjs', 'text/javascript; charset=utf-8']],
  ['/lib/widgets.mjs', ['lib/widgets.mjs', 'text/javascript; charset=utf-8']],
  ['/lib/storage.mjs', ['lib/storage.mjs', 'text/javascript; charset=utf-8']]
]);
const port = Number(process.env.PORT ?? 3030);

createServer(async (incoming, outgoing) => {
  try {
    const url = new URL(incoming.url, 'http://127.0.0.1:' + port);
    if (url.pathname === '/api/widget') {
      const body = ['GET', 'HEAD'].includes(incoming.method) ? undefined : Readable.toWeb(incoming);
      const request = new Request(url, {
        method: incoming.method, headers: incoming.headers, body, duplex: 'half'
      });
      const response = await handleWidget(request);
      outgoing.writeHead(response.status, Object.fromEntries(response.headers));
      outgoing.end(Buffer.from(await response.arrayBuffer()));
      return;
    }
    const asset = assets.get(url.pathname);
    if (!asset || !['GET', 'HEAD'].includes(incoming.method)) {
      outgoing.writeHead(404).end('Bulunamadı.');
      return;
    }
    const [name, mime] = asset;
    const bytes = await readFile(new URL('../public/' + name, import.meta.url));
    outgoing.writeHead(200, { 'Content-Type': mime, 'Content-Length': bytes.length, 'Cache-Control': 'no-store' });
    outgoing.end(incoming.method === 'HEAD' ? undefined : bytes);
  } catch {
    if (!outgoing.headersSent) outgoing.writeHead(500);
    outgoing.end('İstek tamamlanamadı.');
  }
}).listen(port, '127.0.0.1', () => {
  console.log('Niyet Tuvali http://127.0.0.1:' + port);
});
