import { spawn } from 'node:child_process';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';

const rawArgs = process.argv.slice(2);
let port = process.env.DEFAULT_APP_PORT || '3000';
let hostname = '0.0.0.0';
const passThrough = [];

for (let i = 0; i < rawArgs.length; i += 1) {
  const arg = rawArgs[i];

  if (arg === '--host' || arg === '-H') {
    const next = rawArgs[i + 1];
    if (next && !next.startsWith('-')) {
      hostname = next;
      i += 1;
    }
    continue;
  }

  if (arg.startsWith('--host=')) {
    const val = arg.slice('--host='.length).trim();
    if (val) hostname = val;
    continue;
  }

  if (arg === '--port' || arg === '-p') {
    const next = rawArgs[i + 1];
    if (next && !next.startsWith('-')) {
      port = next;
      i += 1;
    }
    continue;
  }

  if (arg.startsWith('--port=')) {
    const val = arg.slice('--port='.length).trim();
    if (val) port = val;
    continue;
  }

  if (arg === '--turbopack' || arg === '--turbo' || arg === '--webpack') {
    passThrough.push(arg);
  }
}

const listenPort = Number(port) || 3000;

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const freePort = typeof addr === 'object' && addr ? addr.port : 3001;
      srv.close(() => resolve(freePort));
    });
  });
}

function normalizeProxyHeaders(rawHeaders, internalPort) {
  const headers = { ...rawHeaders };
  const xfHostRaw = headers['x-forwarded-host'];
  const xfHost = Array.isArray(xfHostRaw) ? xfHostRaw[0] : xfHostRaw;
  const xfProtoRaw = headers['x-forwarded-proto'];
  const xfProto = Array.isArray(xfProtoRaw) ? xfProtoRaw[0] : xfProtoRaw || 'https';

  if (
    headers['sec-fetch-mode'] === 'no-cors' &&
    headers['sec-fetch-site'] === 'cross-site' &&
    !headers['referer']
  ) {
    headers['referer'] = xfHost ? `${xfProto}://${xfHost}/` : `http://localhost:${internalPort}/`;
  }

  headers['host'] = `127.0.0.1:${internalPort}`;
  return headers;
}

const internalPort = await getFreePort();
const nextBin = path.resolve(process.cwd(), 'node_modules', '.bin', 'next');
const child = spawn(nextBin, ['dev', '-p', String(internalPort), '-H', '127.0.0.1', ...passThrough], {
  stdio: 'inherit',
  env: { ...process.env, PORT: String(internalPort) },
});

const server = http.createServer((req, res) => {
  const proxyReq = http.request(
    {
      hostname: '127.0.0.1',
      port: internalPort,
      path: req.url || '/',
      method: req.method || 'GET',
      headers: normalizeProxyHeaders(req.headers, internalPort),
    },
    (proxyRes) => {
      res.writeHead(proxyRes.statusCode || 200, proxyRes.headers);
      proxyRes.pipe(res);
    }
  );

  proxyReq.on('error', () => {
    if (!res.headersSent) {
      res.writeHead(503, { 'Content-Type': 'text/plain' });
    }
    res.end('Dev server warming up');
  });

  req.on('aborted', () => proxyReq.destroy());
  req.pipe(proxyReq);
});

server.on('upgrade', (req, clientSocket, head) => {
  const upstream = net.connect(internalPort, '127.0.0.1', () => {
    const headers = normalizeProxyHeaders(req.headers, internalPort);
    let raw = `${req.method || 'GET'} ${req.url || '/'} HTTP/${req.httpVersion || '1.1'}\r\n`;
    for (const [key, val] of Object.entries(headers)) {
      if (val === undefined) continue;
      if (Array.isArray(val)) {
        for (const v of val) {
          raw += `${key}: ${v}\r\n`;
        }
      } else {
        raw += `${key}: ${val}\r\n`;
      }
    }
    raw += '\r\n';
    upstream.write(raw);
    if (head && head.length > 0) {
      upstream.write(head);
    }
    upstream.pipe(clientSocket);
    clientSocket.pipe(upstream);
  });

  upstream.on('error', () => {
    clientSocket.destroy();
  });
  clientSocket.on('error', () => {
    upstream.destroy();
  });
});

server.listen(listenPort, hostname);

const shutdown = (signal) => {
  server.close();
  if (!child.killed) {
    child.kill(signal);
  }
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGHUP', () => shutdown('SIGHUP'));
process.on('exit', () => shutdown('SIGTERM'));

child.on('exit', (code, signal) => {
  server.close();
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 0);
});
