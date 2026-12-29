import { readFile } from 'node:fs/promises';

const contentTypes = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
};

export async function serveFrontend(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return false;
  const file = pathname === '/' ? 'index.html' : pathname.slice(1);
  if (file !== 'index.html' && !/^assets\/[\w.-]+\.(js|css)$/.test(file)) return false;

  let body;
  try {
    body = await readFile(new URL('../public/' + file, import.meta.url));
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }

  res.writeHead(200, {
    'content-type': contentTypes[file.split('.').pop()],
    'content-length': body.length,
    'cache-control': file === 'index.html' || file === 'assets/issuepilot-supabase.js'
      ? 'no-cache'
      : 'public, max-age=31536000, immutable',
    'x-content-type-options': 'nosniff',
  });
  res.end(req.method === 'HEAD' ? undefined : body);
  return true;
}
