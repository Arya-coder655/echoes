import http from 'http';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawn } from 'child_process';
import assert from 'node:assert';

const PORT = 5205;
const CDP_PORT = 9251;
const distDir = path.resolve('dist');
const artifactsDir = 'C:\\Users\\DELL\\.gemini\\antigravity\\brain\\e905dacb-20cf-4846-aed4-7bc34f7151d8';

const mimeTypes = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webmanifest': 'application/manifest+json',
  '.json': 'application/json',
  '.mp3': 'audio/mpeg'
};

const now = Date.now();
let scenario = 'empty';
let getConnectionsCalls = 0;
let forceUnauthorizedOnce = false;
let identitySyncCount = 0;

let activeList = [
  {
    token: 'conn-tok-1',
    partner: {
      username: 'starlit_harbor',
      displayName: 'Starlit Harbor',
      mood: 'Peaceful',
      avatarTheme: 'aurora',
      avatarPattern: 'moon',
      avatarAccent: '#6EC8F5'
    },
    originEchoId: 'ECHO-1',
    originEchoSnippet: 'Every storm eventually learns how to rest.',
    originEchoTitle: 'To: Quiet Harbor',
    originEchoThemeId: 'emerald-peace',
    status: 'active',
    createdAt: now - 3 * 86400000,
    updatedAt: now - 1800000,
    lastMessage: {
      text: 'Wishing you a calm evening under the stars.',
      createdAt: now - 1800000,
      isOwn: false
    },
    lastMessagePreview: 'Wishing you a calm evening under the stars.'
  },
  {
    token: 'conn-tok-2',
    partner: {
      username: 'velvet_echo_88',
      displayName: 'Velvet Echo',
      mood: 'Hopeful',
      avatarTheme: 'sunset',
      avatarPattern: 'ripple',
      avatarAccent: '#FF704F'
    },
    originEchoId: 'ECHO-2',
    originEchoSnippet: 'Counting streetlights until the world softens.',
    originEchoTitle: 'To: Night Window',
    originEchoThemeId: 'midnight-sorrow',
    status: 'active',
    createdAt: now - 86400000,
    updatedAt: now - 900000,
    lastMessage: null,
    lastMessagePreview: ''
  }
];

const incomingList = [
  {
    requestId: 'req-in-1',
    partner: {
      username: 'gentle_cloud_21',
      displayName: 'Gentle Cloud',
      mood: 'Reflective',
      avatarTheme: 'rose',
      avatarPattern: 'lotus',
      avatarAccent: '#E07AA4'
    },
    echoId: 'ECHO-3',
    originEchoSnippet: 'I felt every syllable of what you wrote.',
    introMessage: 'Would love to connect quietly.',
    createdAt: now - 3600000
  }
];

const outgoingList = [
  {
    requestId: 'req-out-1',
    partner: {
      username: 'amber_whisper_04',
      displayName: 'Amber Whisper',
      mood: 'Calm',
      avatarTheme: 'amber',
      avatarPattern: 'nebula',
      avatarAccent: '#F6A950'
    },
    echoId: 'ECHO-4',
    originEchoSnippet: 'Holding hope in both hands.',
    introMessage: 'Thank you for sharing this.',
    createdAt: now - 7200000
  }
];

let mockMessages = [
  {
    id: 'm-1',
    text: 'I read your whisper and it stayed with me.',
    createdAt: now - 1800000,
    isOwn: false
  }
];

const MOCK_PROFILE = {
  displayName: 'Lost in Words',
  username: 'lost_in_words_3235',
  bio: 'Carrying quiet thoughts into the night.',
  quote: 'Every unspoken thought deserves sanctuary.',
  mood: 'Hopeful',
  avatarTheme: 'aurora',
  avatarPattern: 'crescent',
  avatarAccent: '#FF704F',
  isPublic: true,
  allowSharing: true,
  allowMoments: true,
  showAchievements: true,
  memberSince: now - 30 * 86400000
};

function readBody(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (c) => (data += c));
    req.on('end', () => {
      try { resolve(JSON.parse(data || '{}')); } catch { resolve({}); }
    });
  });
}

const server = http.createServer(async (req, res) => {
  const url = req.url.split('?')[0];

  if (url.startsWith('/api/')) {
    if (url === '/api/ping') {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      return res.end('pong');
    }
    if (url === '/api/presence') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ activeSouls: 24 }));
    }
    if (url === '/api/echoes') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify([]));
    }
    if (url === '/api/my-echo/identity') {
      identitySyncCount += 1;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ success: true }));
    }
    if (url === '/api/my-echo/profile') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ success: true, profile: MOCK_PROFILE }));
    }
    if (url === '/api/my-echo/achievements') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ success: true, showAchievements: true, achievements: [] }));
    }
    if (url === '/api/my-echo/safety') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ success: true, blockedUsers: [], mutedUsers: [] }));
    }
    if (url === '/api/my-echo/overview') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({
        success: true,
        profile: MOCK_PROFILE,
        echoes: [],
        savedEchoes: [],
        comments: [],
        notifications: [],
        moments: [],
        achievements: [],
        stats: {
          echoesCount: 0,
          commentsCount: 0,
          unreadNotifications: 0,
          connectionsCount: scenario === 'success_multi' ? activeList.length : 0
        }
      }));
    }

    if (url === '/api/soul-connections' && req.method === 'GET') {
      getConnectionsCalls += 1;
      if (forceUnauthorizedOnce) {
        forceUnauthorizedOnce = false;
        res.writeHead(401, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ success: false, error: 'Identity not synced yet.' }));
      }
      if (scenario === 'error500') {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ success: false, error: 'Database query temporarily failed.' }));
      }
      if (scenario === 'malformed') {
        res.writeHead(200, { 'Content-Type': 'text/plain' });
        return res.end('<<<NOT_VALID_JSON>>>');
      }
      if (scenario === 'slow_then_success') {
        await new Promise((r) => setTimeout(r, 900));
      }
      if (scenario === 'empty') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({
          success: true,
          activeConnections: [],
          incomingRequests: [],
          outgoingRequests: []
        }));
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({
        success: true,
        activeConnections: activeList,
        incomingRequests: incomingList,
        outgoingRequests: outgoingList
      }));
    }

    if (url === '/api/soul-connections/conn-tok-1/messages' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({
        success: true,
        messages: mockMessages,
        partner: activeList[0].partner
      }));
    }

    if (url === '/api/soul-connections/conn-tok-1/messages' && req.method === 'POST') {
      const body = await readBody(req);
      const created = {
        id: `m-${Date.now()}`,
        text: body.text || 'Warm thoughts.',
        createdAt: Date.now(),
        isOwn: true
      };
      mockMessages = [...mockMessages, created];
      res.writeHead(201, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ success: true, message: created }));
    }

    if (url === '/api/soul-connections/conn-tok-1' && req.method === 'DELETE') {
      activeList = activeList.filter((c) => c.token !== 'conn-tok-1');
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ success: true }));
    }

    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ success: true }));
  }

  let reqPath = url === '/' ? '/index.html' : url;
  if (reqPath.startsWith('/echoes')) reqPath = reqPath.replace(/^\/echoes/, '') || '/index.html';
  const filePath = path.join(distDir, reqPath);
  if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    const ext = path.extname(filePath);
    res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  } else {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    fs.createReadStream(path.join(distDir, 'index.html')).pipe(res);
  }
});

server.listen(PORT, async () => {
  const userDataDir = path.join(os.tmpdir(), `echoes-conn-cdp-${Date.now()}`);
  const chrome = spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
    '--headless=new',
    `--remote-debugging-port=${CDP_PORT}`,
    `--user-data-dir=${userDataDir}`,
    '--no-sandbox',
    '--disable-gpu',
    `http://localhost:${PORT}/echoes/`
  ]);

  function cleanup(code = 0) {
    try { chrome.kill(); } catch {}
    try { server.close(); } catch {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
    process.exit(code);
  }

  let targets = [];
  for (let i = 0; i < 20; i++) {
    await new Promise((r) => setTimeout(r, 400));
    try {
      targets = await fetch(`http://127.0.0.1:${CDP_PORT}/json`).then((r) => r.json());
      if (targets.some((t) => t.type === 'page')) break;
    } catch {}
  }

  try {
    const pageTarget = targets.find((t) => t.type === 'page');
    assert.ok(pageTarget, 'Chrome CDP page target required');

    const ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
    let msgId = 1;
    const pending = new Map();
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) {
        const { resolve, reject } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) reject(msg.error);
        else resolve(msg.result);
      }
    });
    function send(method, params = {}) {
      return new Promise((resolve, reject) => {
        const id = msgId++;
        pending.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, method, params }));
      });
    }
    if (ws.readyState !== 1) await new Promise((r) => ws.addEventListener('open', r, { once: true }));

    await send('Page.enable');
    await send('Runtime.enable');

    // Scenario 1: Mobile Samsung A33 (360x800) - Empty State + Single Request (No Infinite Loop!)
    await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 800, deviceScaleFactor: 2, mobile: true });
    let opened = false;
    for (let i = 0; i < 35; i++) {
      const r = await send('Runtime.evaluate', {
        expression: `(() => {
          const splash = document.querySelector('.echoes-splash-screen');
          const btn = document.querySelector('.my-echo-nav-btn') || document.querySelector('.mobile-bottom-nav button:nth-child(2)');
          if (!splash && btn) { btn.click(); return true; }
          return false;
        })()`,
        returnByValue: true
      });
      if (r.result?.value) { opened = true; break; }
      await new Promise((r) => setTimeout(r, 350));
    }
    assert.strictEqual(opened, true, 'Must open My Echo modal on mobile');
    await new Promise((r) => setTimeout(r, 700));

    getConnectionsCalls = 0;
    await send('Runtime.evaluate', {
      expression: `(() => {
        const tab = Array.from(document.querySelectorAll('.profile-nav-tab')).find(b => b.textContent.includes('Connections'));
        tab?.click();
      })()`
    });

    await new Promise((r) => setTimeout(r, 1400));
    const emptyCheck = await send('Runtime.evaluate', {
      expression: `({
        hasSkeleton: !!document.querySelector('.soul-skeleton-stack'),
        emptyHeading: document.querySelector('.soul-conn-empty-state h4')?.textContent || '',
        hasDiscoverBtn: Array.from(document.querySelectorAll('.soul-conn-empty-state button')).some(b => b.textContent.includes('Discover Echoes')),
        overflowX: document.documentElement.scrollWidth > window.innerWidth
      })`,
      returnByValue: true
    });
    assert.strictEqual(emptyCheck.result.value.hasSkeleton, false, 'Empty state must exit skeleton');
    assert.strictEqual(emptyCheck.result.value.emptyHeading, 'No Soul Connections Yet');
    assert.strictEqual(emptyCheck.result.value.hasDiscoverBtn, true);
    assert.strictEqual(emptyCheck.result.value.overflowX, false, 'Mobile 360px must have zero horizontal overflow');
    assert.strictEqual(getConnectionsCalls, 1, `Expected exactly 1 fetch on open (no loop), got ${getConnectionsCalls}`);
    assert.ok(identitySyncCount >= 1, 'Identity sync must run before authenticated requests');

    const emptyShot = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(artifactsDir, 'connections-empty-mobile.png'), Buffer.from(emptyShot.data, 'base64'));
    console.log('✓ Scenario A (Mobile 360px Empty State & Zero Re-fetch Loop): verified');

    // Switch to Desktop (1366x768) for Error -> Retry -> Populated -> Chat -> Disconnect
    await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false });

    // Scenario B: HTTP 500 error state + Retry CTA (switch away and back to Connections tab so loadConnections runs)
    scenario = 'error500';
    await send('Runtime.evaluate', {
      expression: `(() => {
        const tabs = Array.from(document.querySelectorAll('.profile-nav-tab'));
        tabs.find(b => b.textContent.includes('My Echoes'))?.click();
      })()`
    });
    await new Promise((r) => setTimeout(r, 150));
    await send('Runtime.evaluate', {
      expression: `(() => {
        const tabs = Array.from(document.querySelectorAll('.profile-nav-tab'));
        tabs.find(b => b.textContent.includes('Connections'))?.click();
      })()`
    });
    await new Promise((r) => setTimeout(r, 600));
    const errCheck = await send('Runtime.evaluate', {
      expression: `({
        hasSkeleton: !!document.querySelector('.soul-skeleton-stack'),
        hasErrorState: !!document.querySelector('.soul-conn-error-state'),
        hasRetryBtn: !!Array.from(document.querySelectorAll('.soul-conn-error-state button')).find(b => b.textContent.includes('Retry')),
        errorMsg: document.querySelector('.soul-conn-error-state p')?.textContent || ''
      })`,
      returnByValue: true
    });
    assert.strictEqual(errCheck.result.value.hasSkeleton, false);
    assert.strictEqual(errCheck.result.value.hasErrorState, true, 'HTTP 500 must render error state instead of skeleton/empty');
    assert.strictEqual(errCheck.result.value.hasRetryBtn, true);

    const errShot = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(artifactsDir, 'connections-error-retry.png'), Buffer.from(errShot.data, 'base64'));
    console.log('✓ Scenario B (HTTP 500 Error UI + Retry Button): verified');

    // Scenario C: Malformed JSON error handling
    scenario = 'malformed';
    await send('Runtime.evaluate', {
      expression: `Array.from(document.querySelectorAll('.soul-conn-error-state button')).find(b => b.textContent.includes('Retry'))?.click()`
    });
    await new Promise((r) => setTimeout(r, 500));
    const malCheck = await send('Runtime.evaluate', {
      expression: `!!document.querySelector('.soul-conn-error-state') && !document.querySelector('.soul-skeleton-stack')`,
      returnByValue: true
    });
    assert.strictEqual(malCheck.result.value, true, 'Malformed JSON must settle cleanly to error state');
    console.log('✓ Scenario C (Malformed JSON safety guard): verified');

    // Scenario D: Slow loading -> skeleton temporarily visible -> recovers cleanly + auto-resync on 401
    scenario = 'slow_then_success';
    forceUnauthorizedOnce = true;
    await send('Runtime.evaluate', {
      expression: `Array.from(document.querySelectorAll('.soul-conn-error-state button')).find(b => b.textContent.includes('Retry'))?.click()`
    });
    await new Promise((r) => setTimeout(r, 150));
    const loadingMidway = await send('Runtime.evaluate', {
      expression: `!!document.querySelector('.soul-skeleton-stack')`,
      returnByValue: true
    });
    assert.strictEqual(loadingMidway.result.value, true, 'Loading state must show skeleton briefly while slow request is in flight');

    // Wait for slow response to finish & monitor fetch count for stability (no infinite re-fetch!)
    await new Promise((r) => setTimeout(r, 1600));
    const countRightAfterLoad = getConnectionsCalls;
    await new Promise((r) => setTimeout(r, 1500));
    assert.strictEqual(getConnectionsCalls, countRightAfterLoad, 'No polling/infinite re-fetch loop after populated load!');

    const loadedCheck = await send('Runtime.evaluate', {
      expression: `({
        hasSkeleton: !!document.querySelector('.soul-skeleton-stack'),
        activeCount: document.querySelectorAll('.soul-conn-card.active-conn').length,
        incomingCount: document.querySelectorAll('.soul-conn-card.request').length,
        outgoingCount: document.querySelectorAll('.soul-conn-card.outgoing').length,
        firstPartner: document.querySelector('.soul-conn-card.active-conn .soul-conn-name strong')?.textContent || '',
        firstDate: document.querySelector('.soul-conn-card.active-conn .soul-conn-date')?.textContent || '',
        firstMsg: document.querySelector('.soul-conn-card.active-conn .soul-conn-preview')?.textContent || ''
      })`,
      returnByValue: true
    });
    assert.strictEqual(loadedCheck.result.value.hasSkeleton, false);
    assert.strictEqual(loadedCheck.result.value.activeCount, 2, 'Should render 2 active connections');
    assert.strictEqual(loadedCheck.result.value.incomingCount, 1, 'Should render 1 incoming request');
    assert.strictEqual(loadedCheck.result.value.outgoingCount, 1, 'Should render 1 outgoing request');
    assert.strictEqual(loadedCheck.result.value.firstPartner, 'Starlit Harbor');
    assert.ok(loadedCheck.result.value.firstDate.includes('Connected '), 'Must show formatted connection date');
    assert.ok(loadedCheck.result.value.firstMsg.includes('calm evening'), 'Must show normalized lastMessagePreview');

    const loadedShot = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(artifactsDir, 'connections-loaded-desktop.png'), Buffer.from(loadedShot.data, 'base64'));
    console.log('✓ Scenario D (401 Auto-Resync + Slow Skeleton -> Populated Multi-Connections + Stability): verified');

    // Scenario E: Open Conversation -> Send Message -> Disconnect updates UI immediately
    scenario = 'success_multi';
    await send('Runtime.evaluate', {
      expression: `document.querySelector('.soul-conn-card.active-conn')?.click()`
    });
    await new Promise((r) => setTimeout(r, 600));

    await send('Runtime.evaluate', {
      expression: `(() => {
        const input = document.querySelector('.soul-chat-composer input, .soul-chat-composer textarea');
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set
          || Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')?.set;
        setter.call(input, 'Thank you, this calm space helped tonight.');
        input.dispatchEvent(new Event('input', { bubbles: true }));
      })()`
    });
    await new Promise((r) => setTimeout(r, 150));
    await send('Runtime.evaluate', {
      expression: `document.querySelector('.soul-chat-composer button[type="submit"]')?.click()`
    });
    await new Promise((r) => setTimeout(r, 500));

    const msgCount = await send('Runtime.evaluate', {
      expression: `document.querySelectorAll('.soul-msg-bubble').length`,
      returnByValue: true
    });
    assert.strictEqual(msgCount.result.value, 2, 'New message bubble should appear after send');

    // Trigger disconnect -> confirm disconnect -> active count should drop to 1 without page refresh
    await send('Runtime.evaluate', {
      expression: `document.querySelector('.soul-chat-header button[title="Disconnect"]')?.click()`
    });
    await new Promise((r) => setTimeout(r, 200));
    await send('Runtime.evaluate', {
      expression: `document.querySelector('.soul-chat-confirm-bar .myecho-btn-danger-solid')?.click()`
    });
    await new Promise((r) => setTimeout(r, 700));

    const afterDiscCount = await send('Runtime.evaluate', {
      expression: `document.querySelectorAll('.soul-conn-card.active-conn').length`,
      returnByValue: true
    });
    assert.strictEqual(afterDiscCount.result.value, 1, 'Disconnecting must remove connection immediately without refresh');
    console.log('✓ Scenario E (Chat Message Send & Immediate Disconnect Sync): verified');

    console.log('\n🎉 ALL UI STATES, RETRY, CHAT & MOBILE/DESKTOP CDP CHECKS PASSED!');
    cleanup(0);
  } catch (err) {
    console.error('❌ CDP UI check failed:', err);
    cleanup(1);
  }
});
