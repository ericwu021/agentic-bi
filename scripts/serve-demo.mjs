import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
const port = Number(process.env.TEST_PORT ?? 4174);
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.svg': 'image/svg+xml',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain',
};
createServer(async (req, res) => {
  try {
    const path = new URL(req.url, 'http://127.0.0.1:' + port).pathname;
    const file = path === '/' ? 'index.html' : path.slice(1);
    if (!/^[a-zA-Z0-9_-]+\.(html|js|svg|css|woff2|txt)$/.test(file)) throw new Error();
    const body = await readFile('demo-dist/' + file);
    res.writeHead(200, { 'Content-Type': types[extname(file)] });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end();
  }
}).listen(port, '127.0.0.1');
