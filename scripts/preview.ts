import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { band, bandSlug } from '../packages/domain/demo.ts';
import { createDemoStore } from './demo-store.ts';

const project = fileURLToPath(new URL('../', import.meta.url));
const mobilePort = Number(process.argv[2] ?? 4193);
if (!Number.isInteger(mobilePort) || mobilePort < 1024 || mobilePort >= 65_535) {
  throw new Error('Zadaj lokalni port između 1024 i 65534.');
}

const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json',
  '.ttf': 'font/ttf', '.png': 'image/png', '.svg': 'image/svg+xml',
};

const demo = createDemoStore();
const clients = new Set<ServerResponse>();
const json = (response: ServerResponse, status: number, value: unknown) =>
  response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(value));
const event = () => `data: ${JSON.stringify(demo.snapshot())}\n\n`;
const publish = () => {
  const snapshot = event();
  for (const client of clients) if (!client.write(snapshot)) client.destroy();
};

async function body(request: IncomingMessage): Promise<Record<string, unknown> | null> {
  if (!request.headers['content-type']?.startsWith('application/json')) return null;
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 4096) return null;
    chunks.push(chunk);
  }
  try {
    const value: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

async function api(app: string, url: URL, request: IncomingMessage, response: ServerResponse) {
  const key = `${request.method} ${app} ${url.pathname}`;
  if (key === 'GET guest /api/demo/guest') {
    return url.searchParams.get('band') === bandSlug
      ? json(response, 200, { name: band, active: true })
      : json(response, 404, { error: 'Bend nije pronađen.' });
  }

  if (key === 'GET mobile /api/demo/updates') {
    if (clients.size >= 16) return json(response, 503, { error: 'Previše otvorenih prikaza.' });
    response.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
    response.write(event());
    clients.add(response);
    const heartbeat = setInterval(() => {
      if (!response.write(': veza\n\n')) response.destroy();
    }, 20_000);
    response.on('close', () => {
      clients.delete(response);
      clearInterval(heartbeat);
    });
    return;
  }

  const actions = [
    'POST guest /api/demo/guest', 'POST mobile /api/demo/status', 'POST mobile /api/demo/signal',
  ];
  if (!actions.includes(key)) return json(response, 404, { error: 'Nepoznata adresa.' });

  const origin = request.headers.origin;
  if (origin && origin !== url.origin) return json(response, 403, { error: 'Drugi izvor nije dozvoljen.' });
  const values = await body(request);
  if (!values) return json(response, 400, { error: 'Neispravan unos.' });

  if (key === 'POST guest /api/demo/guest') {
    const result = demo.submit(values.band, values.title);
    if (result.status === 201) publish();
    return json(response, result.status, { ok: result.status === 201 });
  }

  const changed = key.endsWith('/status')
    ? demo.changeStatus(values.id, values.status)
    : demo.sendSignal(values.title);
  if (changed) publish();
  return json(response, changed ? 200 : 422, { ok: changed });
}

for (const [app, port] of [['mobile', mobilePort], ['guest', mobilePort + 1]] as const) {
  const root = resolve(project, 'apps', app, 'dist');
  await readFile(resolve(root, 'index.html'));
  const origin = `http://127.0.0.1:${port}`;

  createServer(async (request, response) => {
    if (request.headers.host !== new URL(origin).host) return response.writeHead(403).end();
    try {
      const url = new URL(request.url ?? '/', origin);
      if (url.origin !== origin) return response.writeHead(403).end();
      if (url.pathname.startsWith('/api/demo/')) {
        await api(app, url, request, response);
        return;
      }
      if (request.method !== 'HEAD' && request.method !== 'GET') return response.writeHead(405).end();

      const target = resolve(root, '.' + decodeURIComponent(url.pathname));
      if (target !== root && !target.startsWith(root + sep)) return response.writeHead(403).end();
      const file = extname(target) ? target : resolve(root, 'index.html');
      const bytes = await readFile(file);
      const data = file.endsWith('.html')
        ? bytes.toString('utf8').replace('</head>', '<meta name="bandlink-local-demo" content="true"></head>')
        : bytes;
      response.writeHead(200, {
        'Content-Type': types[extname(file)] ?? 'application/octet-stream',
        'Cache-Control': 'no-store',
      }).end(request.method === 'HEAD' ? undefined : data);
    } catch {
      if (!response.headersSent) response.writeHead(404);
      response.end();
    }
  }).listen(port, '127.0.0.1', () => console.log(`BandLink ${app}: ${origin}`));
}
