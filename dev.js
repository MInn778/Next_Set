// 로컬 개발 서버: Vercel처럼 /api/* 는 api/ 폴더의 함수로, 나머지는 public/ 정적 파일로 보낸다.
// 실행: npm run dev  → http://localhost:3000
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { extname } from 'node:path';

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };

createServer(async (req, res) => {
  const path = new URL(req.url, 'http://x').pathname;
  if (path.startsWith('/api/')) {
    const file = `.${path}.js`.replace(/\/\d+(?=\/|\.js$)/g, '/[id]'); // /api/sets/12 → api/sets/[id].js
    if (!existsSync(file)) { res.statusCode = 404; return res.end('{"error":"없는 API"}'); }
    const mod = await import(pathToFileURL(file).href);
    return mod.default(req, res);
  }
  const file = `./public${path === '/' ? '/index.html' : path}`;
  if (path.includes('..') || !existsSync(file)) { res.statusCode = 404; return res.end('not found'); }
  res.setHeader('Content-Type', (types[extname(file)] ?? 'application/octet-stream') + '; charset=utf-8');
  res.end(await readFile(file));
}).listen(process.env.PORT || 3000, () => console.log(`http://localhost:${process.env.PORT || 3000}`));
