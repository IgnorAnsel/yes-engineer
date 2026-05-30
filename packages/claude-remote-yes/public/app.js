// xterm + addons loaded via <script> tags — globals: Terminal, FitAddon, WebLinksAddon

(function () {
  var proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  var wsURL = proto + '//' + location.host;

  var statusDot = document.querySelector('.status-dot');
  var statusText = document.getElementById('status-text');
  var debugLine = document.getElementById('debug-line');
  var terminalEl = document.getElementById('terminal');
  var textInput = document.getElementById('text-input');
  var sendBtn = document.getElementById('send-btn');
  var inputFocused = false;
  var lastSentSize = { cols: 0, rows: 0 };
  var isMobileViewport = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
    || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  var mobileSizeLocked = false;

  function setDebug(msg) {
    if (debugLine) debugLine.textContent = msg;
    console.log('[claude-remote]', msg);
  }

  function updateStatus(state) {
    if (statusDot) statusDot.className = 'status-dot ' + state;
    if (statusText) {
      var labels = { connected: 'Connected', connecting: 'Connecting...', disconnected: 'Disconnected', error: 'Error' };
      statusText.textContent = labels[state] || state;
    }
  }

  // --- xterm.js setup ---
  var term, fitAddon, webLinksAddon;
  try {
    term = new Terminal({
      cursorBlink: true,
      cursorStyle: 'bar',
      fontSize: 13,
      fontFamily: '"Cascadia Code", "Fira Code", "JetBrains Mono", Menlo, Monaco, "Courier New", monospace',
      theme: {
        background: '#0d0d0d', foreground: '#e0e0e0', cursor: '#00ff88',
        cursorAccent: '#0d0d0d', selectionBackground: '#333366', selectionForeground: '#ffffff',
        black: '#1a1a2e', red: '#ff6b6b', green: '#00ff88', yellow: '#ffd93d',
        blue: '#6c63ff', magenta: '#e056a0', cyan: '#00d4ff', white: '#e0e0e0',
        brightBlack: '#555566', brightRed: '#ff8e8e', brightGreen: '#5effa0',
        brightYellow: '#ffe680', brightBlue: '#8e8eff', brightMagenta: '#ff80c8',
        brightCyan: '#80f0ff', brightWhite: '#ffffff',
      },
      scrollback: 10000,
      tabStopWidth: 4,
    });

    fitAddon = new FitAddon.FitAddon();
    webLinksAddon = new WebLinksAddon.WebLinksAddon();
    term.loadAddon(fitAddon);
    term.loadAddon(webLinksAddon);
    term.open(terminalEl);
    fitAddon.fit();
    setDebug('Terminal ready, connecting to ' + wsURL);
  } catch (err) {
    setDebug('INIT ERROR: ' + err.message);
    updateStatus('error');
    return;
  }

  // --- WebSocket ---
  var ws = null;
  var reconnectTimer = null;
  var reconnectDelay = 800;
  var MAX_RECONNECT_DELAY = 12000;

  function connect() {
    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) return;

    updateStatus('connecting');
    setDebug('Connecting to ' + wsURL);

    try {
      ws = new WebSocket(wsURL);
    } catch (err) {
      updateStatus('error');
      setDebug('WebSocket constructor error: ' + err.message);
      scheduleReconnect();
      return;
    }

    ws.binaryType = 'arraybuffer';

    ws.onopen = function () {
      updateStatus('connected');
      setDebug('Connected!');
      reconnectDelay = 800;
      syncTerminalSize({ force: true });
      if (!isMobileViewport) term.focus();
    };

    ws.onmessage = function (event) {
      if (event.data instanceof ArrayBuffer) {
        term.write(new Uint8Array(event.data));
      } else if (typeof event.data === 'string') {
        term.write(event.data);
      }
    };

    ws.onclose = function (ev) {
      updateStatus('disconnected');
      setDebug('Closed code=' + ev.code);
      ws = null;
      scheduleReconnect();
    };

    ws.onerror = function () {
      setDebug('WebSocket error');
    };
  }

  function scheduleReconnect() {
    if (reconnectTimer) return;
    updateStatus('connecting');
    var delay = reconnectDelay;
    setDebug('Reconnect in ' + (delay / 1000).toFixed(1) + 's');
    reconnectTimer = setTimeout(function () {
      reconnectTimer = null;
      reconnectDelay = Math.min(reconnectDelay * 1.8, MAX_RECONNECT_DELAY);
      connect();
    }, delay);
  }

  function send(data) {
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(data);
  }

  // Terminal keystrokes → WebSocket
  term.onData(function (data) { send(data); });

  // --- Quick buttons ---
  var btns = document.querySelectorAll('#quick-panel button');
  for (var i = 0; i < btns.length; i++) {
    btns[i].addEventListener('click', function () {
      var code = this.dataset.send;
      switch (code) {
        case 'ENTER':  send('\r'); break;
        case 'CTRL_C': send('\x03'); break;
        case 'TAB':    send('\t'); break;
        case 'ESC':    send('\x1b'); break;
        case 'UP':     send('\x1b[A'); break;
        case 'DOWN':   send('\x1b[B'); break;
        case 'LEFT':   send('\x1b[D'); break;
        case 'RIGHT':  send('\x1b[C'); break;
        default:       send(code + '\r');
      }
    });
  }

  // --- Input bar ---
  function sendInput() {
    var text = textInput.value;
    if (!text) return;
    send(text + '\r');
    textInput.value = '';
    if (!isMobileViewport) term.focus();
  }
  sendBtn.addEventListener('click', sendInput);
  textInput.addEventListener('focus', function () {
    inputFocused = true;
  });
  textInput.addEventListener('blur', function () {
    inputFocused = false;
    setTimeout(function () { requestAnimationFrame(handleResize); }, 250);
  });
  textInput.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); sendInput(); }
  });

  // --- Resize ---
  function sendTerminalSize(force) {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    if (!force && term.cols === lastSentSize.cols && term.rows === lastSentSize.rows) return;

    lastSentSize = { cols: term.cols, rows: term.rows };
    ws.send(JSON.stringify({ type: 'resize', cols: term.cols, rows: term.rows }));
  }

  function syncTerminalSize(options) {
    var force = options && options.force;

    if (isMobileViewport && mobileSizeLocked && !force) return;

    fitAddon.fit();
    sendTerminalSize(force);

    if (isMobileViewport) {
      mobileSizeLocked = true;
    }
  }

  function handleResize() {
    // Mobile soft keyboards fire viewport resize events while inputs or xterm's
    // hidden textarea are focused. After the first size sync, keep both the local
    // xterm and backend PTY dimensions frozen so TUI cursor positioning stays in
    // sync and Claude Code does not redraw into scrollback.
    if (isMobileViewport || inputFocused || document.activeElement === textInput) {
      return;
    }

    syncTerminalSize();
  }
  var ro = new ResizeObserver(function () { requestAnimationFrame(handleResize); });
  ro.observe(terminalEl);

  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', function () { requestAnimationFrame(handleResize); });
  }
  window.addEventListener('resize', function () { requestAnimationFrame(handleResize); });

  // --- Tap terminal → focus ---
  terminalEl.addEventListener('click', function () {
    if (!isMobileViewport) term.focus();
  });

  // --- Start ---
  if (!isMobileViewport) term.focus();
  connect();
})();
