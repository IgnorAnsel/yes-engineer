const express = require('express');
const http = require('http');
const { WebSocketServer } = require('ws');
const os = require('os');
const path = require('path');
const fs = require('fs/promises');
const { execFileSync, spawn } = require('child_process');

const PORT = parseInt(process.env.PORT || '3721');
const HOST = '0.0.0.0';
const WORK_DIR = process.env.WORK_DIR || process.cwd();
const SERVICE_NAME = 'claude-remote-yes';

// --- Utilities ---
function getLocalIP() {
  const ifaces = os.networkInterfaces();
  for (const name of Object.keys(ifaces)) {
    for (const iface of ifaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return '127.0.0.1';
}

function getShell() {
  if (process.platform === 'win32') {
    const { existsSync } = require('fs');
    const candidates = [
      'C:\\Program Files\\Git\\usr\\bin\\bash.exe',
      'C:\\Program Files\\Git\\bin\\bash.exe',
      'bash',
    ];
    for (const c of candidates) {
      if (existsSync(c) || c === 'bash') return c;
    }
    return 'powershell.exe';
  }
  return process.env.SHELL || '/bin/bash';
}

// --- Terminal creation ---
// Both PTY and fallback return the same interface:
//   .on('data', callback)   — terminal output
//   .on('exit', callback)   — process exit
//   .write(data)             — write to stdin
//   .resize(cols, rows)      — resize terminal (PTY only)
//   .kill()                  — terminate process

function createPTYTerminal() {
  const pty = require('node-pty');
  const shell = getShell();

  const ptyProc = pty.spawn(shell, [], {
    name: 'xterm-256color',
    cols: 80,
    rows: 24,
    cwd: WORK_DIR,
    env: Object.assign({}, process.env, { TERM: 'xterm-256color' }),
  });

  console.log(`[pty] Spawned ${shell} (PTY mode)`);

  return {
    on(event, cb) {
      ptyProc.on(event, cb);
    },
    write(data) {
      ptyProc.write(data);
    },
    resize(cols, rows) {
      ptyProc.resize(cols, rows);
    },
    kill() {
      ptyProc.kill();
    },
  };
}

function createFallbackTerminal() {
  const shell = getShell();
  const proc = spawn(shell, [], {
    stdio: ['pipe', 'pipe', 'pipe'],
    cwd: WORK_DIR,
    env: Object.assign({}, process.env, {
      TERM: 'xterm-256color',
      COLUMNS: '80',
      LINES: '24',
    }),
  });

  console.log(`[fallback] Spawned ${shell} (pipe mode — terminal may be degraded)`);

  const listeners = { data: [], exit: [] };

  proc.stdout.on('data', (chunk) => {
    for (const cb of listeners.data) cb(chunk);
  });
  proc.stderr.on('data', (chunk) => {
    for (const cb of listeners.data) cb(chunk);
  });
  proc.on('exit', (code) => {
    for (const cb of listeners.exit) cb(code);
  });

  return {
    on(event, cb) {
      if (!listeners[event]) listeners[event] = [];
      listeners[event].push(cb);
    },
    write(data) {
      if (proc.stdin.writable) {
        proc.stdin.write(data);
      }
    },
    resize(_cols, _rows) {
      // Pipes cannot be resized
    },
    kill() {
      proc.kill();
    },
  };
}

// --- Express + HTTP + WebSocket ---
const app = express();
app.use(express.static(path.join(__dirname, 'public')));
app.use('/modules', express.static(path.join(__dirname, 'node_modules')));

app.get('/api/files', async (_req, res) => {
  try {
    const dirents = await fs.readdir(WORK_DIR, { withFileTypes: true });
    const files = await Promise.all(dirents.map(async (dirent) => {
      const fullPath = path.join(WORK_DIR, dirent.name);
      const stat = await fs.stat(fullPath);
      return {
        name: dirent.name,
        type: dirent.isDirectory() ? 'directory' : dirent.isFile() ? 'file' : 'other',
        size: stat.size,
        modifiedAt: stat.mtime.toISOString(),
        extension: dirent.isFile() ? path.extname(dirent.name).slice(1) : '',
        hidden: dirent.name.startsWith('.'),
      };
    }));

    files.sort((a, b) => {
      if (a.type !== b.type) return a.type === 'directory' ? -1 : 1;
      return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    });

    res.json({
      cwd: WORK_DIR,
      count: files.length,
      files,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/status', (_req, res) => {
  res.json({
    service: SERVICE_NAME,
    cwd: WORK_DIR,
    port: PORT,
  });
});

const server = http.createServer(app);

// Log all HTTP upgrade requests (WebSocket handshakes)
server.on('upgrade', (req, socket, head) => {
  console.log(`[http] Upgrade request: ${req.url} from ${req.socket.remoteAddress}`);
});

const wss = new WebSocketServer({ server });
const clients = new Set();

// --- Create terminal ---
let terminal;
try {
  terminal = createPTYTerminal();
} catch (err) {
  console.warn('[warn] node-pty unavailable:', err.message);
  console.warn('[warn] Using pipe fallback. Install node-pty for full terminal support.');
  terminal = createFallbackTerminal();
}

// Local keyboard input -> terminal.
// Ctrl+C is forwarded to Claude/current command; press Ctrl+] to stop this server.
if (process.stdin.isTTY && process.env.CLAUDE_REMOTE_DAEMON !== '1') {
  process.stdin.setRawMode(true);
  process.stdin.resume();
  process.stdin.on('data', (data) => {
    if (data.length === 1 && data[0] === 0x1d) {
      shutdown();
      return;
    }
    terminal.write(data);
  });
}

// Terminal output → server console + all WebSocket clients
terminal.on('data', (data) => {
  const buf = Buffer.isBuffer(data) ? data : Buffer.from(data, 'utf8');
  process.stdout.write(buf);
  for (const ws of clients) {
    if (ws.readyState === 1) {
      ws.send(buf);
    }
  }
});

terminal.on('exit', (code) => {
  const msg = `\r\n\x1b[33m[Terminal exited with code ${code}]\x1b[0m\r\n`;
  const buf = Buffer.from(msg, 'utf8');
  for (const ws of clients) {
    if (ws.readyState === 1) {
      ws.send(buf);
    }
  }
  console.log(`[term] Shell exited with code ${code}`);
});

// --- WebSocket handling ---
wss.on('connection', (ws, req) => {
  clients.add(ws);
  const ip = req.socket.remoteAddress;
  console.log(`[ws] Client connected from ${ip} (${clients.size} total)`);

  ws.on('message', (raw) => {
    let data = raw;

    // Handle resize requests (JSON)
    if (typeof raw === 'string' || Buffer.isBuffer(raw)) {
      const str = Buffer.isBuffer(raw) ? raw.toString('utf8') : raw;
      try {
        const parsed = JSON.parse(str);
        if (parsed.type === 'resize') {
          terminal.resize(parsed.cols, parsed.rows);
          return;
        }
      } catch (_) {}
    }

    // Convert ArrayBuffer to Buffer/string
    if (raw instanceof ArrayBuffer) {
      data = Buffer.from(raw);
    }

    terminal.write(data);
  });

  ws.on('close', () => {
    clients.delete(ws);
    console.log(`[ws] Client disconnected (${clients.size} remaining)`);
  });

  ws.on('error', (err) => {
    console.error(`[ws] Error: ${err.message}`);
    clients.delete(ws);
  });
});

// --- Graceful shutdown ---
function shutdown() {
  console.log('\n[server] Shutting down...');
  if (process.stdin.isTTY) {
    process.stdin.setRawMode(false);
    process.stdin.pause();
  }
  for (const ws of clients) {
    ws.close();
  }
  terminal.kill();
  server.close(() => {
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
process.on('SIGHUP', shutdown);

async function checkExistingServer() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 800);

  try {
    const response = await fetch(`http://127.0.0.1:${PORT}/api/status`, {
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const data = await response.json();
    return data && data.service === SERVICE_NAME ? data : null;
  } catch (_) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function getPortPids(port) {
  const pids = new Set();

  try {
    if (process.platform === 'win32') {
      const output = execFileSync('netstat', ['-ano'], { encoding: 'utf8' });
      for (const line of output.split(/\r?\n/)) {
        const parts = line.trim().split(/\s+/);
        if (parts.length < 5) continue;
        const protocol = parts[0];
        const localAddress = parts[1];
        const state = parts[3];
        const pid = parts[4];
        if (!/^TCP$/i.test(protocol)) continue;
        if (state !== 'LISTENING') continue;
        if (!localAddress.endsWith(`:${port}`)) continue;
        if (pid && pid !== String(process.pid)) pids.add(pid);
      }
    } else {
      const output = execFileSync('lsof', ['-ti', `TCP:${port}`], { encoding: 'utf8' });
      for (const pid of output.split(/\r?\n/)) {
        if (pid.trim() && pid.trim() !== String(process.pid)) pids.add(pid.trim());
      }
    }
  } catch (_) {
    // No process found or platform tool unavailable.
  }

  return Array.from(pids);
}

function killPortProcesses(port) {
  const pids = getPortPids(port);
  if (pids.length === 0) return false;

  console.log(`Port ${port} is in use. Stopping process(es): ${pids.join(', ')}`);
  for (const pid of pids) {
    try {
      if (process.platform === 'win32') {
        execFileSync('taskkill', ['/PID', pid, '/F'], { stdio: 'ignore' });
      } else {
        execFileSync('kill', ['-TERM', pid], { stdio: 'ignore' });
      }
    } catch (err) {
      console.warn(`Could not stop PID ${pid}: ${err.message}`);
    }
  }

  return true;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function printServerInfo(title, workDir, done) {
  const localIP = getLocalIP();
  const localURL = `http://localhost:${PORT}`;
  const networkURL = `http://${localIP}:${PORT}`;

  console.log('');
  console.log('  --------------------------------------------------');
  console.log(`   ${title}`);
  console.log('  --------------------------------------------------');
  console.log(`   Work dir: ${workDir}`);
  console.log(`   Local:    ${localURL}`);
  console.log(`   Network:  ${networkURL}`);
  console.log('  --------------------------------------------------');
  console.log('   Scan the QR code with the mobile app.');
  console.log('   Type "claude" here to start Claude Code.');
  console.log('   Press Ctrl+] to stop this server.');
  console.log('  --------------------------------------------------');
  console.log('');

  const QRCode = require('qrcode');
  QRCode.toString(networkURL, { type: 'terminal', small: true }, (err, qr) => {
    if (err) {
      console.log(`  Open on phone: ${networkURL}`);
    } else {
      console.log(qr);
      console.log(`  ${networkURL}`);
    }
    console.log('');
    if (done) done();
  });
}

async function startServer() {
  const existingServer = await checkExistingServer();
  if (existingServer) {
    console.log(`Existing Claude Remote Yes found on port ${PORT}. Restarting it...`);
    killPortProcesses(PORT);
    await sleep(800);
  } else {
    const killed = killPortProcesses(PORT);
    if (killed) await sleep(800);
  }

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      const killed = killPortProcesses(PORT);
      if (killed) {
        console.error(`Port ${PORT} was still busy. Run /claude-remote-yes again in a moment.`);
      } else {
        console.error(`Port ${PORT} is already in use, but no owning process could be stopped.`);
      }
      process.exit(1);
      return;
    }
    throw err;
  });

  server.listen(PORT, HOST, () => {
    printServerInfo('Claude Remote Yes', WORK_DIR, () => {
      console.log('  Terminal ready. Waiting for connections...');
      console.log('');
    });
  });
}

startServer();
