#!/usr/bin/env node

const http = require('http');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const args = new Set(process.argv.slice(2));
const PORT = parseInt(process.env.PORT || '3721');
const SERVICE_NAME = 'claude-remote-yes';

if (args.has('--help') || args.has('-h')) {
  console.log('Claude Remote Yes');
  console.log('');
  console.log('Usage: claude-remote-yes [--daemon] [--print-only] [--install-command]');
  console.log('');
  console.log('Starts a mobile terminal server for the current working directory.');
  console.log('--daemon starts it in the background and prints the connection URL.');
  console.log('Use Ctrl+] to stop the server.');
  process.exit(0);
}

if (args.has('--version') || args.has('-v')) {
  console.log(require('../package.json').version);
  process.exit(0);
}

if (args.has('--install-command')) {
  require(path.join('..', 'scripts', 'install-claude-command'));
  process.exit(0);
}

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

function fetchStatus() {
  return new Promise((resolve) => {
    const req = http.get(`http://127.0.0.1:${PORT}/api/status`, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => {
        body += chunk;
      });
      res.on('end', () => {
        try {
          const data = JSON.parse(body);
          resolve(data && data.service === SERVICE_NAME ? data : null);
        } catch (_) {
          resolve(null);
        }
      });
    });
    req.on('error', () => resolve(null));
    req.setTimeout(800, () => {
      req.destroy();
      resolve(null);
    });
  });
}

async function waitForServer() {
  for (let i = 0; i < 30; i++) {
    const status = await fetchStatus();
    if (status) return status;
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  return null;
}

async function printConnectionInfo(status) {
  const networkURL = `http://${getLocalIP()}:${PORT}`;
  console.log('');
  console.log('CLAUDE_REMOTE_YES_OUTPUT_BEGIN');
  console.log('Claude Remote Yes is running.');
  console.log(`Work dir: ${status.cwd || process.cwd()}`);
  console.log(`URL: ${networkURL}`);
  console.log('');

  try {
    const QRCode = require('qrcode');
    const qr = renderPlainQr(QRCode.create(networkURL, { errorCorrectionLevel: 'M' }));
    console.log('QR code:');
    console.log('```');
    console.log(qr);
    console.log('```');
  } catch (_) {
    // URL is enough if terminal QR rendering fails.
  }

  console.log(networkURL);
  console.log('CLAUDE_REMOTE_YES_OUTPUT_END');
  console.log('');
}

function renderPlainQr(qr) {
  const size = qr.modules.size;
  const data = qr.modules.data;
  const margin = 2;
  const lines = [];

  for (let y = -margin; y < size + margin; y += 2) {
    let line = '';
    for (let x = -margin; x < size + margin; x++) {
      const top = x >= 0 && y >= 0 && x < size && y < size && data[y * size + x];
      const bottomY = y + 1;
      const bottom = x >= 0 && bottomY >= 0 && x < size && bottomY < size && data[bottomY * size + x];

      if (top && bottom) line += '█';
      else if (top) line += '▀';
      else if (bottom) line += '▄';
      else line += ' ';
    }
    lines.push(line);
  }

  return lines.join('\n');
}

async function startDaemon() {
  const serverPath = path.resolve(__dirname, '..', 'server.js');
  const child = spawn(process.execPath, [serverPath], {
    cwd: process.cwd(),
    detached: true,
    stdio: 'ignore',
    env: Object.assign({}, process.env, {
      WORK_DIR: process.cwd(),
      CLAUDE_REMOTE_DAEMON: '1',
    }),
  });
  child.unref();

  const status = await waitForServer();
  if (!status) {
    console.error('Claude Remote Yes did not become ready in time.');
    process.exit(1);
  }

  await printConnectionInfo(status);
}

if (args.has('--daemon')) {
  startDaemon().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
  return;
}

if (args.has('--print-only')) {
  fetchStatus()
    .then(async (status) => {
      if (!status) {
        console.error(`Claude Remote Yes is not running on port ${PORT}.`);
        process.exit(1);
      }
      await printConnectionInfo(status);
    })
    .catch((err) => {
      console.error(err.message);
      process.exit(1);
    });
  return;
}

process.env.WORK_DIR = process.cwd();
require('../server');
