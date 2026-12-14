import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const indexFile = path.join(dist, 'index.html');
const host = '127.0.0.1';
const port = Number(process.env.PORT ?? 4173);
const address = `http://${host}:${port}/`;
const shouldOpen = process.env.NO_OPEN !== '1';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

if (!fs.existsSync(indexFile)) {
  console.error('还没有构建产物。请先运行：npm run build');
  process.exit(1);
}

function openBrowser() {
  const platform = process.platform;
  const command = platform === 'darwin' ? 'open' : platform === 'win32' ? 'cmd' : 'xdg-open';
  const args =
    platform === 'darwin' ? [address] : platform === 'win32' ? ['/c', 'start', '', address] : [address];
  try {
    const child = spawn(command, args, { detached: true, stdio: 'ignore' });
    child.on('error', () => {
      console.log(`无法自动打开浏览器，请手动访问：${address}`);
    });
    child.unref();
  } catch {
    console.log(`无法自动打开浏览器，请手动访问：${address}`);
  }
}

function send(res, status, body, type = 'text/plain; charset=utf-8') {
  res.writeHead(status, {
    'Content-Type': type,
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

function serveFile(req, res, filePath) {
  fs.stat(filePath, (error, stat) => {
    if (error || !stat.isFile()) {
      // 无扩展名的路径回退到首页；有扩展名的资源直接 404
      if (!path.extname(filePath)) {
        serveFile(req, res, indexFile);
        return;
      }
      send(res, 404, 'Not found');
      return;
    }

    const type = MIME[path.extname(filePath).toLowerCase()] ?? 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': type,
      'Content-Length': stat.size,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    const stream = fs.createReadStream(filePath);
    stream.on('error', () => {
      if (!res.headersSent) send(res, 500, 'Read error');
      else res.end();
    });
    stream.pipe(res);
  });
}

const server = http.createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    send(res, 405, 'Method not allowed');
    return;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url ?? '/', address).pathname);
  } catch {
    send(res, 400, 'Bad request');
    return;
  }

  if (pathname === '/') pathname = '/index.html';
  const relative = pathname.replace(/^\/+/, '');
  const filePath = path.resolve(dist, relative);
  if (filePath !== dist && !filePath.startsWith(dist + path.sep)) {
    send(res, 403, 'Forbidden');
    return;
  }
  serveFile(req, res, filePath);
});

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    // 端口被占用时，先判断是不是已经启动的电子画卡：
    // 同一个地址才能拿到同一份本地数据，所以不自动换端口。
    const check = http.get(
      address,
      { timeout: 1800 },
      (response) => {
        let body = '';
        response.setEncoding('utf8');
        response.on('data', (chunk) => {
          if (body.length < 50_000) body += chunk;
        });
        response.on('end', () => {
          if (body.includes('电子画卡')) {
            console.log(`电子画卡已经在运行：${address}`);
            if (shouldOpen) openBrowser();
            process.exit(0);
          }
          console.error(`端口 ${port} 已被其他程序占用。`);
          console.error('请关闭占用该端口的程序，或设置 PORT 环境变量后重试。');
          process.exit(1);
        });
      },
    );
    check.on('timeout', () => check.destroy());
    check.on('error', () => {
      console.error(`端口 ${port} 已被占用，请关闭占用程序后重试。`);
      process.exit(1);
    });
    return;
  }
  console.error(error);
  process.exit(1);
});

server.listen(port, host, () => {
  console.log('');
  console.log(`电子画卡已启动：${address}`);
  console.log('首次打开后，作品会保存在当前浏览器的本地数据库里。');
  console.log('按 Ctrl+C 停止本地服务。');
  console.log('');
  if (shouldOpen) setTimeout(openBrowser, 200);
});

const close = () => {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1000).unref();
};
process.on('SIGINT', close);
process.on('SIGTERM', close);
