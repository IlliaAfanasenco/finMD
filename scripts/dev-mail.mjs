// Local stand-in for Mailpit when its image is not available: keeps test letters in memory and
// shows them at http://127.0.0.1:8025. It listens on loopback only and never sends real mail.
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';

const port = Number(process.env.DEV_MAIL_PORT ?? 8025);
const messages = [];
const escape = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char],
  );
const linked = (text) =>
  escape(text).replace(
    /http:\/\/localhost:\d+\/[^\s<]+/g,
    (url) => `<a href="${url}" rel="noreferrer">${url}</a>`,
  );

function reply(response, status, body, type = 'application/json') {
  response.writeHead(status, {
    'Content-Type': type + '; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  response.end(type === 'application/json' ? JSON.stringify(body) : body);
}

createServer((request, response) => {
  // A page on another host must not be able to read the letters through DNS rebinding.
  if (!/^(127\.0\.0\.1|localhost):\d+$/.test(request.headers.host ?? ''))
    return reply(response, 403, {});
  const url = new URL(request.url, 'http://127.0.0.1');
  if (request.method === 'POST' && url.pathname === '/api/v1/send') {
    if (request.headers['content-type'] !== 'application/json') return reply(response, 415, {});
    let raw = '';
    request.setEncoding('utf8');
    request.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 32768) request.destroy();
    });
    request.on('end', () => {
      try {
        const { To, Subject, Text } = JSON.parse(raw);
        messages.unshift({ ID: randomUUID(), To, Subject: String(Subject), Text: String(Text) });
        messages.length = Math.min(messages.length, 200);
        reply(response, 200, { ID: messages[0].ID });
      } catch {
        reply(response, 400, {});
      }
    });
    return;
  }
  if (url.pathname === '/api/v1/search') {
    const address = (url.searchParams.get('query') ?? '').replace(/^to:/, '');
    return reply(response, 200, {
      messages: messages.filter((item) => item.To?.some((to) => to.Email === address)),
    });
  }
  if (url.pathname.startsWith('/api/v1/message/')) {
    const found = messages.find((item) => item.ID === url.pathname.slice(16));
    return reply(response, found ? 200 : 404, found ?? {});
  }
  const items = messages
    .map(
      (item) =>
        `<article><h2>${escape(item.Subject)}</h2><p>${escape(item.To?.[0]?.Email ?? '')}</p><pre>${linked(item.Text)}</pre></article>`,
    )
    .join('');
  reply(
    response,
    200,
    `<!doctype html><meta charset="utf-8"><title>finMD test mail</title><style>body{font:16px system-ui;max-width:48rem;margin:2rem auto;padding:0 1rem}pre{white-space:pre-wrap;word-break:break-all}article{border-top:1px solid #ccc}</style><h1>finMD: local test mail</h1>${items || '<p>No letters yet. Reload after signing up.</p>'}`,
    'text/html',
  );
}).listen(port, '127.0.0.1', () => console.log(`Test mail: http://127.0.0.1:${port}`));
