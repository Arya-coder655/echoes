import http from 'http';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawn } from 'child_process';
import assert from 'node:assert';

const PORT = 5202;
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
const MOCK_PROFILE = {
  displayName: 'Midnight Soul',
  username: 'midnight_soul',
  bio: 'Some words are too heavy to carry alone.',
  quote: 'Quiet rain heals loud thoughts.',
  mood: 'Reflective',
  avatarTheme: 'aurora',
  avatarPattern: 'crescent',
  avatarAccent: '#FF704F',
  isPublic: true,
  allowSharing: true,
  allowMoments: true,
  showAchievements: true,
  memberSince: now - 45 * 86400000
};

const MOCK_BADGES = [
  { id: 'first_whisper', title: 'First Whisper', description: 'Shared your first anonymous Echo', unlocked: true, progress: 1, target: 1, unlockedAt: now - 10 * 86400000, isPublic: true },
  { id: 'open_heart', title: 'Open Heart', description: 'Wrote thoughtful reflections for other strangers', unlocked: true, progress: 3, target: 1, unlockedAt: now - 8 * 86400000, isPublic: true },
  { id: 'gentle_stranger', title: 'Gentle Stranger', description: 'Sent comforting emotional reactions', unlocked: true, progress: 5, target: 3, unlockedAt: now - 5 * 86400000, isPublic: true },
  { id: 'light_bringer', title: 'Light Bringer', description: 'Received empathy & heartfelt responses', unlocked: true, progress: 12, target: 5, unlockedAt: now - 4 * 86400000, isPublic: true },
  { id: 'storyteller', title: 'Storyteller', description: 'Shared an Echo Moment in 24h stories', unlocked: true, progress: 2, target: 1, unlockedAt: now - 2 * 86400000, isPublic: true },
  { id: 'kind_soul', title: 'Kind Soul', description: 'Consistently supported strangers in comments', unlocked: false, progress: 6, target: 10, unlockedAt: null, isPublic: true },
  { id: 'deep_thinker', title: 'Deep Thinker', description: 'Expressed deep reflections across chapters', unlocked: false, progress: 3, target: 5, unlockedAt: null, isPublic: true },
  { id: 'connected_souls', title: 'Connected Souls', description: 'Formed a mutual Soul Connection', unlocked: true, progress: 1, target: 1, unlockedAt: now - 1 * 86400000, isPublic: true },
  { id: 'consistent_voice', title: 'Consistent Voice', description: 'Returned across multiple quiet days', unlocked: true, progress: 3, target: 3, unlockedAt: now - 86400000, isPublic: true }
];

const MOCK_POSTS = [
  {
    id: 'ECHO-U1',
    name: 'To: The girl at the train station',
    category: 'regret',
    message: 'We shared an umbrella under the pouring rain for twenty minutes in November.',
    likes: 84,
    shares: 19,
    themeId: 'amber-nostalgia',
    timestamp: now - 3 * 3600000,
    status: 'active',
    isOwnEcho: false,
    canConnect: true,
    canBlockOrMute: true,
    comments: [{ id: 'c1', text: 'This stayed with me all evening.', time: now - 1800000 }]
  }
];

const MOCK_MOMENTS = [
  {
    id: 'm-1',
    momentType: "Today's Mood",
    text: 'Listening to midnight rain with a warm cup of tea.',
    gradientId: 'ocean',
    moodIcon: '🌧️',
    animationStyle: 'rain',
    isPublic: true,
    createdAt: now - 2 * 3600000,
    expiresAt: now + 22 * 3600000,
    reactionsCount: 4,
    userReaction: null,
    breakdown: { heart: 2, hug: 1, peace: 1 }
  }
];

let mockMessages = [
  { id: 'msg_1', text: 'I read your whisper under the autumn stars. Wishing you peace tonight 🤍', createdAt: now - 3600000, isOwn: false }
];

const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url.startsWith('/api/')) {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    if (url === '/api/ping') return res.end('pong');
    if (url === '/api/presence') return res.end(JSON.stringify({ activeSouls: 31 }));
    if (url === '/api/echoes') return res.end(JSON.stringify(MOCK_POSTS));
    if (url === '/api/my-echo/identity') return res.end(JSON.stringify({ success: true }));
    if (url === '/api/my-echo/notifications') return res.end(JSON.stringify({ success: true, unreadCount: 1, items: [{ id: 'n1', type: 'soul_connection_request', echoId: 'ECHO-U1', snippet: 'Someone felt connected through your Echo.', isRead: false, createdAt: now - 600000 }] }));
    if (url === '/api/my-echo/profile') {
      return res.end(JSON.stringify({
        success: true,
        profile: MOCK_PROFILE,
        stats: { echoes: 1, reflections: 3, connections: 1, bookmarks: 0, unreadNotifications: 1 },
        journey: { echoesThisMonth: 1, echoesThisWeek: 1, reflectionsThisWeek: 2, topCategory: { id: 'regret', count: 1 }, dailyActivity: [], timelineEchoes: [] },
        moments: MOCK_MOMENTS,
        achievements: MOCK_BADGES
      }));
    }
    if (url === '/api/my-echo/safety-lists') {
      return res.end(JSON.stringify({
        success: true,
        blocked: [{ token: 'blk_demo1', displayName: 'Silent Horizon', username: 'silent_horizon', createdAt: now - 86400000 }],
        muted: [{ token: 'mut_demo1', displayName: 'Wandering Fog', username: 'wandering_fog', createdAt: now - 43200000 }]
      }));
    }
    if (url === '/api/soul-connections') {
      return res.end(JSON.stringify({
        success: true,
        activeConnections: [
          {
            token: 'conn_demo1',
            partner: { displayName: 'Starlight Weaver', username: 'starlight_weaver', mood: 'Calm', avatarTheme: 'starlight', avatarPattern: 'halo', avatarAccent: '#7dd3fc' },
            originEchoTitle: 'To: The girl at the train station',
            lastMessagePreview: mockMessages[mockMessages.length - 1].text,
            updatedAt: now - 1200000
          }
        ],
        incomingRequests: [
          {
            id: 'creq_demo1',
            sender: { displayName: 'Velvet Rain', username: 'velvet_rain', mood: 'Reflective', avatarTheme: 'ocean', avatarPattern: 'wave', avatarAccent: '#FF704F' },
            echoTitle: 'To: Autumn Stars',
            introMessage: 'Your words carried warmth I needed today.',
            createdAt: now - 600000
          }
        ],
        outgoingRequests: []
      }));
    }
    if (url === '/api/soul-connections/conn_demo1/messages') {
      if (req.method === 'POST') {
        let body = '';
        req.on('data', (c) => { body += c; });
        req.on('end', () => {
          const parsed = JSON.parse(body || '{}');
          const msg = { id: `msg_${Date.now()}`, text: parsed.text || 'Sending strength', createdAt: Date.now(), isOwn: true };
          mockMessages.push(msg);
          res.end(JSON.stringify({ success: true, message: msg }));
        });
        return;
      }
      return res.end(JSON.stringify({
        success: true,
        token: 'conn_demo1',
        partner: { displayName: 'Starlight Weaver', username: 'starlight_weaver', mood: 'Calm', avatarTheme: 'starlight', avatarPattern: 'halo', avatarAccent: '#7dd3fc' },
        messages: mockMessages
      }));
    }
    if (url.startsWith('/api/profiles/')) {
      return res.end(JSON.stringify({
        success: true,
        found: true,
        restricted: false,
        profile: MOCK_PROFILE,
        stats: { echoes: 1, reflections: 3, connections: 1 },
        journey: { echoesThisMonth: 1, topCategory: { id: 'regret', count: 1 }, timelineEchoes: [] },
        moments: MOCK_MOMENTS,
        echoes: MOCK_POSTS,
        achievements: MOCK_BADGES.filter((b) => b.unlocked && b.isPublic)
      }));
    }
    if (url === '/api/my-echo/posts') return res.end(JSON.stringify({ success: true, items: MOCK_POSTS }));
    if (url.includes('/reactions')) {
      return res.end(JSON.stringify({ success: true, userReaction: 'hope', reactionsCount: 5, breakdown: { heart: 2, hug: 1, peace: 1, hope: 1 } }));
    }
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
  const userDataDir = path.join(os.tmpdir(), `echoes-cdp-${Date.now()}`);
  const chrome = spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
    '--headless=new',
    '--remote-debugging-port=9247',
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
    await new Promise((r) => setTimeout(r, 450));
    try {
      targets = await fetch('http://127.0.0.1:9247/json').then((r) => r.json());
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
    await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false });

    // Open My Echo modal
    let opened = false;
    for (let i = 0; i < 35; i++) {
      const r = await send('Runtime.evaluate', {
        expression: `(() => {
          const splash = document.querySelector('.echoes-splash-screen');
          const btn = document.querySelector('.my-echo-nav-btn');
          if (!splash && btn) { btn.click(); return true; }
          return false;
        })()`,
        returnByValue: true
      });
      if (r.result?.value) { opened = true; break; }
      await new Promise((r) => setTimeout(r, 400));
    }
    assert.strictEqual(opened, true, 'Must open My Echo');
    await new Promise((r) => setTimeout(r, 900));

    // 1. Switch to Connections tab & open chat thread
    await send('Runtime.evaluate', {
      expression: `(() => {
        const tab = Array.from(document.querySelectorAll('.profile-nav-tab')).find(b => b.textContent.includes('Connections'));
        tab?.click();
      })()`
    });

    let connCheck = null;
    for (let i = 0; i < 15; i++) {
      await new Promise((r) => setTimeout(r, 350));
      const r = await send('Runtime.evaluate', {
        expression: `(() => ({
          hasIncoming: document.body.textContent.includes('Velvet Rain'),
          hasActive: document.body.textContent.includes('Starlight Weaver'),
          stageText: (document.querySelector('.profile-content-stage')?.textContent || '').slice(0, 220),
          tabs: Array.from(document.querySelectorAll('.profile-nav-tab')).map(t => t.textContent),
          overflow: document.documentElement.scrollWidth > window.innerWidth
        }))()`,
        returnByValue: true
      });
      connCheck = r.result.value;
      if (connCheck.hasIncoming && connCheck.hasActive) break;
    }
    console.log('Connections tab state:', JSON.stringify(connCheck, null, 2));
    assert.strictEqual(connCheck.hasIncoming, true);
    assert.strictEqual(connCheck.hasActive, true);
    assert.strictEqual(connCheck.overflow, false);

    // Click active Soul Connection card to open chat
    await send('Runtime.evaluate', {
      expression: `document.querySelector('.soul-conn-card.active-conn')?.click()`
    });
    await new Promise((r) => setTimeout(r, 600));
    const ssChat = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(artifactsDir, 'soul-connections-chat-desktop.png'), Buffer.from(ssChat.data, 'base64'));

    // 2. Switch to Soul Story tab & scroll to verify 9 Soul Badges
    await send('Runtime.evaluate', {
      expression: `(() => {
        const tab = Array.from(document.querySelectorAll('.profile-nav-tab')).find(b => b.textContent.includes('Soul Story'));
        tab?.click();
      })()`
    });
    await new Promise((r) => setTimeout(r, 600));
    const badgesCount = await send('Runtime.evaluate', {
      expression: `(() => {
        const sec = document.querySelector('.soul-badges-section');
        sec?.scrollIntoView({ behavior: 'instant', block: 'start' });
        return document.querySelectorAll('.soul-badge-card').length;
      })()`,
      returnByValue: true
    });
    assert.strictEqual(badgesCount.result.value, 9, 'Must render all 9 Soul Badges');
    await new Promise((r) => setTimeout(r, 250));
    const ssBadges = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(artifactsDir, 'soul-badges-desktop.png'), Buffer.from(ssBadges.data, 'base64'));

    // 3. Mobile 360x800 responsiveness & Privacy/Safety settings check
    await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 800, deviceScaleFactor: 2, mobile: true });
    await send('Runtime.evaluate', {
      expression: `document.querySelector('[aria-label="Profile Settings"]')?.click()`
    });
    await new Promise((r) => setTimeout(r, 400));
    await send('Runtime.evaluate', {
      expression: `(() => {
        const priv = Array.from(document.querySelectorAll('.edit-sec-tab')).find(b => b.textContent.includes('Privacy'));
        priv?.click();
      })()`
    });
    await new Promise((r) => setTimeout(r, 600));

    const safetyMobileCheck = await send('Runtime.evaluate', {
      expression: `(() => ({
        hasBlocked: document.body.textContent.includes('Silent Horizon'),
        hasMuted: document.body.textContent.includes('Wandering Fog'),
        overflow: document.documentElement.scrollWidth > window.innerWidth
      }))()`,
      returnByValue: true
    });
    assert.strictEqual(safetyMobileCheck.result.value.hasBlocked, true);
    assert.strictEqual(safetyMobileCheck.result.value.hasMuted, true);
    assert.strictEqual(safetyMobileCheck.result.value.overflow, false, 'Mobile safety modal must not overflow 360px');

    const ssSafetyMobile = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(artifactsDir, 'privacy-safety-mobile.png'), Buffer.from(ssSafetyMobile.data, 'base64'));

    console.log('✅ CDP UI Verification PASSED across Desktop (1366x768) & Mobile (360x800)');
    cleanup(0);
  } catch (err) {
    console.error('❌ CDP UI Verification Failed:', err);
    cleanup(1);
  }
});
