import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../dist/', import.meta.url));
const port = Number(process.env.PORT || 4173);
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.xml': 'application/xml; charset=utf-8', '.pdf': 'application/pdf' };
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Use uma porta entre 1024 e 65535.');
const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cache-Control', 'no-store');
  if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405); return res.end('Método não permitido.'); }
  try {
    let pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    // Permite verificar os mesmos caminhos relativos usados num projeto Pages.
    if (pathname === '/rtc-prototipo') { res.writeHead(302, { Location: '/rtc-prototipo/' }); return res.end(); }
    if (pathname.startsWith('/rtc-prototipo/')) pathname = pathname.slice('/rtc-prototipo'.length);
    if (pathname.endsWith('/')) pathname += 'index.html';
    const target = path.resolve(root, '.' + pathname);
    if (!target.startsWith(root) || pathname.includes('\\') || pathname.includes('\0')) { res.writeHead(403); return res.end('Acesso negado.'); }
    if (!(await stat(target)).isFile()) throw new Error('not found');
    const body = await readFile(target);
    res.writeHead(200, { 'Content-Type': types[path.extname(target)] || 'application/octet-stream', 'Content-Length': body.length });
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Arquivo não encontrado.'); }
});
server.listen(port, '127.0.0.1', () => console.log(`RTC protótipo: http://127.0.0.1:${port}/`));
process.on('SIGINT', () => server.close(() => process.exit(0)));
process.on('SIGTERM', () => server.close(() => process.exit(0)));
